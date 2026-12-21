// Full pipeline with WhatsApp in dry-run and the keyword stand-in for Gemini.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-bot-'));
const brochure = path.join(tmp, 'brochure.pdf');
fs.writeFileSync(brochure, '%PDF-1.4 test');
Object.assign(process.env, {
  NODE_ENV: 'test', ENV_FILE: path.join(tmp, 'none.env'), DATA_DIR: tmp, BROCHURE_FILE: brochure,
  // The bundled sample gym file (all TODO), so the empty-gym behaviour is tested.
  GYM_CONFIG: new URL('./fixtures/gym-template.json', import.meta.url).pathname, 
  DRY_RUN: '1', FAKE_AI: '1', WHATSAPP_APP_SECRET: 'test-secret', WHATSAPP_VERIFY_TOKEN: 'verify-me',
  WHATSAPP_PHONE_NUMBER_ID: '123', REPLY_DELAY_MS: '30', OWNER_NUMBERS: '9999999999',
  ADMIN_PASSWORD: 'pw', GOOGLE_SHEET_ID: '', CRM_WEBHOOK_URL: '',
  // A second admin: owner@example.com / Second#pass1 (stored only as a scrypt hash).
  // Setup PIN 123456, stored as a scrypt hash.
  SETUP_PIN_HASH: (() => { const salt = crypto.randomBytes(16); return `${salt.toString('hex')}:${crypto.scryptSync('123456', salt, 32).toString('hex')}`; })(),
  ADMIN_EXTRA_USERS: (() => { const salt = crypto.randomBytes(16); return `owner@example.com:${salt.toString('hex')}:${crypto.scryptSync('Second#pass1', salt, 32).toString('hex')}`; })(),
});

const { config } = await import('../src/config.js');
const { loadGym } = await import('../src/gym.js');
const { Store } = await import('../src/store.js');
const { createLeadSync } = await import('../src/leads/index.js');
const { createFakeAI } = await import('../src/ai.js');
const { createBot } = await import('../src/bot.js');
const { createApp } = await import('../src/app.js');
const wa = await import('../src/whatsapp.js');
const ExcelJS = (await import('exceljs')).default;

let server; let base; let store; let bot; let leads; let gymRef;
const OWNER = '919999999999';
const auth = { Authorization: `Basic ${Buffer.from('admin:pw').toString('base64')}` };

before(async () => {
  store = new Store(config.dataDir);
  leads = createLeadSync({ store, config });
  const gym = loadGym(config.gymConfigFile);
  gymRef = gym;
  bot = createBot({ store, wa, ai: createFakeAI(), leads, gym });
  const app = createApp({ bot, store, wa, gym });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); leads.stop(); });

let seq = 0;
function payload(from, message, name = 'Rahul S') {
  return {
    object: 'whatsapp_business_account',
    entry: [{ id: 'waba', changes: [{ field: 'messages', value: {
      messaging_product: 'whatsapp', metadata: { phone_number_id: '123' },
      contacts: [{ wa_id: from, profile: { name } }],
      messages: [{ from, id: `wamid.${++seq}`, timestamp: `${Math.floor(Date.now() / 1000)}`, type: 'text', ...message }],
    } }] }],
  };
}
async function post(body, { sign = true } = {}) {
  const raw = JSON.stringify(body);
  const sig = `sha256=${crypto.createHmac('sha256', 'test-secret').update(raw).digest('hex')}`;
  return fetch(`${base}/webhook`, { method: 'POST', body: raw, headers: { 'Content-Type': 'application/json', ...(sign ? { 'X-Hub-Signature-256': sig } : {}) } });
}
async function say(from, text, extra = {}) {
  const res = await post(payload(from, { text: { body: text }, ...extra }));
  assert.equal(res.status, 200);
  await new Promise((r) => setTimeout(r, 60));
  await bot.idle();
}
const sentTo = (to) => wa.getOutbox().filter((m) => m.to === to);
async function excelRows() {
  await leads.flushAll();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(config.leads.excelFile);
  const ws = wb.getWorksheet('Leads');
  const headers = ws.getRow(1).values.slice(1);
  const rows = [];
  ws.eachRow((row, i) => { if (i > 1) rows.push(Object.fromEntries(headers.map((h, j) => [h, row.values[j + 1] ?? '']))); });
  return rows;
}

