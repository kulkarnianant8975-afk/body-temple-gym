import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.GYM_CONFIG = new URL('./fixtures/gym-template.json', import.meta.url).pathname;
process.env.ENV_FILE = path.join(os.tmpdir(), 'no-such.env');
process.env.GEMINI_API_KEY = 'test-key';
process.env.WHATSAPP_APP_SECRET = 'sekret';

const { normalizePhone, formatPhone } = await import('../src/phone.js');
const { findPlaceholders, loadGym } = await import('../src/gym.js');
const { toContents, parseGeminiResponse, createGeminiAI } = await import('../src/ai.js');
const { verifySignature } = await import('../src/whatsapp.js');
const { buildSystemPrompt } = await import('../src/prompt.js');
const { config } = await import('../src/config.js');

test('phone numbers', () => {
  assert.equal(normalizePhone('98765 43210'), '919876543210');
  assert.equal(normalizePhone('+91-98765-43210'), '919876543210');
  assert.equal(normalizePhone('09876543210'), '919876543210');
  assert.equal(normalizePhone('12'), '');
  assert.equal(formatPhone('919876543210'), '+91 98765 43210');
  assert.equal(formatPhone('447700900123'), '+447700900123');
});

test('placeholders are found', () => {
  assert.deepEqual(findPlaceholders({ a: 'ok', b: ['TODO: x', 'fine'], c: { d: 'TODO' } }), ['b[0]', 'c.d']);
  assert.ok(findPlaceholders(loadGym(config.gymConfigFile)).length > 0, 'the test fixture is the sample template');
  assert.deepEqual(findPlaceholders(loadGym(new URL('../config/gym.json', import.meta.url).pathname)), [], 'the shipped gym.json has only real details');
});

test('webhook signature check', () => {
  const body = Buffer.from('{"a":1}');
  const good = `sha256=${crypto.createHmac('sha256', 'sekret').update(body).digest('hex')}`;
  assert.equal(verifySignature(body, good), true);
  assert.equal(verifySignature(body, 'sha256=deadbeef'), false);
  assert.equal(verifySignature(body, undefined), false);
});

test('chat history becomes alternating Gemini turns', () => {
  const c = toContents([
    { role: 'bot', text: 'orphan' },
    { role: 'user', text: 'hi' }, { role: 'user', text: 'fees?' },
    { role: 'bot', text: 'Hello!' }, { role: 'staff', text: 'Call you at 5' },
  ]);
  assert.deepEqual(c.map((x) => x.role), ['user', 'model']);
  assert.equal(c[0].parts[0].text, 'hi\nfees?');
  assert.match(c[1].parts[0].text, /\[Team member replied\]: Call you at 5/);
});

test('Gemini response parsing skips thoughts and tolerates wrapped JSON', () => {
  const r = parseGeminiResponse({ candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text: '```json\n{"reply":"Hi!","stage":"engaged"}\n```' }] } }] });
  assert.equal(r.reply, 'Hi!');
  assert.throws(() => parseGeminiResponse({ promptFeedback: { blockReason: 'SAFETY' } }), /SAFETY/);
});

test('system prompt carries gym facts, known lead info and the date', () => {
  const gym = loadGym(config.gymConfigFile);
  const conv = { profileName: 'Rahul S', lead: { name: 'Rahul', goal: 'Weight loss' }, source: 'WhatsApp', adHeadline: '', brochureSentAt: null };
  const p = buildSystemPrompt(gym, { conv, now: new Date('2026-12-08T06:00:00Z'), timezone: 'Asia/Kolkata' });
  assert.match(p, /Body Temple Gym/);
  // Sample values never reach the AI: a lead must not be quoted a made-up price.
  assert.doesNotMatch(p, /TODO/);
  assert.doesNotMatch(p, /₹1,500/);
  assert.match(p, /Monthly: price not confirmed yet/);
  assert.match(p, /Goal: Weight loss/);
  assert.match(p, /8 December 2026/);
});

