// Keys and choices saved from the admin Setup page. They live in
// DATA_DIR/settings.json (readable only by the server's user) and take
// precedence over .env, so the gym can be connected without editing files.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { normalizePhone } from './phone.js';

const file = () => path.join(config.dataDir, 'settings.json');

// What .env said before any saved setting was applied, so clearing a saved
// value falls back to it.
const fromEnv = {
  whatsapp: { ...config.whatsapp },
  gemini: { ...config.gemini },
  owner: { ...config.owner, numbers: [...config.owner.numbers] },
  publicUrl: config.publicUrl,
};

export function loadSettings() {
  try {
    return JSON.parse(fs.readFileSync(file(), 'utf8'));
  } catch {
    return {};
  }
}

function writeSettings(s) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = `${file()}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file());
}

const WA_KEYS = ['token', 'phoneNumberId', 'appId', 'appSecret', 'wabaId', 'verifyToken'];

/** Copy saved settings onto the live config. Safe to call again after a save. */
export function applySettings() {
  const s = loadSettings();
  for (const k of WA_KEYS) config.whatsapp[k] = s.whatsapp?.[k] || fromEnv.whatsapp[k];
  config.gemini.apiKey = s.gemini?.apiKey || fromEnv.gemini.apiKey;
  config.gemini.model = s.gemini?.model || fromEnv.gemini.model;
  config.owner.numbers = Array.isArray(s.owner?.numbers) ? s.owner.numbers : fromEnv.owner.numbers;
  config.owner.alertTemplate = fromEnv.owner.alertTemplate || s.owner?.alertTemplate || '';
  config.owner.alertTemplateLang = fromEnv.owner.alertTemplate ? fromEnv.owner.alertTemplateLang : (s.owner?.alertTemplateLang || 'en');
  config.publicUrl = fromEnv.publicUrl || s.publicUrl || '';

  // Meta needs a secret word to confirm the webhook belongs to us. Nobody
  // has to type it: make one once and keep it.
  if (!config.whatsapp.verifyToken) {
    const verifyToken = crypto.randomBytes(18).toString('base64url');
    writeSettings({ ...s, whatsapp: { ...s.whatsapp, verifyToken } });
    config.whatsapp.verifyToken = verifyToken;
  }
  return s;
}

/** Merge a partial update (one level deep) into settings.json and apply it. */
export function saveSettings(patch) {
  const s = loadSettings();
  for (const [k, v] of Object.entries(patch)) {
    s[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(s[k] ?? {}), ...v } : v;
  }
  writeSettings(s);
  return applySettings();
}

/** "9876543210, +91 91234 56789" → ['919876543210', '919123456789'] */
export const parseNumbers = (text) => [...new Set(String(text ?? '').split(/[,\n;]+/).map(normalizePhone).filter(Boolean))];

/** Never show a saved secret again; show that one exists and its last 4 characters. */
export const mask = (v) => (v ? `saved ····${String(v).slice(-4)}` : '');

/** Which values came from .env (those can't be changed on the Setup page). */
export const envHas = {
  token: Boolean(fromEnv.whatsapp.token),
  phoneNumberId: Boolean(fromEnv.whatsapp.phoneNumberId),
  appSecret: Boolean(fromEnv.whatsapp.appSecret),
  gemini: Boolean(fromEnv.gemini.apiKey),
  owners: fromEnv.owner.numbers.length > 0,
};
