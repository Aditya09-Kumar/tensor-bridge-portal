const crypto = require('crypto');
const express = require('express');
const { readStore, mutateStore, createBlankStudentRecord, getCohortsFromStore } = require('../store');
const { sendOtpEmail, sendRegistrationEmail, isMailerConfigured } = require('../mailer');
const {
  ALLOWED_FACULTY_EMAIL,
  isValidRealEmail,
  hasValidMxRecord,
  isAuthorizedFaculty,
  hashPassword,
  verifyPassword,
  createSession,
  getSessionUser,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
  requireAuth
} = require('../auth');

const router = express.Router();

function hashOtp(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!isValidRealEmail(email)) {
    return res.status(400).json({
      error: 'Please enter a valid real email address (e.g. name@gmail.com or name@university.edu).'
    });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const hasMx = await hasValidMxRecord(normalizedEmail);
  if (!hasMx) {
    return res.status(400).json({
      error: 'This email domain does not have a valid mail server. Please use a real email address.'
    });
  }

  const store = readStore();
  const user = (store.users || []).find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (user.role === 'faculty' && !isAuthorizedFaculty(user)) {
    return res.status(403).json({ error: 'Teacher access is restricted to the authorized faculty account.' });
  }
  if (user.emailVerified === false) {
    return res.status(403).json({
      error: 'Please verify your email address with the 6-digit code sent to your inbox before signing in.',
      requiresVerification: true,
      email: user.email
    });
  }

  const { token, expiresAt } = createSession(user.id);
  setSessionCookie(res, token, expiresAt);

  return res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isPrimaryTeacher: Boolean(user.role === 'faculty' && normalizedEmail === ALLOWED_FACULTY_EMAIL)
    },
    expiresAt
  });
});