test('the AI is told which coming days the gym is closed, and what each lead stage means', async () => {
  const { buildSystemPrompt } = await import('../src/prompt.js');
  const real = loadGym(new URL('../config/gym.json', import.meta.url).pathname);
  const conv = { profileName: 'Ravi', lead: {}, source: 'WhatsApp', adHeadline: '', brochureSentAt: 'x' };
  // Saturday 19 Dec 2026, 8 PM in India: tomorrow is Sunday, when the gym is closed.
  const p = buildSystemPrompt(real, { conv, now: new Date('2026-12-19T14:30:00Z'), timezone: 'Asia/Kolkata' });
  assert.match(p, /- Saturday 19 Dec \(today\)\n- Sunday 20 Dec \(tomorrow\) – CLOSED, never suggest this day\n- Monday 21 Dec\n/);
  assert.equal((p.match(/CLOSED, never suggest/g) ?? []).length, 1, 'only Sunday is closed in the next 7 days');
  assert.match(p, /- interested: asked about prices, fees, plans or batches for themselves/);
  assert.match(p, /- trial_booked: agreed a specific day/);
});

test('price-lowering messages are always handed to the team; normal questions are not', async () => {
  const { asksLowerPrice } = await import('../src/bot.js');
  for (const t of ['Can you make 2000 for gym membership', '2000 rs', '2000', 'Its high', 'too costly', 'any discount?', 'kuch kam karo', 'kam karo na', '2000 chalega?', '1800 me do', 'थोडं कमी करा ना', 'महाग आहे', 'बहुत महंगा है', 'my budget is 1500', 'price kami kara'])
    assert.ok(asksLowerPrice(t), t);
  for (const t of ['What is the fee for 3 months?', 'Which batch is best for weight loss?', 'Is there any winter offer?', 'I want 3 months plan', '6499 plan details', 'my weight is 85', 'timing 6 am?', 'Hello! I\'d like to know more about Body Temple Gym.', 'Can I come tomorrow?', 'Couple membership price?', 'चपाती खावी की भाकरी?'])
    assert.ok(!asksLowerPrice(t), t);
});

test('Gemini request shape, retry on 503 and fallback model on 404', async () => {
  const calls = [];
  const replies = [
    { status: 503, body: { error: { message: 'overloaded' } } },
    { status: 404, body: { error: { message: 'model not found' } } },
    { status: 200, body: { candidates: [{ content: { parts: [{ text: '{"reply":"Namaste!","stage":"engaged","send_brochure":false,"handover":false,"opt_out":false,"needs_followup":false,"summary":"x"}' }] } }] } },
  ];
  const realFetch = globalThis.fetch;
  const realTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn) => realTimeout(fn, 0); // skip retry back-off
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), key: init.headers['x-goog-api-key'] });
    const r = replies.shift();
    return new Response(JSON.stringify(r.body), { status: r.status });
  };
  try {
    const ai = createGeminiAI(loadGym(config.gymConfigFile));
    const conv = { profileName: '', lead: {}, source: 'WhatsApp', adHeadline: '', brochureSentAt: null };
    const out = await ai.respond({ conv, history: [{ role: 'user', text: 'hi' }, { role: 'bot', text: 'hello' }], parts: [{ text: 'fees?' }] });
    assert.equal(out.reply, 'Namaste!');
  } finally {
    globalThis.fetch = realFetch;
    globalThis.setTimeout = realTimeout;
  }
  assert.equal(calls.length, 3);
  assert.match(calls[0].url, /models\/gemini-3\.5-flash:generateContent$/);
  assert.match(calls[2].url, /models\/gemini-flash-latest:generateContent$/);
  assert.equal(calls[0].key, 'test-key');
  const b = calls[0].body;
  assert.equal(b.generationConfig.responseMimeType, 'application/json');
  assert.ok(b.generationConfig.responseSchema.properties.reply);
  assert.deepEqual(b.contents.map((c) => c.role), ['user', 'model', 'user']);
  assert.match(b.systemInstruction.parts[0].text, /Body Temple Gym/);
});

test('the AI knows the real plans, rules and contacts from the posters', async () => {
  const real = loadGym(new URL('../config/gym.json', import.meta.url).pathname);
  const p = buildSystemPrompt(real, { conv: { lead: {} }, now: new Date('2026-12-11T06:00:00Z'), timezone: 'Asia/Kolkata' });
  assert.match(p, /Couple plans:\n- 1 Month: ₹3,999/);
  assert.match(p, /Group training plans:[\s\S]*₹11,999 \(Group of 4\)/);
  assert.match(p, /Fees are not refundable/);
  assert.match(p, /Prashant Sir: 9028352366/);
  assert.match(p, /About the prices: Winter special offer prices/);
  assert.match(p, /Sunday: Closed/);
});
