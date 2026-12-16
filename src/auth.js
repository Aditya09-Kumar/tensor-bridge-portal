const crypto = require('crypto');
const dns = require('dns').promises;
const bcrypt = require('bcryptjs');
const { mutateStore, readStore } = require('./store');

const SESSION_COOKIE = 'ts_bridge_sid';
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const ALLOWED_FACULTY_EMAIL = 'bandaleaditya04567@gmail.com';
const BLOCKED_EMAIL_DOMAINS = new Set([
  'demo.local',
  'localhost',
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com'
]);

function isValidRealEmail(email) {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254 || trimmed.includes('..')) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(trimmed)) {
    return false;
  }
  const [localPart, domain] = trimmed.split('@');
  if (!localPart || localPart.startsWith('.') || localPart.endsWith('.')) return false;
  if (!domain || !/(?:\.[a-z]{2,}|\.xn--[a-z0-9-]+)$/.test(domain)) return false;
  if (
    BLOCKED_EMAIL_DOMAINS.has(domain) ||
    domain.endsWith('.local') ||
    domain.endsWith('.test') ||
    domain.endsWith('.invalid') ||
    domain.endsWith('.localhost') ||
    domain.endsWith('.internal')
  ) {
    return false;
  }
  return true;
}

async function hasValidMxRecord(email, dnsImpl = null) {
  if (process.env.SKIP_MX_CHECK === 'true') return true;
  if (!isValidRealEmail(email)) return false;
  const domain = email.trim().toLowerCase().split('@')[1];
  const withTimeout = (promise, ms = 3000) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), ms))
    ]);

  const resolveMx =
    dnsImpl && typeof dnsImpl.resolveMx === 'function'
      ? (d) => dnsImpl.resolveMx(d)
      : (d) => new dns.Resolver({ timeout: 2500, tries: 2 }).resolveMx(d);
  const lookupDomain =
    dnsImpl && typeof dnsImpl.lookup === 'function'
      ? (d) => dnsImpl.lookup(d)
      : (d) => dns.lookup(d);

  // Per RFC 5321, check MX records first; an email domain does not need an A/AAAA record when MX exists.
  try {
    const mxRecords = await withTimeout(resolveMx(domain), 3500);
    if (Array.isArray(mxRecords) && mxRecords.length > 0) {
      return mxRecords.some(
        (r) => r && typeof r.exchange === 'string' && r.exchange.trim() && r.exchange.trim() !== '.'
      );
    }
  } catch (err) {
    const code = err && err.code;
    if (code === 'ENOTFOUND') {
      return false;
    }
    if (code !== 'ENODATA') {
      return true;
    }
  }

  // RFC 5321 §5.1 fallback: domain exists with no MX records; check implicit A/AAAA record.
  try {
    const lookupRes = await withTimeout(lookupDomain(domain), 2500);
    return Boolean(lookupRes && lookupRes.address);
  } catch (err) {
    const code = err && err.code;
    if (code === 'ENOTFOUND' || code === 'ENODATA') {
      return false;
    }
    return true;
  }
}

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

function isHttpsRequest(req) {
  if (!req) return false;
  if (req.secure) return true;
  const proto = req.headers && req.headers['x-forwarded-proto'];
  return typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https';
}

function setSessionCookie(res, token, expiresAt, req = null) {
  const maxAge = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict${secureFlag}; Max-Age=${maxAge}`
  );
}

function clearSessionCookie(res, req = null) {
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict${secureFlag}; Max-Age=0`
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
  isValidRealEmail,
  hasValidMxRecord,
  isPrimaryTeacher,
  isAuthorizedFaculty,
  hashPassword,
  verifyPassword,
  parseCookies,
  createSession,
  getSessionUser,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireRole,
  requireSelfOrFaculty
};
