import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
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

/** "name:salt:hash" entry for an extra admin (scrypt, hex). */
export function hashPassword(user, password, salt = crypto.randomBytes(16)) {
  return `${String(user).trim().toLowerCase()}:${salt.toString('hex')}:${crypto.scryptSync(String(password), salt, 32).toString('hex')}`;
}

const extraUsers = () => String(config.admin.extraUsers ?? '').split(',').map((e) => e.trim().split(':'))
  .filter((p) => p.length === 3 && p.every(Boolean)).map(([user, salt, hash]) => ({ user: user.toLowerCase(), salt, hash }));

const isAdmin = (user) => user === config.admin.user || extraUsers().some((u) => u.user === user);

/** The admin's name when the password is right, else ''. */
export function checkPassword(user, password) {
  if (!config.admin.password) return '';
  if (safeEqual(user, config.admin.user) && safeEqual(password, config.admin.password)) return config.admin.user;
  const name = String(user).trim().toLowerCase();
  for (const u of extraUsers()) {
    if (u.user !== name) continue;
    const want = Buffer.from(u.hash, 'hex');
    const got = crypto.scryptSync(String(password), Buffer.from(u.salt, 'hex'), want.length || 32);
    if (want.length === got.length && crypto.timingSafeEqual(want, got)) return u.user;
  }
  return '';
}

function readCookie(req) {
  const raw = (req.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return raw ? decodeURIComponent(raw.slice(COOKIE.length + 1)) : '';
}

/** The logged-in admin's name from the session cookie, or ''. */
function sessionUser(req) {
  const [payload, sig] = readCookie(req).split('.');
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return '';
  const [user, exp] = Buffer.from(payload, 'base64url').toString().split('|');
  return isAdmin(user) && Number(exp) > Date.now() ? user : '';
}

function basicUser(req) {
  const [scheme, value] = (req.get('authorization') ?? '').split(' ');
  if (scheme !== 'Basic' || !value) return '';
  const [user, ...rest] = Buffer.from(value, 'base64').toString().split(':');
  return checkPassword(user, rest.join(':'));
}

// Who is logged in, for the page being drawn (the sidebar shows it).
const who = new AsyncLocalStorage();
export const currentUser = () => who.getStore()?.user ?? '';

export function startSession(req, res, user = config.admin.user) {
  const payload = Buffer.from(`${user}|${Date.now() + SESSION_DAYS * 86400_000}`).toString('base64url');
  res.cookie(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/admin', maxAge: SESSION_DAYS * 86400_000,
  });
}

export const endSession = (res) => { res.clearCookie(COOKIE, { path: '/admin' }); res.clearCookie(PIN_COOKIE, { path: '/admin' }); };

// ─── Setup PIN: a second lock on the Setup page, where the keys are ─────────
const PIN_COOKIE = 'bt_setup';
const PIN_HOURS = 2;
export const setupPinOn = () => /^[0-9a-f]+:[0-9a-f]+$/.test(String(config.admin.setupPinHash ?? ''));

export function checkSetupPin(pin) {
  if (!setupPinOn()) return true;
  const [salt, hash] = config.admin.setupPinHash.split(':');
  const want = Buffer.from(hash, 'hex');
  const got = crypto.scryptSync(String(pin ?? '').trim(), Buffer.from(salt, 'hex'), want.length);
  return crypto.timingSafeEqual(want, got);
}

const pinSig = (payload) => crypto.createHmac('sha256', key()).update(`pin:${config.admin.setupPinHash}:${payload}`).digest('base64url');

export function unlockSetup(req, res) {
  const payload = String(Date.now() + PIN_HOURS * 3600_000);
  res.cookie(PIN_COOKIE, `${payload}.${pinSig(payload)}`, {
    httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/admin', maxAge: PIN_HOURS * 3600_000,
  });
}

export const lockSetup = (res) => res.clearCookie(PIN_COOKIE, { path: '/admin' });

function setupUnlocked(req) {
  const raw = (req.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${PIN_COOKIE}=`));
  const [payload, sig] = raw ? decodeURIComponent(raw.slice(PIN_COOKIE.length + 1)).split('.') : [];
  return Boolean(payload && sig && safeEqual(sig, pinSig(payload)) && Number(payload) > Date.now());
}

/** Setup pages need the PIN too (when one is set); otherwise → the PIN page. */
export function requireSetupPin(req, res, next) {
  if (!setupPinOn() || setupUnlocked(req)) return next();
  if (req.method !== 'GET') return res.status(403).type('text').send('Setup is locked. Enter the Setup PIN first.');
  res.redirect(303, `/admin/setup-pin?next=${encodeURIComponent(req.originalUrl)}`);
}

/** Logged in by cookie (browser) or Basic header (scripts). Otherwise → login page. */
export function requireLogin(req, res, next) {
  if (!config.admin.password) return res.status(404).type('text').send('Admin page is off: set ADMIN_PASSWORD.');
  const user = sessionUser(req) || basicUser(req);
  if (user) return who.run({ user }, next);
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
