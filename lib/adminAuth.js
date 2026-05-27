const crypto = require('crypto');

const COOKIE_NAME = 'pv_admin_session';
const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function getAdminCredentials() {
  const login = typeof process.env.ADMIN_LOGIN === 'string' ? process.env.ADMIN_LOGIN.trim() : '';
  const password =
    typeof process.env.ADMIN_PASSWORD === 'string' ? process.env.ADMIN_PASSWORD : '';
  return { login, password };
}

function getSessionSecret() {
  const fromEnv = process.env.ADMIN_SESSION_SECRET;
  if (typeof fromEnv === 'string' && fromEnv.trim()) return fromEnv.trim();
  const { password } = getAdminCredentials();
  return password || 'change-me-admin-session';
}

function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function createSessionToken() {
  const issuedAt = Date.now();
  const payload = `admin:${issuedAt}`;
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('hex');
  return Buffer.from(`${payload}.${sig}`).toString('base64url');
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return false;
  let decoded;
  try {
    decoded = Buffer.from(token, 'base64url').toString('utf8');
  } catch {
    return false;
  }
  const dot = decoded.lastIndexOf('.');
  if (dot === -1) return false;
  const payload = decoded.slice(0, dot);
  const sig = decoded.slice(dot + 1);
  if (!payload.startsWith('admin:')) return false;
  const issuedAt = Number(payload.slice('admin:'.length));
  if (!Number.isFinite(issuedAt)) return false;
  if (Date.now() - issuedAt > SESSION_MAX_AGE_MS) return false;
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

function isAdminAuthenticated(req) {
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[COOKIE_NAME]);
}

function requireAdmin(req, res, next) {
  const { login, password } = getAdminCredentials();
  if (!login || !password) {
    return res.status(503).json({
      ok: false,
      error: 'Admin login is not configured. Set ADMIN_LOGIN and ADMIN_PASSWORD in .env.',
    });
  }
  if (!isAdminAuthenticated(req)) {
    return res.status(401).json({ ok: false, error: 'Unauthorized.' });
  }
  return next();
}

function setAdminSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_MAX_AGE_MS / 1000)}${secure}`
  );
}

function clearAdminSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

module.exports = {
  COOKIE_NAME,
  getAdminCredentials,
  isAdminAuthenticated,
  requireAdmin,
  createSessionToken,
  setAdminSessionCookie,
  clearAdminSessionCookie,
};
