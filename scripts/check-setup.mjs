#!/usr/bin/env node
// Checks every key and setting against the real services, without messaging anyone.
// Usage: npm run check                      (reads .env)
//        npm run check -- --send 98765xxxxx (also sends one test WhatsApp + the brochure to that number)
import fs from 'node:fs';
import { config, fatalProblems } from '../src/config.js';
import { applySettings } from '../src/settings.js';
import { loadCurrentGym } from '../src/gym-store.js';
import { setupChecks } from '../src/setup.js';
import { brochureInfo } from '../src/brochure.js';
import { createSheetSync } from '../src/leads/gsheet.js';
import { normalizePhone } from '../src/phone.js';

const ok = (m) => console.log(`  ✅ ${m}`);
const bad = (m) => { console.log(`  ❌ ${m}`); process.exitCode = 1; };
const info = (m) => console.log(`  ℹ️  ${m}`);

console.log('\nBody Temple bot – setup check\n');

console.log('Settings (.env plus anything saved on the admin Setup page)');
applySettings();
const gym = loadCurrentGym();
fatalProblems().forEach(bad);
for (const c of setupChecks(gym).checks) (c.ok ? ok : c.required ? bad : info)(`${c.label}: ${c.detail}`);

console.log('\nGemini');
if (!config.gemini.apiKey) bad('GEMINI_API_KEY missing');
else {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': config.gemini.apiKey } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) bad(`Key rejected: ${data?.error?.message ?? res.status}`);
  else {
    const names = (data.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', ''));
    ok('Key works');
    if (names.includes(config.gemini.model)) ok(`Model "${config.gemini.model}" available`);
    else bad(`Model "${config.gemini.model}" not offered to this key. Flash models it can use: ${names.filter((n) => /flash/.test(n)).join(', ') || '(none)'}`);
    const t = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${config.gemini.model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.gemini.apiKey },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with the single word: ready' }] }] }),
    });
    const td = await t.json().catch(() => ({}));
    if (t.ok) ok(`Test call answered: "${td.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text).join('').trim()}"`);
    else bad(`Test call failed: ${td?.error?.message ?? t.status}`);
  }
}

console.log('\nWhatsApp');
const w = config.whatsapp;
if (!w.token || !w.phoneNumberId) bad('WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID missing');
else {
  const res = await fetch(`https://graph.facebook.com/${w.graphVersion}/${w.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status,name_status,messaging_limit_tier`, { headers: { Authorization: `Bearer ${w.token}` } });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) bad(`Token/phone id rejected: ${d?.error?.message ?? res.status}`);
  else {
    ok(`Number ${d.display_phone_number} – "${d.verified_name}"`);
    info(`Display name status: ${d.name_status ?? '?'} · quality: ${d.quality_rating ?? '?'} · limit tier: ${d.messaging_limit_tier ?? '?'}`);
  }
  const dbg = await fetch(`https://graph.facebook.com/${w.graphVersion}/debug_token?input_token=${encodeURIComponent(w.token)}`, { headers: { Authorization: `Bearer ${w.token}` } });
  const dd = (await dbg.json().catch(() => ({}))).data;
  if (dd?.expires_at === 0) ok('Token never expires (system user token)');
  else if (dd?.expires_at) bad(`Token expires ${new Date(dd.expires_at * 1000).toLocaleString()} – use a permanent System User token (SETUP.md step 1.6)`);
}
if (!w.appSecret) bad('WHATSAPP_APP_SECRET missing'); else ok('App secret set');
if (!w.verifyToken) bad('WHATSAPP_VERIFY_TOKEN missing'); else ok('Verify token set');

console.log('\nBrochure');
const brochure = brochureInfo();
if (brochure.ready) {
  const kb = Math.round(brochure.size / 1024);
  ok(`${brochure.file} (${kb} KB)`);
  if (kb > 100 * 1024) bad('PDF is over WhatsApp\'s 100 MB limit');
} else info(`${brochure.reason} – leads get no PDF until one is uploaded on the Setup page`);

console.log('\nLeads');
if (config.leads.excel) ok(`Excel file: ${config.leads.excelFile} (download from /admin/leads.xlsx)`);
if (config.leads.sheetId) {
  if (!fs.existsSync(config.leads.serviceAccountFile)) bad(`Service account file not found: ${config.leads.serviceAccountFile}`);
  else {
    const email = JSON.parse(fs.readFileSync(config.leads.serviceAccountFile, 'utf8')).client_email;
    try {
      const sheet = createSheetSync({ sheetId: config.leads.sheetId, tab: config.leads.sheetTab, keyFile: config.leads.serviceAccountFile });
      await sheet.upsert({
        leadId: 'BT-TEST', phone: '910000000000', profileName: 'Setup check (delete this row)', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        source: 'Setup check', adHeadline: '', brochureSentAt: null, paused: false, optedOut: false, pauseReason: '', messages: [],
        lead: { name: 'Setup check – delete this row', goal: '', preferredTime: '', planInterest: '', visitDateTime: '', language: '', stage: 'new', summary: '', needsFollowup: false },
      });
      ok(`Google Sheet writable (added a "BT-TEST" row – delete it). Tab: ${config.leads.sheetTab}`);
    } catch (err) {
      bad(`Google Sheet not writable: ${err.response?.data?.error?.message ?? err.message}. Share the sheet with ${email} as Editor.`);
    }
  }
} else info('No Google Sheet configured (optional)');
if (config.leads.crmWebhookUrl) info(`CRM webhook: ${config.leads.crmWebhookUrl}`);

console.log('\nOwner alerts');
if (config.owner.numbers.length) ok(`Alerts (${[...config.owner.alerts].join(', ')}) go to: ${config.owner.numbers.join(', ')}`);
else info('OWNER_NUMBERS empty – nobody is alerted about new leads');
if (config.owner.numbers.length && !config.owner.alertTemplate) {
  info('No OWNER_ALERT_TEMPLATE: alerts only arrive if the owner messaged the bot in the last 24 h (SETUP.md step 5)');
}

const sendIdx = process.argv.indexOf('--send');
if (sendIdx > 0) {
  const to = normalizePhone(process.argv[sendIdx + 1]);
  console.log(`\nTest send to ${to}`);
  const wa = await import('../src/whatsapp.js');
  try {
    await wa.sendText(to, `✅ Test message from the ${gym.name || 'gym'} WhatsApp bot.`);
    ok('Text sent');
    if (brochure.ready) {
      await wa.sendDocument(to, { file: brochure.file, filename: config.brochure.filename, caption: config.brochure.caption });
      ok('Brochure sent');
    }
  } catch (err) {
    bad(`${err.message}${err.outsideWindow ? ' – first send any message FROM that phone TO the bot number, then retry within 24 h.' : ''}`);
  }
}

console.log(process.exitCode ? '\nFix the ❌ items above.\n' : '\nAll good.\n');