test('Meta webhook verification', async () => {
  const ok = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=abc123`);
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), 'abc123');
  const bad = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc123`);
  assert.equal(bad.status, 403);
});

test('unsigned or forged webhooks are rejected', async () => {
  assert.equal((await post(payload('919800000001', { text: { body: 'hi' } }), { sign: false })).status, 401);
  const forged = await fetch(`${base}/webhook`, { method: 'POST', body: JSON.stringify(payload('919800000001', { text: { body: 'hi' } })), headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=00' } });
  assert.equal(forged.status, 401);
  await bot.idle();
  assert.equal(store.get('919800000001'), undefined);
});

test('new lead: reply, brochure PDF, owner alert, Excel row', async () => {
  wa.clearOutbox();
  await say('919876543210', 'Hi, I saw your ad. What are the fees?', {
    referral: { source_type: 'ad', headline: 'New Year Offer – Join Body Temple', source_url: 'https://fb.me/x' },
  });
  const out = sentTo('919876543210');
  assert.equal(out[0].kind, 'text');
  assert.equal(out[1].kind, 'document');
  assert.equal(out[1].filename, 'Body-Temple-Gym-Brochure.pdf');
  const alert = sentTo(OWNER);
  assert.equal(alert.length, 1);
  assert.match(alert[0].text, /New WhatsApp lead/);
  assert.match(alert[0].text, /\+91 98765 43210/);

  const rows = await excelRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0]['Lead ID'], 'BT-0001');
  assert.equal(rows[0].Phone, '+91 98765 43210');
  assert.equal(rows[0]['WhatsApp Name'], 'Rahul S');
  assert.equal(rows[0].Source, 'Meta Ad (Click-to-WhatsApp)');
  assert.equal(rows[0]['Ad / Campaign'], 'New Year Offer – Join Body Temple');
  assert.equal(rows[0]['Brochure Sent'], 'Yes');
});

test('details fill in on the same row; brochure is not sent twice', async () => {
  wa.clearOutbox();
  await say('919876543210', 'My name is Rahul, I want weight loss, evening batch, yearly plan');
  assert.deepEqual(sentTo('919876543210').map((m) => m.kind), ['text']);
  const [row] = await excelRows();
  assert.equal(row.Name, 'Rahul');
  assert.equal(row.Goal, 'Weight loss');
  assert.equal(row['Preferred Time'], 'Evening');
  assert.equal(row['Plan Interest'], 'Yearly');
  assert.equal(sentTo(OWNER).length, 0, 'no alert for an ordinary follow-up');
});

test('a quick burst of messages gets one reply', async () => {
  wa.clearOutbox();
  const sends = ['hello', 'are you open sunday', 'and parking?'].map((t) => post(payload('919811111111', { text: { body: t } }, 'Priya')));
  await Promise.all(sends);
  await new Promise((r) => setTimeout(r, 60));
  await bot.idle();
  assert.equal(sentTo('919811111111').filter((m) => m.kind === 'text').length, 1);
  assert.equal(store.get('919811111111').messages.filter((m) => m.role === 'user').length, 3);
});

test('Meta re-sending the same message id is ignored', async () => {
  wa.clearOutbox();
  const body = payload('919811111111', { text: { body: 'duplicate test' } }, 'Priya');
  await post(body);
  await post(body);
  await new Promise((r) => setTimeout(r, 60));
  await bot.idle();
  assert.equal(sentTo('919811111111').length, 1);
});

test('trial booking alerts the owner', async () => {
  wa.clearOutbox();
  await say('919876543210', 'Ok I will come tomorrow for the trial');
  assert.match(sentTo(OWNER)[0].text, /Trial \/ visit booked/);
  assert.equal((await excelRows())[0].Status, 'Trial / visit booked');
});

