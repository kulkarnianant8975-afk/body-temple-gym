// The public privacy policy at /privacy. Meta asks for one before the app can
// be published, and it is also the "data deletion instructions" URL (#delete).
// Only real gym details are used (TODO samples are stripped).
import { withoutPlaceholders } from '../gym.js';
import { normalizePhone, formatPhone } from '../phone.js';
import { siteWhatsApp } from './site.js';
import { FONT_FACE } from './assets.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const PRIVACY_UPDATED = '18 December 2026';

export function renderPrivacy(rawGym) {
  const g = withoutPlaceholders(rawGym);
  const name = g.name || 'Body Temple Gym';
  const who = g.legalName ? `${name} (run by ${g.legalName})` : name;
  const wa = siteWhatsApp(rawGym);
  const phones = [...new Set([g.frontDeskPhone, ...(g.contacts ?? []).map((c) => c.phone)].map(normalizePhone).filter(Boolean))];
  const reach = [
    wa && `WhatsApp <a href="https://wa.me/${wa}">${esc(formatPhone(wa))}</a>`,
    phones[0] && `phone <a href="tel:+${phones[0]}">${esc(formatPhone(phones[0]))}</a>`,
    g.address && `or visit us at ${esc(g.address)}`,
  ].filter(Boolean).join(', ');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Privacy policy · ${esc(name)}</title>
<meta name="description" content="How ${esc(name)} uses the details you share with us on WhatsApp.">
<link rel="icon" href="/assets/img/logo.png">
<style>
${FONT_FACE}
:root{--red:#e11d2a;--gold:#ffc72c;--mut:#a3a3ad;--line:#26262c}
*{box-sizing:border-box}
body{margin:0;background:#0b0b0d;color:#e8e8ee;font:16px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--gold)}
header{display:flex;align-items:center;gap:12px;padding:18px clamp(18px,5vw,80px);border-bottom:1px solid var(--line)}
header a{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font:400 20px/1 Anton,Impact,sans-serif;letter-spacing:.06em}
header img{border-radius:50%}
main{max-width:760px;margin:0 auto;padding:40px clamp(18px,5vw,40px) 80px}
h1{margin:0 0 6px;font:400 clamp(38px,7vw,56px)/1.05 Anton,Impact,sans-serif;letter-spacing:.02em;text-transform:uppercase}
h1 span{color:var(--red)}
.upd{color:var(--mut);margin:0 0 32px}
h2{margin:36px 0 8px;font:400 24px/1.2 Anton,Impact,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#fff}
ul{padding-left:22px}li{margin:4px 0}
.box{padding:18px 20px;border:1px solid var(--line);border-left:4px solid var(--red);border-radius:12px;background:#121215}
footer{padding:24px clamp(18px,5vw,80px);border-top:1px solid var(--line);color:var(--mut);font-size:14px}
</style>
</head>
<body>
<header><a href="/"><img src="/assets/img/logo.png" alt="" width="34" height="34">${esc(name.toUpperCase())}</a></header>
<main>
<h1>Privacy <span>policy</span></h1>
<p class="upd">Last updated ${PRIVACY_UPDATED}</p>

<p>This policy explains what ${esc(who)}${g.city ? `, ${esc(g.city)}` : ''} does with the details you share when you message us on WhatsApp or contact us through this website.</p>

<h2>What we collect</h2>
<ul>
<li>Your WhatsApp name and phone number.</li>
<li>The messages you send us, including voice notes, and our replies.</li>
<li>Details you choose to tell us, such as your fitness goal, preferred batch or a trial date.</li>
</ul>

<h2>Why we use it</h2>
<ul>
<li>To answer your questions about plans, fees, timings and batches.</li>
<li>To send you our price list and brochure.</li>
<li>To book a trial or visit and to follow up on your enquiry.</li>
</ul>
<p>We do not sell your details and do not use them for anything else.</p>

<h2>Automatic replies</h2>
<p>Our WhatsApp number replies with the help of an AI assistant (Google Gemini), which reads your message to write the answer. Our team can see every chat and can reply in person. Ask for a person at any time and the assistant stops.</p>

<h2>Who else handles it</h2>
<ul>
<li><b>WhatsApp (Meta)</b> carries the messages.</li>
<li><b>Google</b> runs the AI assistant that drafts replies.</li>
<li>Our own staff, to follow up with you.</li>
</ul>
<p>Your details are kept on our own server and in the gym's lead list, and are shared with no one else.</p>

<h2>Stop messages</h2>
<p>Reply <b>STOP</b> (or "not interested") on WhatsApp and we will not message you again.</p>

<h2 id="delete">Delete your data</h2>
<div class="box">
<p style="margin:0">To see or delete what we hold about you, message us on WhatsApp with the words <b>delete my data</b>, or contact us below. We delete your details and chat history within 30 days and confirm when it is done.</p>
</div>

<h2>Contact us</h2>
<p>${esc(who)}${reach ? `: ${reach}` : ''}.</p>
</main>
<footer>© ${new Date().getFullYear()} ${esc(name)} · <a href="/">Back to the website</a></footer>
</body>
</html>`;
}
