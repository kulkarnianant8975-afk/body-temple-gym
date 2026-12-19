import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePhone } from './phone.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const envFile = process.env.ENV_FILE || path.join(ROOT, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const env = (name, fallback = '') => (process.env[name] ?? '').trim() || fallback;
const bool = (name, fallback = false) => {
  const v = env(name);
  return v === '' ? fallback : /^(1|true|yes|on)$/i.test(v);
};
const num = (name, fallback) => {
  const v = Number(env(name));
  return Number.isFinite(v) && env(name) !== '' ? v : fallback;
};

const dataDir = path.resolve(ROOT, env('DATA_DIR', 'data'));

export const config = {
  env: env('NODE_ENV', 'development'),
  isProduction: env('NODE_ENV') === 'production',
  port: num('PORT', 8791),
  // Public HTTPS address of this server, e.g. https://bot.bodytemplegym.in.
  // Used to point Meta's webhook here. Taken from the browser address if empty.
  publicUrl: env('PUBLIC_URL').replace(/\/+$/, ''),
  host: env('HOST', '127.0.0.1'),
  dataDir,
  gymConfigFile: path.resolve(ROOT, env('GYM_CONFIG', 'config/gym.json')),

  brochure: {
    file: path.resolve(ROOT, env('BROCHURE_FILE', 'brochure/body-temple-brochure.pdf')),
    filename: env('BROCHURE_FILENAME', 'Body-Temple-Gym-Brochure.pdf'),
    caption: env('BROCHURE_CAPTION', 'Here is our brochure with all membership plans and prices 💪'),
    // first_message: send it right after the first reply to every new lead.
    // ai: send only when the person asks for details/prices.
    trigger: env('BROCHURE_TRIGGER', 'first_message'),
  },

  whatsapp: {
    token: env('WHATSAPP_TOKEN'),
    phoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID'),
    appSecret: env('WHATSAPP_APP_SECRET'),
    appId: env('WHATSAPP_APP_ID'),
    wabaId: env('WHATSAPP_WABA_ID'),
    verifyToken: env('WHATSAPP_VERIFY_TOKEN'),
    graphVersion: env('WHATSAPP_GRAPH_VERSION', 'v23.0'),
    // Log outgoing messages instead of sending them (local testing).
    dryRun: bool('DRY_RUN'),
  },

  gemini: {
    apiKey: env('GEMINI_API_KEY'),
    model: env('GEMINI_MODEL', 'gemini-3.5-flash'),
    fallbackModel: env('GEMINI_FALLBACK_MODEL', 'gemini-flash-latest'),
    // Rule-based stand-in for Gemini, for tests without a key. Never use live.
    fake: bool('FAKE_AI'),
  },

  owner: {
    numbers: env('OWNER_NUMBERS').split(',').map(normalizePhone).filter(Boolean),
    alerts: new Set(env('OWNER_ALERTS', 'new,handover,trial').split(',').map((s) => s.trim()).filter(Boolean)),
    // Optional approved template so alerts arrive even when the owner has not
    // messaged the bot in the last 24 hours. Body must have one {{1}} variable.
    alertTemplate: env('OWNER_ALERT_TEMPLATE'),
    alertTemplateLang: env('OWNER_ALERT_TEMPLATE_LANG', 'en'),
  },

  leads: {
    excel: bool('EXCEL_ENABLED', true),
    excelFile: path.join(dataDir, 'leads.xlsx'),
    sheetId: env('GOOGLE_SHEET_ID'),
    sheetTab: env('GOOGLE_SHEET_TAB', 'Leads'),
    serviceAccountFile: env('GOOGLE_SERVICE_ACCOUNT_FILE') ? path.resolve(ROOT, env('GOOGLE_SERVICE_ACCOUNT_FILE')) : '',
    crmWebhookUrl: env('CRM_WEBHOOK_URL'),
    crmWebhookSecret: env('CRM_WEBHOOK_SECRET'),
  },

  site: {
    // Optional Meta pixel on the public website (PageView + Contact on WhatsApp clicks).
    pixelId: env('SITE_META_PIXEL_ID'),
  },

  admin: {
    user: env('ADMIN_USER', 'admin'),
    password: env('ADMIN_PASSWORD'),
    // More admins, comma-separated "name:salt:hash" (hex scrypt; make one with
    // node scripts/hash-password.mjs <name> <password>). Plain passwords are never stored.
    extraUsers: env('ADMIN_EXTRA_USERS'),
    // Optional 6-digit PIN that also guards the Setup page (keys), as "salt:hash"
    // from: node scripts/hash-password.mjs setup <pin>  (only the part after "setup:").
    setupPinHash: env('SETUP_PIN_HASH'),
  },

  // Wait this long after a message before replying, so 3 quick messages get one answer.
  replyDelayMs: num('REPLY_DELAY_MS', 2500),
  // After handing a chat to staff, the bot stays quiet this long, then resumes.
  handoverHours: num('HANDOVER_HOURS', 24),
  // Caps Gemini spend if someone spams the number.
  maxMessagesPerHour: num('MAX_MESSAGES_PER_HOUR', 30),
  timezone: env('TIMEZONE', 'Asia/Kolkata'),
};

/**
 * Problems that make running impossible or unsafe. Everything else (keys, gym
 * details, brochure) is shown on the admin Setup page instead, so the server
 * can run and be configured from the browser.
 */
export function fatalProblems() {
  const p = [];
  if (!config.admin.password) p.push('ADMIN_PASSWORD is not set (the admin and Setup pages need it)');
  if (config.isProduction && config.gemini.fake) p.push('FAKE_AI must not be on in production');
  if (config.isProduction && config.whatsapp.dryRun) p.push('DRY_RUN must not be on in production');
  if (config.leads.sheetId && !config.leads.serviceAccountFile) p.push('GOOGLE_SHEET_ID set but GOOGLE_SERVICE_ACCOUNT_FILE is not');
  return p;
}
