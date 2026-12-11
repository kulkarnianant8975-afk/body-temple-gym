#!/usr/bin/env node
// Chat with a running bot as if you were a lead on WhatsApp, from the terminal.
// Start the bot first with DRY_RUN=1 (replies are printed, nothing is sent):
//   DRY_RUN=1 npm start            (uses GEMINI_API_KEY from .env for real AI replies)
//   DRY_RUN=1 FAKE_AI=1 npm start  (no key needed)
// then:  npm run simulate -- 9876543210 "Rahul"
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { config } from '../src/config.js';
import { normalizePhone } from '../src/phone.js';

const from = normalizePhone(process.argv[2] ?? '9876500000');
const name = process.argv[3] ?? 'Test Lead';
const url = `http://127.0.0.1:${config.port}/webhook`;
const outbox = path.join(config.dataDir, 'outbox.log');

if (!config.whatsapp.appSecret) {
  console.error('Set WHATSAPP_APP_SECRET in .env (any value works for local testing).');
  process.exit(1);
}

let offset = fs.existsSync(outbox) ? fs.statSync(outbox).size : 0;
function showReplies() {
  if (!fs.existsSync(outbox)) return;
  const buf = fs.readFileSync(outbox);
  const fresh = buf.subarray(offset).toString();
  offset = buf.length;
  for (const line of fresh.split('\n').filter(Boolean)) {
    const m = JSON.parse(line);
    const who = m.to === from ? 'BOT → you' : `BOT → ${m.to} (owner alert)`;
    if (m.kind === 'text') console.log(`\n\x1b[32m${who}:\x1b[0m ${m.text}`);
    if (m.kind === 'document') console.log(`\n\x1b[32m${who}:\x1b[0m 📄 ${m.filename} – ${m.caption}`);
    if (m.kind === 'template') console.log(`\n\x1b[32m${who}:\x1b[0m [template ${m.template}] ${m.params.join(' ')}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
console.log(`Chatting as ${name} (+${from}) with ${url}. Empty line to quit.`);
console.log('Tip: start with "ad:" to pretend you came from a Click-to-WhatsApp ad, e.g. "ad: Hi, price?"');
const ask = () => process.stdout.write('\nyou: ');
ask();
for await (const line of rl) {
  let text = line.trim();
  if (!process.stdin.isTTY) console.log(text);
  if (!text) break;
  const fromAd = text.startsWith('ad:');
  if (fromAd) text = text.slice(3).trim();
  const body = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [{ id: 'sim', changes: [{ field: 'messages', value: {
      messaging_product: 'whatsapp', metadata: { phone_number_id: config.whatsapp.phoneNumberId || 'sim' },
      contacts: [{ wa_id: from, profile: { name } }],
      messages: [{
        from, id: `wamid.sim.${crypto.randomUUID()}`, timestamp: `${Math.floor(Date.now() / 1000)}`, type: 'text', text: { body: text },
        ...(fromAd ? { referral: { source_type: 'ad', headline: 'Simulated ad', source_url: 'https://fb.me/sim' } } : {}),
      }],
    } }] }],
  });
  const sig = `sha256=${crypto.createHmac('sha256', config.whatsapp.appSecret).update(body).digest('hex')}`;
  const res = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sig } }).catch((e) => ({ status: e.message }));
  if (res.status !== 200) { console.log(`Bot answered ${res.status}. Is it running (npm start) with the same .env?`); ask(); continue; }
  // Reply waits REPLY_DELAY_MS, then Gemini; poll the outbox for up to 40 s.
  const start = Date.now();
  const before = offset;
  while (Date.now() - start < 40_000) {
    await new Promise((r) => setTimeout(r, 500));
    if (fs.existsSync(outbox) && fs.statSync(outbox).size > before) { await new Promise((r) => setTimeout(r, 1200)); break; }
  }
  showReplies();
  ask();
}
rl.close();
