// "Paste the key and it works": the Setup page, the Meta auto-connect, the
// Gemini check, brochure upload, gym details editing and setup-mode start.
// Meta and Google are replaced by a fake fetch that behaves like their APIs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-setup-'));
const sampleBrochure = path.join(tmp, 'sample.pdf');
fs.writeFileSync(sampleBrochure, '%PDF-1.4 sample');
fs.writeFileSync(path.join(tmp, 'sample.json'), JSON.stringify({ sample: true }));
Object.assign(process.env, {
  NODE_ENV: 'test', ENV_FILE: path.join(tmp, 'none.env'), DATA_DIR: tmp, BROCHURE_FILE: sampleBrochure,
  GYM_CONFIG: new URL('./fixtures/gym-template.json', import.meta.url).pathname, 
  DRY_RUN: '', FAKE_AI: '', WHATSAPP_TOKEN: '', WHATSAPP_PHONE_NUMBER_ID: '', WHATSAPP_APP_SECRET: '', WHATSAPP_VERIFY_TOKEN: '',
  GEMINI_API_KEY: '', OWNER_NUMBERS: '', ADMIN_PASSWORD: 'pw', PUBLIC_URL: 'https://bot.example.com', REPLY_DELAY_MS: '20',
  GOOGLE_SHEET_ID: '', CRM_WEBHOOK_URL: '',
});

const { config } = await import('../src/config.js');
const { applySettings, loadSettings } = await import('../src/settings.js');
const { loadGym } = await import('../src/gym.js');
const { setupChecks } = await import('../src/setup.js');
const { brochureInfo } = await import('../src/brochure.js');
const { connectWhatsApp, testGemini } = await import('../src/meta-connect.js');
const { Store } = await import('../src/store.js');
const { createLeadSync } = await import('../src/leads/index.js');
const { createFakeAI } = await import('../src/ai.js');
const { createBot } = await import('../src/bot.js');
const { createApp } = await import('../src/app.js');
const wa = await import('../src/whatsapp.js');

const TOKEN = 'EAAG-real-looking-token-9f3a';
const SECRET = 'app-secret-77';
const APP = '1111';
const PHONE_ID = '2222';
const WABA = '3333';

/**
 * A pretend Graph API. `state` controls the account; `calls` records requests.
 * When asked to set the webhook it calls our GET /webhook like Meta does.
 */
