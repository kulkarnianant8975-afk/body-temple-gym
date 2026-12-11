#!/usr/bin/env node
// Builds brochure/body-temple-brochure.pdf from config/gym.json using headless Chrome.
// Usage: npm run brochure            (CHROME_PATH=/path/to/chrome to override)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadGym, findPlaceholders, stripTodo } from '../src/gym.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gymFile = path.resolve(ROOT, process.argv[2] ?? 'config/gym.json');
const outPdf = path.resolve(ROOT, process.argv[3] ?? 'brochure/body-temple-brochure.pdf');
const outHtml = outPdf.replace(/\.pdf$/, '.html');

const gym = loadGym(gymFile);
const sample = findPlaceholders(gym).length > 0;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const t = (s) => esc(stripTodo(s));
const keep = (s) => stripTodo(s) && !/^TODO$/i.test(String(s).trim());

const [first, ...rest] = gym.name.toUpperCase().split(' ');
const featured = gym.plans.findIndex((p) => /\b(yearly|annual|12)\b/i.test(p.name) && !/half/i.test(p.name));

const plans = gym.plans.map((p, i) => `
  <div class="plan${i === featured ? ' featured' : ''}">
    ${i === featured ? '<div class="tag">Best value</div>' : ''}
    <div class="pname">${t(p.name)}</div>
    <div class="price${stripTodo(p.price).length > 9 ? ' long' : ''}">${t(p.price)}</div>
    <div class="incl">${t(p.includes)}</div>
  </div>`).join('');