test('asking for a person hands over: owner alerted, bot goes quiet', async () => {
  wa.clearOutbox();
  await say('919811111111', 'Can I talk to the manager about a discount?');
  assert.match(sentTo(OWNER)[0].text, /Lead needs a call/);
  assert.equal(store.get('919811111111').paused, true);
  wa.clearOutbox();
  await say('919811111111', 'hello?');
  assert.equal(sentTo('919811111111').length, 0, 'bot stays quiet after handover');
  const row = (await excelRows()).find((r) => r.Phone === '+91 98111 11111');
  assert.equal(row.Status, 'Needs call (handed to staff)');
  assert.equal(row['Follow-up Needed'], 'Yes');
});

test('owner WhatsApp commands', async () => {
  wa.clearOutbox();
  await say(OWNER, '#resume 9811111111');
  assert.match(sentTo(OWNER)[0].text, /bot resumed/);
  assert.equal(store.get('919811111111').paused, false);
  wa.clearOutbox();
  await say(OWNER, '#today');
  assert.match(sentTo(OWNER)[0].text, /Today: \d+ new lead/);
  assert.equal(store.get(OWNER), undefined, 'owner commands are not leads');
});

test('opt-out is respected and recorded', async () => {
  wa.clearOutbox();
  await say('919822222222', 'stop, not interested');
  const out = sentTo('919822222222');
  assert.deepEqual(out.map((m) => m.kind), ['text'], 'no brochure to someone who opted out');
  assert.equal((await excelRows()).find((r) => r.Phone === '+91 98222 22222').Status, 'Not interested');
});

test('voice notes are passed on (no crash without media in dry-run)', async () => {
  wa.clearOutbox();
  const res = await post(payload('919833333333', { type: 'audio', audio: { id: 'media1', mime_type: 'audio/ogg' } }, 'Amit'));
  assert.equal(res.status, 200);
  await new Promise((r) => setTimeout(r, 60));
  await bot.idle();
  assert.equal(store.get('919833333333').messages[0].text.startsWith('[Voice note]'), true);
  assert.ok(sentTo('919833333333').length >= 1);
});