function fakeMeta(state = {}) {
  const s = { expiresAt: 0, platform: 'CLOUD_API', templates: [], webhookTarget: null, geminiStatus: 200, ...state };
  const calls = [];
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? init.body : '';
    calls.push({ method, path: u.pathname.replace(/^\/v[\d.]+\//, ''), query: Object.fromEntries(u.searchParams), body, headers: init.headers ?? {} });
    const p = calls.at(-1).path;

    if (u.host === 'generativelanguage.googleapis.com') {
      if (s.geminiStatus === 404 && !u.pathname.includes('flash-latest')) return json(404, { error: { message: 'model not found' } });
      if (s.geminiStatus !== 200 && s.geminiStatus !== 404) return json(s.geminiStatus, { error: { message: 'API key not valid' } });
      return json(200, { candidates: [{ content: { parts: [{ text: 'OK' }] } }] });
    }
    const bearer = init.headers?.Authorization === `Bearer ${TOKEN}`;
    if (p === 'debug_token') {
      if (u.searchParams.get('access_token') !== `${APP}|${SECRET}`) return json(400, { error: { message: 'Invalid OAuth access token - Cannot parse access token' } });
      return json(200, { data: {
        is_valid: u.searchParams.get('input_token') === TOKEN, app_id: APP, expires_at: s.expiresAt,
        scopes: ['whatsapp_business_messaging', 'whatsapp_business_management'],
        granular_scopes: [{ scope: 'whatsapp_business_management', target_ids: [WABA] }, { scope: 'whatsapp_business_messaging', target_ids: [WABA] }],
      } });
    }
    if (!bearer && !p.endsWith('/subscriptions')) return json(401, { error: { message: 'bad token' } });
    if (p === PHONE_ID && method === 'GET') {
      return json(200, { id: PHONE_ID, display_phone_number: '+91 98000 11111', verified_name: 'Body Temple Gym', quality_rating: 'GREEN', platform_type: s.platform, status: 'CONNECTED' });
    }
    if (p === `${PHONE_ID}/register`) { s.platform = 'CLOUD_API'; return json(200, { success: true }); }
    if (p === `${WABA}/phone_numbers`) return json(200, { data: [{ id: PHONE_ID }] });
    if (p === `${WABA}/subscribed_apps` && method === 'POST') return json(200, { success: true });
    if (p === `${APP}/subscriptions` && method === 'POST') {
      const f = new URLSearchParams(body);
      if (f.get('access_token') !== `${APP}|${SECRET}`) return json(400, { error: { message: 'bad app token' } });
      // Meta verifies the callback before saving it.
      const target = s.webhookTarget ?? f.get('callback_url');
      const check = await fetch(`${target}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(f.get('verify_token'))}&hub.challenge=4242`).catch(() => null);
      if (!check?.ok || (await check.text()) !== '4242') return json(400, { error: { message: 'The URL couldn\'t be validated. Response does not match challenge', error_user_msg: 'The callback URL or verify token couldn\'t be validated.' } });
      return json(200, { success: true });
    }
    if (p === `${WABA}/message_templates` && method === 'GET') return json(200, { data: s.templates });
    if (p === `${WABA}/message_templates` && method === 'POST') {
      s.templates.push({ name: JSON.parse(body).name, status: 'PENDING', language: 'en' });
      return json(200, { id: '99', status: 'PENDING', category: 'UTILITY' });
    }
    return json(404, { error: { message: `unknown path ${p}` } });
  };
  return { fetchImpl, calls, state: s };
}

// ─── connectWhatsApp on its own ─────────────────────────────────────────────
const input = { token: TOKEN, phoneNumberId: PHONE_ID, appId: APP, appSecret: SECRET };

test('connect: finds the account, subscribes, sets the webhook and creates the alert template', async () => {
  const meta = fakeMeta({ webhookTarget: 'skip' });
  meta.fetchImpl = ((inner) => async (url, init) => {
    // No server here: pretend Meta's callback check passed.
    if (String(url).includes('/subscriptions')) return new Response('{"success":true}', { status: 200 });
    return inner(url, init);
  })(meta.fetchImpl);
  const r = await connectWhatsApp(input, { publicUrl: 'https://bot.example.com', verifyToken: 'vt', fetchImpl: meta.fetchImpl });
  assert.equal(r.ok, true, JSON.stringify(r.steps));
  assert.deepEqual(r.steps.map((s) => `${s.key}:${s.state}`), ['token:ok', 'number:ok', 'account:ok', 'register:ok', 'subscribe:ok', 'webhook:ok', 'template:warn']);
  assert.equal(r.info.wabaId, WABA);
  assert.equal(r.info.displayPhone, '+91 98000 11111');
  assert.equal(r.info.tokenExpires, 'never');
  assert.equal(r.info.templateStatus, 'PENDING');
  const tpl = JSON.parse(meta.calls.find((c) => c.path === `${WABA}/message_templates` && c.method === 'POST').body);
  assert.equal(tpl.category, 'UTILITY');
  assert.match(tpl.components[0].text, /^[^{].*\{\{1\}\}.*[^}]$/, 'the variable may not start or end the template');
});

test('connect: a wrong App secret stops at once with a plain reason', async () => {
  const meta = fakeMeta();
  const r = await connectWhatsApp({ ...input, appSecret: 'nope' }, { publicUrl: 'https://bot.example.com', verifyToken: 'vt', fetchImpl: meta.fetchImpl });
  assert.equal(r.ok, false);
  assert.equal(r.steps.length, 1);
  assert.equal(r.steps[0].state, 'fail');
  assert.match(r.steps[0].detail, /App ID \/ App secret/);
  assert.equal(meta.calls.length, 1);
});

test('connect: expiring token is a warning; unregistered number needs a PIN, then registers', async () => {
  const meta = fakeMeta({ expiresAt: Math.floor(Date.now() / 1000) + 3600 * 24, platform: 'NOT_APPLICABLE' });
  const opts = { publicUrl: 'http://127.0.0.1:8791', verifyToken: 'vt', fetchImpl: meta.fetchImpl };
  const first = await connectWhatsApp(input, opts);
  const st = Object.fromEntries(first.steps.map((s) => [s.key, s]));
  assert.equal(st.token.state, 'warn');
  assert.match(st.token.fix, /permanent/);
  assert.equal(st.register.state, 'fail');
  assert.match(st.register.fix, /6-digit PIN/);
  assert.equal(st.webhook.state, 'fail', 'Meta cannot reach a local http address');
  assert.equal(first.ok, false);

  await connectWhatsApp({ ...input, pin: '123456' }, opts);
  const reg = meta.calls.find((c) => c.path === `${PHONE_ID}/register`);
  assert.deepEqual(JSON.parse(reg.body), { messaging_product: 'whatsapp', pin: '123456' });
  assert.equal(meta.state.platform, 'CLOUD_API');
});

test('Gemini check: falls back to the latest model on 404, explains a bad key, accepts a key over quota', async () => {
  const fallback = await testGemini({ apiKey: 'k', model: 'gemini-old', fallbackModel: 'gemini-flash-latest', fetchImpl: fakeMeta({ geminiStatus: 404 }).fetchImpl });
  assert.deepEqual([fallback.ok, fallback.model], [true, 'gemini-flash-latest']);
  const badKey = await testGemini({ apiKey: 'k', model: 'm', fallbackModel: 'f', fetchImpl: fakeMeta({ geminiStatus: 400 }).fetchImpl });
  assert.equal(badKey.ok, false);
  assert.match(badKey.error, /did not accept this key/);
  const quota = await testGemini({ apiKey: 'k', model: 'm', fallbackModel: 'f', fetchImpl: fakeMeta({ geminiStatus: 429 }).fetchImpl });
  assert.equal(quota.ok, true);
  assert.match(quota.note, /quota/);
});

// ─── The whole flow through the admin pages ────────────────────────────────
let server; let base; let gym; let store; let leads; let meta;
const auth = { Authorization: `Basic ${Buffer.from('admin:pw').toString('base64')}` };
const form = (body) => ({ method: 'POST', redirect: 'manual', headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded', Origin: base }, body: new URLSearchParams(body) });
const page = async (p) => (await fetch(`${base}${p}`, { headers: auth })).text();

before(async () => {
  applySettings();
  gym = loadGym(config.gymConfigFile);
  store = new Store(config.dataDir);
  leads = createLeadSync({ store, config });
  const bot = createBot({ store, wa, ai: createFakeAI(), leads, gym });
  meta = fakeMeta();
  const app = createApp({ bot, store, wa, gym, fetchImpl: (url, init) => meta.fetchImpl(url, init) });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  meta.state.webhookTarget = `${base}/webhook`; // stands in for https://bot.example.com/webhook
});
after(() => { server.close(); leads.stop(); });

test('a fresh install shows what is missing and makes its own webhook verify token', async () => {
  assert.ok(config.whatsapp.verifyToken.length >= 20);
  assert.equal(loadSettings().whatsapp.verifyToken, config.whatsapp.verifyToken);
  const s = setupChecks(gym);
  assert.equal(s.live, false);
  assert.deepEqual(s.checks.filter((c) => c.required && !c.ok).map((c) => c.key), ['whatsapp', 'gemini', 'gym']);
  assert.equal(brochureInfo().ready, false, 'a SAMPLE brochure is never sent to a real lead');

  const html = await page('/admin/setup');
  assert.match(html, /3 steps left before the bot answers leads/);
  assert.match(html, /https:\/\/bot\.example\.com\/webhook/);
  const dash = await page('/admin');
  assert.match(dash, /The bot is not answering leads yet/);
});

test('pasting the WhatsApp keys connects everything and keeps the secrets hidden', async () => {
  const res = await fetch(`${base}/admin/setup/whatsapp`, form({ token: TOKEN, phoneNumberId: PHONE_ID, appId: APP, appSecret: SECRET }));
  assert.equal(res.status, 303);
  const s = loadSettings();
  assert.equal(s.lastConnect.ok, true, JSON.stringify(s.lastConnect.steps));
  assert.equal(s.whatsapp.token, TOKEN);
  assert.equal(s.whatsapp.wabaId, WABA);
  assert.equal(s.owner.alertTemplate, 'lead_desk_alert');
  assert.equal(config.whatsapp.token, TOKEN, 'used at once, no restart');
  assert.equal(config.owner.alertTemplate, 'lead_desk_alert');
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(tmp, 'settings.json')).mode & 0o777, 0o600);

  const hook = meta.calls.find((c) => c.path === `${APP}/subscriptions`);
  const f = new URLSearchParams(hook.body);
  assert.equal(f.get('callback_url'), 'https://bot.example.com/webhook');
  assert.equal(f.get('verify_token'), config.whatsapp.verifyToken);
  assert.equal(f.get('fields'), 'messages');

  const html = await page('/admin/setup');
  assert.ok(!html.includes(TOKEN) && !html.includes(SECRET), 'secrets are never shown again');
  assert.match(html, /saved ····9f3a/);
  assert.match(html, /\+91 98000 11111/);

  // Meta's messages are now accepted only with the new app secret.
  const raw = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });
  const sign = (key) => `sha256=${crypto.createHmac('sha256', key).update(raw).digest('hex')}`;
  const good = await fetch(`${base}/webhook`, { method: 'POST', body: raw, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sign(SECRET) } });
  const bad = await fetch(`${base}/webhook`, { method: 'POST', body: raw, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sign('other') } });
  assert.deepEqual([good.status, bad.status], [200, 401]);
});

