import { config } from './config.js';
import { log } from './log.js';
import { buildSystemPrompt, RESPONSE_SCHEMA } from './prompt.js';
import { brochureInfo } from './brochure.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/models';
const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Earlier chat as Gemini turns. Staff replies count as ours; same-role turns are merged. */
export function toContents(messages) {
  const contents = [];
  for (const m of messages) {
    const role = m.role === 'user' ? 'user' : 'model';
    const text = m.role === 'staff' ? `[Team member replied]: ${m.text}` : m.text;
    const last = contents.at(-1);
    if (last?.role === role) last.parts[0].text += `\n${text}`;
    else contents.push({ role, parts: [{ text }] });
  }
  while (contents[0]?.role === 'model') contents.shift(); // must start with the person
  return contents;
}

export function parseGeminiResponse(data) {
  const cand = data?.candidates?.[0];
  const text = (cand?.content?.parts ?? []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  if (!text) {
    throw new Error(`Gemini returned no text (finishReason=${cand?.finishReason ?? 'none'}, block=${data?.promptFeedback?.blockReason ?? 'none'})`);
  }
  let out;
  try {
    out = JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Gemini reply was not JSON');
    out = JSON.parse(m[0]);
  }
  if (typeof out.reply !== 'string' || !out.reply.trim()) throw new Error('Gemini JSON had no reply');
  return out;
}

async function callGemini(model, body) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.gemini.apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    lastErr = Object.assign(new Error(`Gemini ${res.status}: ${data?.error?.message ?? 'error'}`), { status: res.status });
    if (!RETRYABLE.has(res.status)) break;
    await sleep(1000 * 3 ** attempt);
  }
  throw lastErr;
}

/**
 * @param {object} p
 * @param {object} p.conv      conversation record (history + known lead fields)
 * @param {Array}  p.history   earlier messages, oldest first
 * @param {Array}  p.parts     this turn: [{text}] and/or [{inline_data:{mime_type,data}}]
 */
export function createGeminiAI(gym) {
  let model = config.gemini.model;
  return {
    async respond({ conv, history, parts }) {
      const body = {
        systemInstruction: { parts: [{ text: buildSystemPrompt(gym, { conv, now: new Date(), timezone: config.timezone, autoBrochure: config.brochure.trigger === 'first_message', hasBrochure: brochureInfo().ready }) }] },
        contents: [...toContents(history.slice(-24)), { role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA },
      };
      try {
        return parseGeminiResponse(await callGemini(model, body));
      } catch (err) {
        // Google retires model ids; fall back to the moving "latest" alias once.
        if (err.status === 404 && model !== config.gemini.fallbackModel) {
          log.warn(`Gemini model "${model}" not found; switching to "${config.gemini.fallbackModel}". Update GEMINI_MODEL.`);
          model = config.gemini.fallbackModel;
          return parseGeminiResponse(await callGemini(model, body));
        }
        throw err;
      }
    },
  };
}

/** Keyword stand-in for Gemini so the whole pipeline can be tested without a key. */
export function createFakeAI() {
  return {
    async respond({ conv, parts }) {
      const text = parts.map((p) => p.text ?? '').join(' ');
      const t = text.toLowerCase();
      const out = {
        reply: '', name: '', goal: '', preferred_time: '', plan_interest: '', visit_datetime: '', language: 'English',
        stage: conv.lead.stage === 'new' ? 'engaged' : conv.lead.stage, send_brochure: false, handover: false,
        handover_reason: '', opt_out: false, needs_followup: false, summary: '', voice_or_image_text: '',
      };
      const name = text.match(/(?:my name is|i am|i'm|this is)\s+([A-Z][a-z]+)/i);
      if (name) out.name = name[1];
      if (/weight|fat|slim/.test(t)) out.goal = 'Weight loss';
      else if (/muscle|bulk|gain/.test(t)) out.goal = 'Muscle gain';
      if (/morning/.test(t)) out.preferred_time = 'Morning';
      if (/evening/.test(t)) out.preferred_time = 'Evening';
      if (/yearly|annual/.test(t)) out.plan_interest = 'Yearly';
      if (/monthly/.test(t)) out.plan_interest = 'Monthly';
      if (/trial|visit|come tomorrow/.test(t)) { out.stage = 'trial_booked'; out.visit_datetime = 'Tomorrow'; }
      if (/brochure|price list|details again/.test(t)) out.send_brochure = true;
      if (/talk to|call me|discount|manager/.test(t)) { out.handover = true; out.handover_reason = 'Asked for a person'; }
      if (/\bstop\b|not interested/.test(t)) { out.opt_out = true; out.stage = 'not_interested'; }
      if (parts.some((p) => p.inline_data)) out.voice_or_image_text = '(voice note)';
      out.reply = out.opt_out ? 'No problem, we won\'t message you again. 🙏'
        : out.handover ? 'Sure! A team member will call you shortly. 🙏'
          : `Thanks for messaging ${conv.lead.name || out.name || 'us'}! What is your fitness goal?`;
      out.summary = [out.goal, out.preferred_time, out.plan_interest].filter(Boolean).join(', ') || 'Enquiry';
      return out;
    },
  };
}
