import crypto from 'node:crypto';
import { config } from '../config.js';

const COOKIE = 'bt_session';
const SESSION_DAYS = 14;
const MAX_FAILS = 8;
const FAIL_WINDOW_MS = 15 * 60_000;
const fails = new Map(); // ip → failure timestamps

export function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

// Derived from the password, so changing ADMIN_PASSWORD logs everyone out.
const key = () => crypto.createHash('sha256').update(`bt-session:${config.admin.user}:${config.admin.password}`).digest();
const sign = (payload) => crypto.createHmac('sha256', key()).update(payload).digest('base64url');

export const checkPassword = (user, password) => Boolean(config.admin.password)
  && safeEqual(user, config.admin.user) && safeEqual(password, config.admin.password);

function readCookie(req) {
  const raw = (req.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return raw ? decodeURIComponent(raw.slice(COOKIE.length + 1)) : '';
}

function validSession(req) {
  const [payload, sig] = readCookie(req).split('.');
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return false;
  const [user, exp] = Buffer.from(payload, 'base64url').toString().split('|');
  return user === config.admin.user && Number(exp) > Date.now();
}

function validBasic(req) {
  const [scheme, value] = (req.get('authorization') ?? '').split(' ');
  if (scheme !== 'Basic' || !value) return false;
  const [user, ...rest] = Buffer.from(value, 'base64').toString().split(':');
  return checkPassword(user, rest.join(':'));
}

export function startSession(req, res) {
  const payload = Buffer.from(`${config.admin.user}|${Date.now() + SESSION_DAYS * 86400_000}`).toString('base64url');
  res.cookie(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/admin', maxAge: SESSION_DAYS * 86400_000,
  });
}

export const endSession = (res) => res.clearCookie(COOKIE, { path: '/admin' });

/** Logged in by cookie (browser) or Basic header (scripts). Otherwise → login page. */
export function requireLogin(req, res, next) {
  if (!config.admin.password) return res.status(404).type('text').send('Admin page is off: set ADMIN_PASSWORD.');
  if (validSession(req) || validBasic(req)) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'login required' });
  res.redirect(303, `/admin/login?next=${encodeURIComponent(req.originalUrl)}`);
}

/** Only our own pages may post forms (stops other sites using the saved login). */
export function sameOrigin(req, res, next) {
  const origin = req.get('origin') || req.get('referer');
  try {
    if (origin && new URL(origin).host === req.get('host')) return next();
  } catch { /* malformed header */ }
  res.status(403).type('text').send('Bad origin');
}

export function tooManyFails(ip) {
  const recent = (fails.get(ip) ?? []).filter((t) => Date.now() - t < FAIL_WINDOW_MS);
  fails.set(ip, recent);
  return recent.length >= MAX_FAILS;
}

export function recordFail(ip) {
  fails.set(ip, [...(fails.get(ip) ?? []), Date.now()]);
  if (fails.size > 5000) fails.clear();
}

/** Where to go after login: our own admin paths only. */
export const safeNext = (n) => (typeof n === 'string' && /^\/admin(\/[\w\-./?=&%#]*)?$/.test(n) && !n.startsWith('/admin/login') ? n : '/admin');