test('keys that do not work are not saved, and the reason is shown', async () => {
  const before = loadSettings().whatsapp.appSecret;
  await fetch(`${base}/admin/setup/whatsapp`, form({ token: 'wrong', phoneNumberId: PHONE_ID, appId: APP, appSecret: 'nope' }));
  const s = loadSettings();
  assert.equal(s.whatsapp.appSecret, before);
  assert.equal(s.lastConnect.ok, false);
  assert.match(await page('/admin/setup'), /did not accept the App ID/);
  // Connect again with the good keys (empty fields keep the saved ones).
  await fetch(`${base}/admin/setup/whatsapp`, form({ token: '', phoneNumberId: '', appId: '', appSecret: '' }));
  assert.equal(loadSettings().lastConnect.ok, true);
});

test('Gemini key, owner numbers and the brochure are saved from the Setup page', async () => {
  await fetch(`${base}/admin/setup/gemini`, form({ key: 'AIza-test' }));
  assert.equal(config.gemini.apiKey, 'AIza-test');
  assert.equal(loadSettings().lastGemini.ok, true);

  const badNum = await fetch(`${base}/admin/setup/owner`, form({ numbers: '98765 43210\n12' }));
  assert.match(badNum.headers.get('location'), /err=/);
  await fetch(`${base}/admin/setup/owner`, form({ numbers: '98765 43210\n+91 91234 56789' }));
  assert.deepEqual(config.owner.numbers, ['919876543210', '919123456789']);

  const upload = (body, origin = base) => fetch(`${base}/admin/setup/brochure`, { method: 'POST', body, headers: { ...auth, 'Content-Type': 'application/pdf', Origin: origin, 'X-File-Name': 'Body%20Temple.pdf' } });
  assert.equal((await upload(Buffer.from('not a pdf at all'))).status, 400);
  assert.equal((await upload(Buffer.from('%PDF-1.7 real'), 'https://evil.example')).status, 403);
  assert.equal((await upload(Buffer.from('%PDF-1.7 real brochure'))).status, 200);
  const b = brochureInfo();
  assert.deepEqual([b.ready, b.source, b.name], [true, 'uploaded', 'Body Temple.pdf']);
  const dl = await fetch(`${base}/admin/brochure.pdf`, { headers: auth });
  assert.equal(await dl.text(), '%PDF-1.7 real brochure');
});