const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(gym.name)} – Brochure</title>
<style>
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
:root{--red:#e11d2e;--ink:#0d0d0d;--paper:#fff;--muted:#6b6b6b}
body{font-family:"Avenir Next","Helvetica Neue",Arial,sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.display{font-family:"Avenir Next Condensed","Oswald","Arial Narrow","Helvetica Neue",sans-serif;font-weight:800;letter-spacing:-.01em;text-transform:uppercase}
.page{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always}
.page:last-child{page-break-after:auto}
/* cover */
.cover{background:var(--ink);color:#fff;padding:22mm 18mm}
.cover:before{content:"";position:absolute;right:-60mm;top:-40mm;width:190mm;height:190mm;border-radius:50%;background:radial-gradient(circle at 35% 35%,#ff3b4c 0,var(--red) 38%,#7a0712 72%,transparent 73%)}
.cover:after{content:"";position:absolute;left:0;right:0;bottom:0;height:9mm;background:repeating-linear-gradient(-45deg,var(--red) 0 6mm,var(--ink) 6mm 12mm)}
.brandline{position:relative;font-size:11pt;letter-spacing:.35em;text-transform:uppercase;opacity:.75}
.title{position:relative;margin-top:62mm;font-size:92pt;line-height:.84}
.title span{display:block;color:transparent;-webkit-text-stroke:2px #fff}
.tagline{position:relative;margin-top:9mm;font-size:20pt;font-weight:600;max-width:120mm}
.tagline b{color:var(--red)}
.facts{position:absolute;left:18mm;right:18mm;bottom:22mm;display:grid;grid-template-columns:1fr 1fr 1fr;gap:8mm;border-top:1px solid rgba(255,255,255,.25);padding-top:8mm}
.facts h4{font-size:8.5pt;letter-spacing:.25em;text-transform:uppercase;color:var(--red);margin-bottom:2.5mm}
.facts p{font-size:10.5pt;line-height:1.45;opacity:.92}
/* inside */
.inside{padding:16mm 16mm 14mm}
.head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid var(--ink);padding-bottom:4mm;margin-bottom:8mm}
.head .display{font-size:30pt;line-height:1}.head .display em{font-style:normal;color:var(--red)}
.head small{font-size:9pt;color:var(--muted);letter-spacing:.2em;text-transform:uppercase}
.plans{display:grid;grid-template-columns:repeat(3,1fr);gap:5mm}
.plan{position:relative;border:1.5px solid #dcdcdc;border-radius:4mm;padding:6mm 5mm 5mm;min-height:44mm}
.plan.featured{background:var(--ink);color:#fff;border-color:var(--ink)}
.tag{position:absolute;top:-3mm;right:5mm;background:var(--red);color:#fff;font-size:7.5pt;font-weight:700;letter-spacing:.15em;text-transform:uppercase;padding:1.2mm 2.5mm;border-radius:1.5mm}
.pname{font-size:10pt;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--red)}
.price{font-family:"Avenir Next Condensed","Arial Narrow",sans-serif;font-weight:800;font-size:25pt;margin:2mm 0 2.5mm;line-height:1}
.price.long{font-size:19pt}
.incl{font-size:9pt;line-height:1.45;color:var(--muted)}.featured .incl{color:#cfcfcf}
.note{margin-top:4mm;font-size:9pt;color:var(--muted)}
.cols{display:grid;grid-template-columns:1.1fr 1fr;gap:10mm;margin-top:9mm}
h3{font-family:"Avenir Next Condensed","Arial Narrow",sans-serif;font-weight:800;text-transform:uppercase;font-size:15pt;margin-bottom:3.5mm}
h3:before{content:"";display:inline-block;width:5mm;height:5mm;background:var(--red);margin-right:2.5mm;vertical-align:-.5mm}
ul.ticks{list-style:none;columns:2;column-gap:6mm}
ul.ticks li{font-size:10pt;line-height:1.35;padding:1.4mm 0 1.4mm 5.5mm;position:relative;break-inside:avoid}
ul.ticks li:before{content:"";position:absolute;left:0;top:2.6mm;width:2.6mm;height:1.4mm;border-left:2px solid var(--red);border-bottom:2px solid var(--red);transform:rotate(-45deg)}
table{width:100%;border-collapse:collapse;font-size:10pt}td{padding:2.2mm 0;border-bottom:1px solid #e6e6e6}td:last-child{text-align:right;font-weight:600}
.batches{margin-top:3mm;font-size:9.5pt;color:var(--muted);line-height:1.6}
.offer{margin-top:8mm;background:var(--red);color:#fff;border-radius:4mm;padding:6mm 7mm;display:flex;justify-content:space-between;align-items:center;gap:8mm}
.offer .display{font-size:20pt;line-height:1.05}.offer p{font-size:10pt;opacity:.95;margin-top:1.5mm}
.offer .cta{background:#fff;color:var(--red);font-weight:800;font-size:10pt;letter-spacing:.08em;text-transform:uppercase;padding:3mm 5mm;border-radius:2mm;white-space:nowrap}
.foot{position:absolute;left:16mm;right:16mm;bottom:12mm;display:flex;justify-content:space-between;gap:6mm;font-size:9pt;color:var(--muted);border-top:1px solid #e3e3e3;padding-top:4mm}
.foot b{color:var(--ink)}
.watermark{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:9}
.watermark span{transform:rotate(-35deg);font:800 54pt "Avenir Next Condensed","Arial Narrow",sans-serif;color:rgba(225,29,46,.16);border:6px solid rgba(225,29,46,.16);padding:4mm 10mm;text-align:center;line-height:1.05}
</style></head><body>
${sample ? '<div class="watermark"><span>SAMPLE<br>PRICES NOT FINAL</span></div>' : ''}
<section class="page cover">
  <div class="brandline">${t(gym.city) ? `${t(gym.city)} · ` : ''}Fitness Club</div>
  <h1 class="title display">${esc(first)}${rest.length ? `<span>${esc(rest.join(' '))}</span>` : ''}</h1>
  <p class="tagline">${t(gym.tagline).replace(/\.\s*$/, '')}<b>.</b></p>
  <div class="facts">
    <div><h4>Timings</h4><p>${gym.timings.map((x) => `${t(x.days)}<br>${t(x.hours)}`).join('<br>')}</p></div>
    <div><h4>Visit us</h4><p>${t(gym.address)}</p></div>
    <div><h4>Call / WhatsApp</h4><p>${t(gym.frontDeskPhone)}${keep(gym.instagram) ? `<br>Instagram ${t(gym.instagram)}` : ''}</p></div>
  </div>
</section>
<section class="page inside">
  <div class="head"><div class="display">Membership <em>Plans</em></div><small>${esc(gym.name)}</small></div>
  <div class="plans">${plans}</div>
  ${keep(gym.admissionFee) ? `<p class="note">Admission: ${t(gym.admissionFee)}${keep(gym.paymentModes) ? ` · Payment: ${t(gym.paymentModes)}` : ''}</p>` : ''}
  <div class="cols">
    <div><h3>What you get</h3><ul class="ticks">${gym.facilities.filter(keep).map((f) => `<li>${t(f)}</li>`).join('')}</ul>
      ${keep(gym.trainers) ? `<p class="batches"><b>Trainers:</b> ${t(gym.trainers)}</p>` : ''}</div>
    <div><h3>Timings</h3><table>${gym.timings.map((x) => `<tr><td>${t(x.days)}</td><td>${t(x.hours)}</td></tr>`).join('')}</table>
      ${gym.batches?.length ? `<p class="batches">${gym.batches.filter(keep).map(t).join('<br>')}</p>` : ''}</div>
  </div>
  <div class="offer">
    <div><div class="display">${keep(gym.freeTrial) ? 'Your first session is on us' : 'Start this week'}</div>
      <p>${keep(gym.freeTrial) ? t(gym.freeTrial) : 'Visit us for a tour of the gym.'}${gym.offers?.filter(keep).length ? `<br>${gym.offers.filter(keep).map(t).join(' · ')}` : ''}</p></div>
    <div class="cta">Reply “TRIAL”</div>
  </div>
  <div class="foot"><span><b>${esc(gym.name)}</b> · ${t(gym.address)}</span><span>${t(gym.frontDeskPhone)}</span></div>
</section>
</body></html>`;

fs.mkdirSync(path.dirname(outPdf), { recursive: true });
fs.writeFileSync(outHtml, html);

const candidates = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
].filter(Boolean);
const chrome = candidates.find((c) => fs.existsSync(c));
if (!chrome) {
  console.error(`Chrome not found. Open ${outHtml} in a browser and "Save as PDF", or set CHROME_PATH.`);
  process.exit(1);
}
execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--hide-scrollbars',
  `--print-to-pdf=${outPdf}`, pathToFileURL(outHtml).href,
], { stdio: 'ignore' });
// The bot reads this to know whether the PDF is a sample it must not send.
fs.writeFileSync(outPdf.replace(/\.pdf$/i, '.json'), `${JSON.stringify({ sample, builtAt: new Date().toISOString(), from: path.relative(ROOT, gymFile) })}\n`);
console.log(`Brochure written: ${outPdf}${sample ? '\n(SAMPLE watermark on: config/gym.json still has TODO values)' : ''}`);
