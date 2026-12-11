import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { log } from './log.js';

const outbox = []; // dry-run record of everything that would have been sent

export const getOutbox = () => outbox;
export const clearOutbox = () => { outbox.length = 0; };

export class WhatsAppError extends Error {
  constructor(status, error) {
    super(`WhatsApp API ${status}: ${error?.message ?? 'unknown error'}${error?.error_data?.details ? ` (${error.error_data.details})` : ''}`);
    this.status = status;
    this.code = error?.code;
  }
  /** 131047: more than 24 h since the person last wrote; only templates are allowed. */
  get outsideWindow() { return this.code === 131047; }
}

function recordDryRun(kind, payload) {
  const entry = { at: new Date().toISOString(), kind, ...payload };
  outbox.push(entry);
  try {
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.appendFileSync(path.join(config.dataDir, 'outbox.log'), `${JSON.stringify(entry)}\n`);
  } catch { /* logging only */ }
  log.info(`[dry-run] ${kind} → ${payload.to ?? ''} ${payload.text ?? payload.filename ?? payload.template ?? ''}`.trim());
  return { messages: [{ id: `dry-${crypto.randomUUID()}` }] };
}

async function graph(pathname, { method = 'POST', json, form } = {}) {
  const w = config.whatsapp;
  const res = await fetch(`https://graph.facebook.com/${w.graphVersion}/${pathname}`, {
    method,
    headers: { Authorization: `Bearer ${w.token}`, ...(json ? { 'Content-Type': 'application/json' } : {}) },
    body: json ? JSON.stringify(json) : form,
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new WhatsAppError(res.status, data.error);
  return data;
}

const message = (to, body) => graph(`${config.whatsapp.phoneNumberId}/messages`, {
  json: { messaging_product: 'whatsapp', recipient_type: 'individual', to, ...body },
});

export async function sendText(to, text) {
  if (config.whatsapp.dryRun) return recordDryRun('text', { to, text });
  return message(to, { type: 'text', text: { body: text.slice(0, 4096), preview_url: true } });
}

export async function sendTemplate(to, template, lang, params = []) {
  if (config.whatsapp.dryRun) return recordDryRun('template', { to, template, params });
  return message(to, {
    type: 'template',
    template: {
      name: template,
      language: { code: lang },
      components: params.length
        ? [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: String(p).replace(/[\n\t]+/g, ' ').replace(/ {4,}/g, '   ').slice(0, 1000) })) }]
        : [],
    },
  });
}

// Uploaded media ids last 30 days at Meta. Cache them so the PDF is uploaded
// once a month instead of once per lead, and re-upload when the file changes.
const MEDIA_MAX_AGE_MS = 25 * 24 * 3600_000;
const mediaCacheFile = () => path.join(config.dataDir, 'media-cache.json');

function readMediaCache() {
  try { return JSON.parse(fs.readFileSync(mediaCacheFile(), 'utf8')); } catch { return {}; }
}

async function uploadedMediaId(file, mimeType, { force = false } = {}) {
  const stat = fs.statSync(file);
  const cache = readMediaCache();
  const hit = cache[file];
  if (!force && hit && hit.size === stat.size && hit.mtimeMs === stat.mtimeMs && Date.now() - hit.uploadedAt < MEDIA_MAX_AGE_MS) {
    return hit.id;
  }
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mimeType);
  form.append('file', new Blob([fs.readFileSync(file)], { type: mimeType }), path.basename(file));
  const { id } = await graph(`${config.whatsapp.phoneNumberId}/media`, { form });
  cache[file] = { id, uploadedAt: Date.now(), size: stat.size, mtimeMs: stat.mtimeMs };
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.writeFileSync(mediaCacheFile(), JSON.stringify(cache, null, 2));
  log.info(`Uploaded ${path.basename(file)} to WhatsApp (media id ${id})`);
  return id;
}

export async function sendDocument(to, { file, filename, caption }) {
  if (config.whatsapp.dryRun) return recordDryRun('document', { to, filename, caption });
  const send = (id) => message(to, { type: 'document', document: { id, filename, caption } });
  const id = await uploadedMediaId(file, 'application/pdf');
  try {
    return await send(id);
  } catch (err) {
    // A media id Meta has already expired: upload again once.
    if (err instanceof WhatsAppError && !err.outsideWindow && err.status === 400) {
      return send(await uploadedMediaId(file, 'application/pdf', { force: true }));
    }
    throw err;
  }
}

/** Blue ticks plus the "typing…" indicator while Gemini thinks. Best effort. */
export async function markReadAndTyping(messageId) {
  if (config.whatsapp.dryRun || !messageId) return;
  try {
    await graph(`${config.whatsapp.phoneNumberId}/messages`, {
      json: { messaging_product: 'whatsapp', status: 'read', message_id: messageId, typing_indicator: { type: 'text' } },
    });
  } catch (err) {
    log.debug(`markRead failed: ${err.message}`);
  }
}

/** Voice notes and photos the person sends, as bytes for Gemini. */
export async function downloadMedia(mediaId) {
  if (config.whatsapp.dryRun) return null;
  const meta = await graph(mediaId, { method: 'GET' });
  if (meta.file_size && meta.file_size > 15 * 1024 * 1024) return null;
  const res = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${config.whatsapp.token}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Media download failed: ${res.status}`);
  return { data: Buffer.from(await res.arrayBuffer()), mimeType: (meta.mime_type || '').split(';')[0] };
}

/** Meta signs every webhook with the app secret; reject anything else. */
export function verifySignature(rawBody, header) {
  if (!config.whatsapp.appSecret || !rawBody || !header?.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', config.whatsapp.appSecret).update(rawBody).digest();
  const given = Buffer.from(header.slice(7), 'hex');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}
