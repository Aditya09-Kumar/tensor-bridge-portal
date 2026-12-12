const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { mutateStore, readStore } = require('./store');

const SESSION_COOKIE = 'ts_bridge_sid';
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const ALLOWED_FACULTY_EMAIL = 'bandaleaditya04567@gmail.com';

function isPrimaryTeacher(user) {
  return Boolean(
    user &&
      user.role === 'faculty' &&
      typeof user.email === 'string' &&
      user.email.trim().toLowerCase() === ALLOWED_FACULTY_EMAIL
  );
}

function isAuthorizedFaculty(user) {
  return Boolean(
    user &&
      user.role === 'faculty' &&
      (isPrimaryTeacher(user) || user.approvedTeacher === true)
  );
}

function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

function verifyPassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = decodeURIComponent(pair.slice(idx + 1).trim());
    cookies[key] = val;
  }
  return cookies;
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  mutateStore((store) => {
    if (!store.sessions) store.sessions = {};
    // Purge expired sessions lazily
    for (const [k, s] of Object.entries(store.sessions)) {
      if (!s || s.expiresAt <= now) {
        delete store.sessions[k];
      }
    }
    store.sessions[token] = { userId, createdAt: now, expiresAt };
  });
  return { token, expiresAt };
}

function getSessionUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;

  const store = readStore();
  if (!store || !store.sessions) return null;

  const session = store.sessions[token];
  if (!session) return null;

  if (session.expiresAt <= Date.now()) {
    mutateStore((s) => {
      if (s.sessions) delete s.sessions[token];
    });
    return null;
  }

  const user = (store.users || []).find((u) => u.id === session.userId);
  if (!user) return null;

  return {
    token,
    expiresAt: session.expiresAt,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      approvedTeacher: Boolean(user.approvedTeacher),
      isPrimaryTeacher: isPrimaryTeacher(user)
    }
  };
}

function destroySession(token) {
  if (!token) return;
  const store = readStore();
  if (!store || !store.sessions || !store.sessions[token]) return;
  mutateStore((s) => {
    if (s.sessions) delete s.sessions[token];
  });
}

function setSessionCookie(res, token, expiresAt) {
  const maxAge = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

function requireAuth(req, res, next) {
  const sessionInfo = getSessionUser(req);
  if (!sessionInfo) {
    return res.status(401).json({ error: 'Authentication required. Please log in again.' });
  }
  req.user = sessionInfo.user;
  req.sessionToken = sessionInfo.token;
  req.sessionExpiresAt = sessionInfo.expiresAt;
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access denied. You do not have permission for this resource.' });
    }
    if (req.user.role === 'faculty' && !isAuthorizedFaculty(req.user)) {
      return res.status(403).json({ error: 'Teacher access is restricted to the authorized faculty account.' });
    }
    return next();
  };
}

function requireSelfOrFaculty(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const targetId = req.params.id;
  if (req.user.role === 'faculty') {
    return next();
  }
  if (req.user.role === 'student' && req.user.id === targetId) {
    return next();
  }
  return res.status(403).json({ error: 'Forbidden: students can access only their own records.' });
}

module.exports = {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  ALLOWED_FACULTY_EMAIL,
  isPrimaryTeacher,
  isAuthorizedFaculty,
  hashPassword,
  verifyPassword,
  createSession,
  getSessionUser,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireRole,
  requireSelfOrFaculty
};