test('gym details: samples shown in grey, real values saved and used at once', async () => {
  const html = await page('/admin/gym');
  assert.match(html, /placeholder="e\.g\. Train hard\. Live strong\."/);
  assert.match(html, /placeholder="Monday – Saturday \| 5:30 AM – 10:30 PM/);
  assert.ok(!/value="TODO/.test(html), 'sample values are never pre-filled as real ones');

  const res = await fetch(`${base}/admin/gym`, form({
    name: 'Body Temple Gym', city: 'Pune', address: 'Shop 4, Baner Road, Pune 411045', frontDeskPhone: '+91 98000 11111',
    plans: 'Monthly | ₹1,800 | Full gym access\nYearly | ₹15,000',
    timings: 'Mon – Sat | 5:30 AM – 10:30 PM\nSunday | 7 AM – 12 PM',
    batches: 'Morning\nEvening', facilities: 'Cardio\nSteam bath', faqs: 'Is there parking? | Yes, free parking',
    neverPromise: 'Guaranteed weight loss', offers: '', admissionFee: 'No admission fee',
  }));
  assert.equal(res.status, 303);
  assert.equal(gym.city, 'Pune', 'the bot\'s own gym object is updated in place');
  assert.deepEqual(gym.plans[1], { name: 'Yearly', price: '₹15,000', includes: '' });
  assert.deepEqual(gym.faqs, [{ q: 'Is there parking?', a: 'Yes, free parking' }]);
  assert.ok(!JSON.stringify(gym).includes('TODO'));
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'gym.json'), 'utf8')).address, 'Shop 4, Baner Road, Pune 411045');

  const s = setupChecks(gym);
  assert.equal(s.left, 0);
  assert.equal(s.live, true);
  assert.match(await page('/admin/setup'), /The bot is live/);
  assert.match(await page('/admin/setup'), /wa\.me\/919800011111/);

  const empty = await fetch(`${base}/admin/gym`, form({ name: '' }));
  assert.equal(empty.status, 400);
  assert.equal(gym.name, 'Body Temple Gym');
});

