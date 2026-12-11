// Which brochure PDF the bot sends, if any.
//  1. One uploaded on the admin Setup page (DATA_DIR/brochure.pdf).
//  2. The bundled one (BROCHURE_FILE), unless `npm run brochure` marked it as a
//     SAMPLE (made while gym.json still had TODO values). A sample is never
//     sent to a real lead.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

export const uploadedFile = () => path.join(config.dataDir, 'brochure.pdf');
const uploadedMeta = () => path.join(config.dataDir, 'brochure.json');
/** Written next to the PDF by scripts/build-brochure.mjs. */
export const sidecarOf = (pdf) => pdf.replace(/\.pdf$/i, '.json');

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

export function brochureInfo() {
  if (fs.existsSync(uploadedFile())) {
    const meta = readJson(uploadedMeta()) ?? {};
    return { ready: true, file: uploadedFile(), source: 'uploaded', name: meta.name || 'brochure.pdf', at: meta.at, size: fs.statSync(uploadedFile()).size };
  }
  const bundled = config.brochure.file;
  if (!fs.existsSync(bundled)) return { ready: false, file: null, source: 'none', reason: 'No brochure PDF yet' };
  const meta = readJson(sidecarOf(bundled));
  if (meta?.sample) {
    return { ready: false, file: null, source: 'sample', reason: 'Only the sample brochure exists (made before the real prices were filled in)' };
  }
  return { ready: true, file: bundled, source: 'bundled', name: path.basename(bundled), at: meta?.builtAt, size: fs.statSync(bundled).size };
}

export const isPdf = (buf) => Buffer.isBuffer(buf) && buf.length > 8 && buf.subarray(0, 5).toString('latin1') === '%PDF-';

export function saveUploadedBrochure(buf, name) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = `${uploadedFile()}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, uploadedFile());
  fs.writeFileSync(uploadedMeta(), JSON.stringify({ name: String(name || 'brochure.pdf').slice(0, 120), at: new Date().toISOString() }));
}