test('admin page: login, list, Excel download, staff reply, CSRF guard', async () => {
  const anon = await fetch(`${base}/admin`, { redirect: 'manual' });
  assert.equal(anon.status, 303);
  assert.match(anon.headers.get('location'), /^\/admin\/login\?next=/);
  const list = await fetch(`${base}/admin`, { headers: auth });
  assert.equal(list.status, 200);
  const html = await list.text();
  assert.match(html, /\+91 98765 43210/);
  assert.match(html, /Rahul/);
  assert.match(html, /Needs a call/);

  const xlsx = await fetch(`${base}/admin/leads.xlsx`, { headers: auth });
  assert.equal(xlsx.status, 200);
  assert.match(xlsx.headers.get('content-type'), /spreadsheetml/);

  const blocked = await fetch(`${base}/admin/c/919876543210/reply`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://evil.example' }, body: 'text=hi', redirect: 'manual' });
  assert.equal(blocked.status, 403);

  wa.clearOutbox();
  const sent = await fetch(`${base}/admin/c/919876543210/reply`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded', Origin: base }, body: 'text=See+you+at+7+tomorrow!', redirect: 'manual' });
  assert.equal(sent.status, 303);
  assert.equal(sentTo('919876543210')[0].text, 'See you at 7 tomorrow!');
  assert.equal(store.get('919876543210').paused, true, 'bot steps back while staff chat');

  const conv = await fetch(`${base}/admin/c/919876543210`, { headers: auth });
  assert.match(await conv.text(), /See you at 7 tomorrow!/);
});

test('login page: wrong password refused, right one gives a session cookie', async () => {
  const form = (user, password) => fetch(`${base}/admin/login`, {
    method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: base },
    body: new URLSearchParams({ user, password, next: '/admin/c/919876543210' }),
  });
  const page = await fetch(`${base}/admin/login`);
  assert.match(await page.text(), /Welcome back/);
  const wrong = await form('admin', 'nope');
  assert.equal(wrong.status, 401);
  assert.match(await wrong.text(), /Wrong username or password/);
  const right = await form('admin', 'pw');
  assert.equal(right.status, 303);
  assert.equal(right.headers.get('location'), '/admin/c/919876543210');
  const cookie = right.headers.get('set-cookie').split(';')[0];
  assert.match(cookie, /^bt_session=/);
  const inside = await fetch(`${base}/admin`, { headers: { Cookie: cookie } });
  assert.equal(inside.status, 200);
  assert.match(await inside.text(), /New leads per day/);
  const forged = await fetch(`${base}/admin`, { headers: { Cookie: `${cookie.slice(0, -4)}AAAA` }, redirect: 'manual' });
  assert.equal(forged.status, 303, 'tampered cookie is not accepted');
  const evilNext = await fetch(`${base}/admin/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: base }, body: new URLSearchParams({ user: 'admin', password: 'pw', next: 'https://evil.example' }) });
  assert.equal(evilNext.headers.get('location'), '/admin');
});

test('a second admin (email + hashed password) can log in; wrong password and unknown users cannot', async () => {
  const login = (user, password) => fetch(`${base}/admin/login`, {
    method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: base },
    body: new URLSearchParams({ user, password, next: '/admin' }),
  });
  const ok = await login('Owner@Example.com', 'Second#pass1');
  assert.equal(ok.status, 303);
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  const page = await fetch(`${base}/admin`, { headers: { cookie }, redirect: 'manual' });
  assert.equal(page.status, 200, 'the second admin\'s session opens the dashboard');
  const html = await page.text();
  assert.match(html, /<div class="me">.*<b>owner<\/b><small>owner@example\.com<\/small>/s, 'the sidebar shows who is logged in');
  assert.doesNotMatch(html, /Bot is live<\/b>/, 'no bot status block in the sidebar foot');
  assert.equal((await login('owner@example.com', 'wrong')).status, 401);
  assert.equal((await login('someone@example.com', 'Second#pass1')).status, 401);
  assert.equal((await login('admin', 'pw')).status, 303, 'the main login still works');
  assert.ok(!JSON.stringify(process.env.ADMIN_EXTRA_USERS).includes('Second#pass1'), 'no plain password stored');
});

test('Setup page needs the Setup PIN; leads and gym details do not', async () => {
  const opts = { headers: auth, redirect: 'manual' };
  const locked = await fetch(`${base}/admin/setup`, opts);
  assert.equal(locked.status, 303);
  assert.match(locked.headers.get('location'), /^\/admin\/setup-pin\?next=/);
  assert.equal((await fetch(`${base}/admin/setup/gemini`, { ...opts, method: 'POST', headers: { ...auth, Origin: base } })).status, 403, 'saving keys is locked too');
  assert.equal((await fetch(`${base}/admin`, opts)).status, 200, 'dashboard is open');
  assert.equal((await fetch(`${base}/admin/gym`, opts)).status, 200, 'gym details are open');
  const tryPin = (pin) => fetch(`${base}/admin/setup-pin`, {
    method: 'POST', redirect: 'manual',
    headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded', Origin: base },
    body: new URLSearchParams({ pin, next: '/admin/setup#whatsapp' }),
  });
  assert.equal((await tryPin('000000')).status, 401);
  const ok = await tryPin('123456');
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get('location'), '/admin/setup#whatsapp');
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  const open = await fetch(`${base}/admin/setup`, { headers: { ...auth, cookie }, redirect: 'manual' });
  assert.equal(open.status, 200);
  assert.match(await open.text(), /Lock setup/);
  assert.equal((await fetch(`${base}/admin/setup`, { headers: { ...auth, cookie: 'bt_setup=9999999999999.forged' }, redirect: 'manual' })).status, 303, 'a forged unlock is refused');
});

test('WhatsApp ticks: sent → delivered → read from Meta\'s status updates; a failure shows on the message', async () => {
  wa.clearOutbox();
  await say('919833344455', 'Hi');
  const conv = store.get('919833344455');
  const sent = conv.messages.filter((m) => m.role === 'bot');
  assert.ok(sent.length >= 1 && sent.every((m) => m.wamid && m.status === 'sent'), 'every sent message keeps its WhatsApp id');
  const status = (id, st, extra = {}) => post({ object: 'whatsapp_business_account', entry: [{ id: 'waba', changes: [{ field: 'messages', value: {
    messaging_product: 'whatsapp', metadata: { phone_number_id: '123' },
    statuses: [{ id, status: st, recipient_id: '919833344455', timestamp: '1', ...extra }] } }] }] });
  await status(sent[0].wamid, 'delivered');
  await status(sent[0].wamid, 'read');
  await status(sent[0].wamid, 'delivered'); // late, out of order: must not go back
  assert.equal(conv.messages.find((m) => m.wamid === sent[0].wamid).status, 'read');
  if (sent[1]) {
    await status(sent[1].wamid, 'failed', { errors: [{ code: 131026, title: 'Message undeliverable' }] });
    assert.match(conv.messages.find((m) => m.wamid === sent[1].wamid).failed, /131026/);
  }
  const html = await (await fetch(`${base}/admin/c/919833344455`, { headers: auth })).text();
  assert.match(html, /title="Read"><svg class="ic tk read"/);
  assert.match(html, /class="m-chat-h"/);
  assert.match(html, /href="https:\/\/wa.me\/919833344455"/);
  const list = await (await fetch(`${base}/admin`, { headers: auth })).text();
  assert.match(list, /class="qa"><a class="wa" href="https:\/\/wa.me\/919833344455"/);
  assert.match(list, /<nav class="tabbar"/);
  const { CSS_FOR_TESTS } = await import('../src/admin/ui.js');
  assert.match(CSS_FOR_TESTS, /\[hidden\]\{display:none!important\}/, 'filtered-out rows stay hidden on phones (rows use display:grid there)');
});

test('team can set status, follow-up and notes; Excel shows them', async () => {
  const res = await fetch(`${base}/admin/c/919811111111/update`, {
    method: 'POST', redirect: 'manual',
    headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded', Origin: base },
    body: new URLSearchParams({ stage: 'joined', notes: 'Paid yearly at the desk' }),
  });
  assert.equal(res.status, 303);
  const c = store.get('919811111111');
  assert.equal(c.lead.stage, 'joined');
  assert.equal(c.lead.needsFollowup, false);
  const row = (await excelRows()).find((r) => r.Phone === '+91 98111 11111');
  assert.equal(row.Status, 'Joined');
  assert.equal(row['Team Notes'], 'Paid yearly at the desk');
  const page = await fetch(`${base}/admin/c/919811111111?ok=saved`, { headers: auth });
  const html = await page.text();
  assert.match(html, /Lead updated/);
  assert.match(html, /Paid yearly at the desk/);
  const bogus = await fetch(`${base}/admin/c/919811111111/update`, { method: 'POST', redirect: 'manual', headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded', Origin: base }, body: 'stage=hacked' });
  assert.equal(bogus.status, 303);
  assert.equal(store.get('919811111111').lead.stage, 'joined', 'unknown stages are ignored');
});

test('live refresh version only moves on real changes', async () => {
  const v1 = (await (await fetch(`${base}/admin/api/version`, { headers: auth })).json()).v;
  await post({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '123' }, statuses: [{ id: 'x', status: 'read', recipient_id: '919876543210' }] } }] }] });
  await bot.idle();
  const v2 = (await (await fetch(`${base}/admin/api/version`, { headers: auth })).json()).v;
  assert.equal(v2, v1, 'read receipts do not refresh the page');
  assert.equal((await fetch(`${base}/admin/api/version`)).status, 401);
});

test('data survives a restart', async () => {
  store.saveNow();
  const again = new Store(config.dataDir);
  assert.equal(again.get('919876543210').lead.name, 'Rahul');
  assert.equal(again.create('919800000009').leadId, `BT-${String(store.all().length + 1).padStart(4, '0')}`);
});

test('login page loads its 3D scene files without a login, and nothing else from node_modules', async () => {
  const page = await (await fetch(`${base}/admin/login`)).text();
  assert.match(page, /"three":"\/assets\/3d\/three\.module\.js"/);
  const lib = await fetch(`${base}/assets/3d/three.module.js`);
  assert.equal(lib.status, 200);
  assert.match(lib.headers.get('cache-control'), /max-age=86400/);
  assert.equal((await fetch(`${base}/assets/3d/three.core.js`)).status, 200);
  assert.equal((await fetch(`${base}/assets/3d/RoomEnvironment.js`)).status, 200);
  assert.equal((await fetch(`${base}/assets/3d/package.json`)).status, 404);
  assert.equal((await fetch(`${base}/assets/3d/..%2F..%2F.env`)).status, 404);
});

test('public website: real details only, WhatsApp buttons, staff-only sample preview', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Your body<br>is a/);
  assert.ok(!html.includes('TODO'), 'no placeholder text on the public page');
  assert.ok(!html.includes('₹1,500'), 'sample prices are never shown to visitors');
  assert.ok(!html.includes('शरीर हेच मंदिर'), 'sample tagline only in the preview');
  assert.match(html, /Ask for the current plans and fees/, 'no plans yet: ask instead of showing prices');
  assert.match(html, /href="#visit"><svg[^>]*>[\s\S]*?<span>Visit us<\/span>/, 'no WhatsApp and no phone yet: buttons point to the Visit section');
  assert.match(html, /href="\/admin\/login">Staff login/);
  assert.ok(!html.includes('class="vcard'), 'no empty info box when nothing is filled in');
  assert.ok(!/tel:\+91XXXXX/.test(html) && !html.includes('maps.app.goo.gl/...'), 'placeholder phone/maps never become links');

  // Staff preview shows the samples, clearly marked, and is not indexed.
  assert.equal((await fetch(`${base}/admin/website`, { redirect: 'manual' })).status, 303);
  const preview = await (await fetch(`${base}/admin/website`, { headers: auth })).text();
  assert.match(preview, /Preview with sample content/);
  assert.match(preview, /noindex/);
  assert.match(preview, /₹1,500/);
  assert.match(preview, /शरीर हेच मंदिर/);
});

test('public website with the real gym details: prices, contacts, rules, real brochure', async () => {
  const { renderSite } = await import('../src/web/site.js');
  const real = loadGym(new URL('../config/gym.json', import.meta.url).pathname);
  const html = renderSite(real);
  assert.ok(!html.includes('TODO'));
  assert.match(html, /WORKOUT IS<br><span class="red">Worship\.<\/span>/i);
  for (const price of ['₹2,499', '₹6,499', '₹11,499', '₹16,499', '₹31,999', '₹10,999']) assert.ok(html.includes(price), price);
  assert.match(html, /Couple/);
  assert.match(html, /Fees are not refundable/);
  assert.match(html, /<b>5%<\/b>/, 'offers show their number big');
  // No WhatsApp number connected yet: every button calls the first contact instead.
  assert.ok(!html.includes('wa.me/'));
  assert.match(html, /href="tel:\+919028352366"/);
  // Only Prashant Sir is shown (owner's request, 2026-12-21).
  assert.doesNotMatch(html, /Krushna|Niketan|8380838661|7666342318/);
  assert.match(html, /Call Prashant Sir/);
  assert.match(html, /Sunday<\/dt><dd>Closed/);
  assert.ok(!html.includes('Download the price list'), 'no PDF download link on the website (owner\'s request)');
  // The public PDF is the one the bot sends.
  const pdf = await fetch(`${base}/brochure.pdf`);
  assert.equal(pdf.status, 200);
  assert.equal(await pdf.text(), '%PDF-1.4 test');
});

test('privacy page: real details, legal name, data deletion; linked from the website footer', async () => {
  const res = await fetch(`${base}/privacy`);
  assert.equal(res.status, 200);
  const tpl = await res.text();
  assert.ok(!tpl.includes('TODO'), 'template gym: no samples on the privacy page');
  assert.match(tpl, /id="delete"/);
  const { renderPrivacy } = await import('../src/web/privacy.js');
  const { renderSite } = await import('../src/web/site.js');
  const real = loadGym(new URL('../config/gym.json', import.meta.url).pathname);
  const html = renderPrivacy(real);
  assert.match(html, /Body Temple Gym \(run by Shiv Keshar Family Health Club\)/);
  assert.match(html, /Basmat Road/);
  assert.match(html, /href="tel:\+919028352366"/);
  assert.match(html, /Google Gemini/);
  const site = renderSite(real);
  assert.match(site, /href="\/privacy"/);
  assert.match(site, /a unit of Shiv Keshar Family Health Club/);
});

test('welcome message set: a new lead gets the welcome, then the brochure, and the owner is alerted', async () => {
  gymRef.welcomeMessage = '{greeting}! 🙏\nWelcome to *Body Temple Gym*.';
  try {
    wa.clearOutbox();
    await say('919811111222', 'Hi, gym details please');
    const out = sentTo('919811111222');
    assert.deepEqual(out.map((m) => m.kind), ['text', 'document'], 'welcome first, then the PDF, nothing else');
    assert.match(out[0].body ?? out[0].text ?? JSON.stringify(out[0]), /Good (morning|afternoon|evening)! 🙏\nWelcome to \*Body Temple Gym\*/);
    assert.ok(wa.getOutbox().some((m) => m.to === OWNER), 'owner hears about the new lead');
    // The next message is answered normally (AI), without a second welcome or brochure.
    wa.clearOutbox();
    await say('919811111222', 'what are the timings?');
    const next = sentTo('919811111222');
    assert.deepEqual(next.map((m) => m.kind), ['text']);
    assert.doesNotMatch(JSON.stringify(next), /Welcome to/);
  } finally {
    delete gymRef.welcomeMessage;
  }
});

test('discount ask: the fixed "team will call" message with numbers, then the bot stays quiet until Resume', async () => {
  gymRef.handoverMessage = 'Thank you! 🙏\nOur team will call you shortly.\n📞 Prashant Sir – +91 90283 52366\n📍 Basmat Road, Parbhani';
  const hours = config.handoverHours;
  try {
    wa.clearOutbox();
    await say('919822233344', 'Can you give a discount? 2000 rs');
    const out = sentTo('919822233344');
    assert.deepEqual(out.map((m) => m.kind), ['text'], 'one message, no brochure');
    assert.equal(out[0].text, gymRef.handoverMessage);
    assert.equal(store.get('919822233344').paused, true);
    // HANDOVER_HOURS=0: still quiet even long after the handover.
    config.handoverHours = 0;
    store.get('919822233344').pausedAt = new Date(Date.now() - 30 * 86400_000).toISOString();
    wa.clearOutbox();
    await say('919822233344', 'hello? 2000 ok?');
    assert.equal(sentTo('919822233344').length, 0);
  } finally {
    config.handoverHours = hours;
    delete gymRef.handoverMessage;
  }
});

test('the real handover message has Prashant Sir\'s number and the address, and no other names', () => {
  const real = loadGym(new URL('../config/gym.json', import.meta.url).pathname);
  for (const n of ['Prashant Sir – +91 90283 52366', 'Basmat Road, Parbhani – 431401', 'google.com/maps']) assert.ok(real.handoverMessage.includes(n), n);
  assert.doesNotMatch(real.handoverMessage, /Krushna|Niketan|83808|76663/);
  assert.match(real.handoverMessage, /Our team will call you shortly/);
});

test('the real welcome message uses only the gym\'s own details', () => {
  const real = loadGym(new URL('../config/gym.json', import.meta.url).pathname);
  assert.match(real.welcomeMessage, /^\{greeting\}! 🙏/);
  assert.match(real.welcomeMessage, /Body Temple Gym/);
  assert.match(real.welcomeMessage, /6 AM – 12 PM & 5 PM – 10 PM/);
  assert.match(real.welcomeMessage, /Basmat Road, Parbhani/);
});

test('the shipped brochure is the gym\'s own posters, not a sample', async () => {
  const meta = JSON.parse(fs.readFileSync(new URL('../brochure/body-temple-brochure.json', import.meta.url), 'utf8'));
  assert.equal(meta.sample, false);
  const head = fs.readFileSync(new URL('../brochure/body-temple-brochure.pdf', import.meta.url)).subarray(0, 5).toString();
  assert.equal(head, '%PDF-');
});

test('no scrolling offer strip on the website (removed at the owner\'s request)', async () => {
  const { renderSite } = await import('../src/web/site.js');
  const html = renderSite(loadGym(new URL('../config/gym.json', import.meta.url).pathname));
  assert.ok(!html.includes('class="ticker"'));
  assert.match(html, /Ladies get 5% additional discount/, 'the offers still show in the Save more cards');
});