test('setup pages need login and same-origin posts', async () => {
  const anon = await fetch(`${base}/admin/setup`, { redirect: 'manual' });
  assert.equal(anon.status, 303);
  assert.match(anon.headers.get('location'), /\/admin\/login\?next=%2Fadmin%2Fsetup/);
  const evil = await fetch(`${base}/admin/setup/gemini`, { ...form({ key: 'x' }), headers: { ...form({}).headers, Origin: 'https://evil.example' } });
  assert.equal(evil.status, 403);
});

// ─── Production start without keys ─────────────────────────────────────────
function startServer(env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-prod-'));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: { PATH: process.env.PATH, GYM_CONFIG: process.env.GYM_CONFIG, NODE_ENV: 'production', ENV_FILE: path.join(dir, 'none.env'), DATA_DIR: dir, HOST: '127.0.0.1', PORT: '0', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  return { child, output: () => out };
}

test('in production the server waits for setup instead of exiting; only a missing admin password stops it', async () => {
  const ok = startServer({ ADMIN_PASSWORD: 'pw' });
  const started = await new Promise((resolve) => {
    const t = setInterval(() => { if (/listening on/.test(ok.output())) { clearInterval(t); resolve(true); } }, 50);
    ok.child.on('exit', () => { clearInterval(t); resolve(false); });
    setTimeout(() => { clearInterval(t); resolve(false); }, 8000);
  });
  ok.child.kill('SIGTERM');
  assert.equal(started, true, ok.output());
  assert.match(ok.output(), /Setup not finished \(3 steps left\).*\/admin\/setup/);

  const noPw = startServer({ ADMIN_PASSWORD: '' });
  const code = await new Promise((r) => noPw.child.on('exit', r));
  assert.equal(code, 1);
  assert.match(noPw.output(), /ADMIN_PASSWORD is not set/);
});
