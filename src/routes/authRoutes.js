const express = require('express');
const { readStore, mutateStore, createBlankStudentRecord } = require('../store');
const {
  ALLOWED_FACULTY_EMAIL,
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

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || !email.trim() || !email.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const store = readStore();
  const user = (store.users || []).find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (user.role === 'faculty' && !isAuthorizedFaculty(user)) {
    return res.status(403).json({ error: 'Teacher access is restricted to the authorized faculty account.' });
  }

  const { token, expiresAt } = createSession(user.id);
  setSessionCookie(res, token, expiresAt);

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

router.post('/register', (req, res) => {
  const { name, email, password } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
  }
  if (typeof email !== 'string' || !email.trim() || !email.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  if (normalizedEmail === ALLOWED_FACULTY_EMAIL) {
    return res.status(409).json({ error: 'This email is reserved for the authorized faculty account.' });
  }
  const existingStore = readStore();
  const duplicate = (existingStore.users || []).find(
    (u) => u.email.toLowerCase() === normalizedEmail
  );
  if (duplicate) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const newUserId = `stu_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const newUser = {
    id: newUserId,
    name: cleanName,
    email: normalizedEmail,
    role: 'student',
    passwordHash: hashPassword(password)
  };

  mutateStore((store) => {
    if (!Array.isArray(store.users)) store.users = [];
    if (!store.students || typeof store.students !== 'object') store.students = {};
    const criteria = (store.course && store.course.interviewCriteria) || [];
    store.users.push(newUser);
    store.students[newUserId] = createBlankStudentRecord(newUser, criteria);
  });

  const { token, expiresAt } = createSession(newUser.id);
  setSessionCookie(res, token, expiresAt);

  return res.status(201).json({
    user: {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role
    },
    expiresAt
  });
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