router.post('/register', async (req, res) => {
  const { name, email, password, cohortId } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
  }
  if (!isValidRealEmail(email)) {
    return res.status(400).json({
      error: 'Please enter a valid real email address (e.g. name@gmail.com or name@university.edu).'
    });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  if (normalizedEmail === ALLOWED_FACULTY_EMAIL) {
    return res.status(409).json({ error: 'This email is reserved for the authorized faculty account.' });
  }

  const hasMx = await hasValidMxRecord(normalizedEmail);
  if (!hasMx) {
    return res.status(400).json({
      error: 'This email domain does not have a valid mail server. Please use a real email address.'
    });
  }

  if (!isMailerConfigured()) {
    return res.status(503).json({
      error: 'Email OTP verification is not configured on the server yet. Please ask the administrator to add SMTP settings in .env.'
    });
  }

  const existingStore = readStore();
  const availableCohorts = getCohortsFromStore(existingStore);
  let targetCohort = availableCohorts[0];
  if (typeof cohortId === 'string' && cohortId.trim()) {
    const matched = availableCohorts.find(
      (c) => c.id === cohortId.trim() || String(c.code || '').toLowerCase() === cohortId.trim().toLowerCase()
    );
    if (!matched) {
      return res.status(400).json({ error: 'Selected cohort was not found. Please choose a valid cohort.' });
    }
    targetCohort = matched;
  }
  const resolvedCohortId = (targetCohort && targetCohort.id) || 'cohort_default';

  const existingUser = (existingStore.users || []).find(
    (u) => u.email.toLowerCase() === normalizedEmail
  );
  if (existingUser && existingUser.emailVerified !== false) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const code = generateSixDigitOtp();
  const verification = {
    otpHash: hashOtp(code),
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0
  };
  const hashedPw = hashPassword(password);

  if (existingUser) {
    mutateStore((store) => {
      const target = (store.users || []).find((u) => u.id === existingUser.id);
      if (target) {
        target.name = cleanName;
        target.passwordHash = hashedPw;
        target.cohortId = resolvedCohortId;
        target.emailVerified = false;
        target.emailVerification = verification;
      }
      if (store.students && store.students[existingUser.id]) {
        store.students[existingUser.id].cohortId = resolvedCohortId;
      }
    });
  } else {
    const newUserId = `stu_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newUser = {
      id: newUserId,
      name: cleanName,
      email: normalizedEmail,
      role: 'student',
      cohortId: resolvedCohortId,
      emailVerified: false,
      emailVerification: verification,
      passwordHash: hashedPw
    };
    mutateStore((store) => {
      if (!Array.isArray(store.users)) store.users = [];
      if (!store.students || typeof store.students !== 'object') store.students = {};
      const criteria = (store.course && store.course.interviewCriteria) || [];
      store.users.push(newUser);
      store.students[newUserId] = createBlankStudentRecord(newUser, criteria);
    });
  }

  try {
    await sendOtpEmail({ to: normalizedEmail, name: cleanName, code });
  } catch (err) {
    console.error('OTP email error:', err && err.message ? err.message : err);
    return res.status(502).json({
      error: 'Could not deliver verification code to that email address. Please check the email and SMTP settings.'
    });
  }

  return res.status(201).json({
    requiresVerification: true,
    email: normalizedEmail,
    message: `A 6-digit verification code has been sent to ${normalizedEmail}.`
  });
});

router.post('/verify-otp', (req, res) => {
  const { email, code } = req.body || {};
  if (!isValidRealEmail(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const store = readStore();
  const user = (store.users || []).find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user) {
    return res.status(404).json({ error: 'No pending account found for this email.' });
  }
  if (user.emailVerified !== false) {
    return res.status(400).json({ error: 'This email is already verified. Please sign in.' });
  }

  const ver = user.emailVerification;
  if (!ver || !ver.otpHash || !ver.expiresAt || ver.expiresAt < Date.now()) {
    return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
  }
  if ((ver.attempts || 0) >= 5) {
    return res.status(429).json({ error: 'Too many invalid attempts. Please request a new verification code.' });
  }

  const candidateBuf = Buffer.from(hashOtp(cleanCode), 'hex');
  const expectedBuf = Buffer.from(ver.otpHash, 'hex');
  const matched =
    candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf);

  if (!matched) {
    mutateStore((s) => {
      const target = (s.users || []).find((u) => u.id === user.id);
      if (target && target.emailVerification) {
        target.emailVerification.attempts = (target.emailVerification.attempts || 0) + 1;
      }
    });
    return res.status(400).json({ error: 'Incorrect 6-digit verification code.' });
  }

  mutateStore((s) => {
    const target = (s.users || []).find((u) => u.id === user.id);
    if (target) {
      target.emailVerified = true;
      delete target.emailVerification;
    }
  });

  const { token, expiresAt } = createSession(user.id);
  setSessionCookie(res, token, expiresAt);

  sendRegistrationEmail({
    to: user.email,
    name: user.name,
    role: user.role
  }).catch((err) => {
    console.error('Welcome email failed:', err && err.message ? err.message : err);
  });

  return res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    },
    expiresAt
  });
});

router.post('/resend-otp', async (req, res) => {
  const { email } = req.body || {};
  if (!isValidRealEmail(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (!isMailerConfigured()) {
    return res.status(503).json({
      error: 'Email OTP verification is not configured on the server yet.'
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const store = readStore();
  const user = (store.users || []).find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user || user.emailVerified !== false) {
    return res.status(404).json({ error: 'No unverified account found for this email.' });
  }

  const code = generateSixDigitOtp();
  mutateStore((s) => {
    const target = (s.users || []).find((u) => u.id === user.id);
    if (target) {
      target.emailVerification = {
        otpHash: hashOtp(code),
        expiresAt: Date.now() + 10 * 60 * 1000,
        attempts: 0
      };
    }
  });

  try {
    await sendOtpEmail({ to: normalizedEmail, name: user.name, code });
  } catch (err) {
    console.error('Resend OTP failed:', err && err.message ? err.message : err);
    return res.status(502).json({ error: 'Failed to send verification code.' });
  }

  return res.json({ message: `A new 6-digit code has been sent to ${normalizedEmail}.` });
});

router.post('/logout', (req, res) => {
  const sessionInfo = getSessionUser(req);
  if (sessionInfo) {
    destroySession(sessionInfo.token);
  }
  clearSessionCookie(res);
  return res.json({ ok: true, message: 'Logged out successfully.' });
});

router.put('/password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || !currentPassword) {
    return res.status(400).json({ error: 'Please enter your current password.' });
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }

  const store = readStore();
  const user = (store.users || []).find((u) => u.id === req.user.id);
  if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  mutateStore((s) => {
    const target = (s.users || []).find((u) => u.id === req.user.id);
    if (target) {
      target.passwordHash = hashPassword(newPassword);
    }
  });

  return res.json({ ok: true, message: 'Password updated successfully.' });
});

router.get('/me', (req, res) => {
  const sessionInfo = getSessionUser(req);
  if (!sessionInfo) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({
    authenticated: true,
    user: sessionInfo.user,
    expiresAt: sessionInfo.expiresAt
  });
});

module.exports = router;
