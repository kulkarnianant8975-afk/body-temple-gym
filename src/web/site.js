// The gym's public website ("Temple of Iron"): one page, built from the same
// gym details the WhatsApp bot answers from. Every button opens WhatsApp with a
// ready message, so a visitor becomes a lead in the lead desk.
//
// Visitors only ever see real details: sections with nothing filled in are
// left out. Staff can preview the page with the sample values at /admin/website.
import { config } from '../config.js';
import { withoutPlaceholders, stripTodo } from '../gym.js';
import { loadSettings } from '../settings.js';
import { normalizePhone, formatPhone } from '../phone.js';
import { IMPORT_MAP, FONT_FACE } from './assets.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Every string with "TODO: x" becomes "x" (staff preview only). */
function sampleOf(value) {
  if (typeof value === 'string') return stripTodo(value).replace(/^e\.g\.\s*/i, '');
  if (Array.isArray(value)) return value.map(sampleOf);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, sampleOf(v)]));
  return value;
}

/** The number the website's WhatsApp buttons open: the gym's own choice, else the connected bot number. */
export function siteWhatsApp(gym) {
  const own = normalizePhone(withoutPlaceholders(gym).whatsapp);
  if (own) return own;
  return normalizePhone(loadSettings().lastConnect?.info?.displayPhone ?? '');
}

const isUrl = (s) => /^https:\/\/\S+$/.test(s ?? '');
const phoneOk = (s) => normalizePhone(s).length >= 12;

const ICON = {
  wa: '<path d="M3 21l1.65-4.8A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.2-1.8-1-1 .8a4 4 0 0 1-2.3-2.3l.8-1-1-1.8z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  pin: '<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  insta: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/><path d="M3.5 12h4l2-3 3 6 2-3h6"/>',
  flame: '<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 2-5 5-5 8a7 7 0 0 0 7 7z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  car: '<path d="M5 17h14M6 17v2M18 17v2M4 13l2-6h12l2 6v4H4z"/><circle cx="8" cy="14.5" r=".8"/><circle cx="16" cy="14.5" r=".8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
};
const icon = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name] ?? ICON.check}</svg>`;
const facilityIcon = (t) => {
  const s = t.toLowerCase();
  if (/cardio|treadmill|cycle|cross/.test(s)) return 'heart';
  if (/steam|sauna/.test(s)) return 'flame';
  if (/locker|changing/.test(s)) return 'lock';
  if (/park/.test(s)) return 'car';
  if (/trainer|coach/.test(s)) return 'user';
  if (/functional|crossfit|hiit/.test(s)) return 'zap';
  if (/weight|strength|machine|dumbbell|barbell/.test(s)) return 'dumbbell';
  return 'check';
};

export function renderSite(rawGym, { sample = false } = {}) {
  const g = sample ? sampleOf(rawGym) : withoutPlaceholders(rawGym);
  const name = g.name || 'Body Temple Gym';
  const wa = siteWhatsApp(rawGym);
  const waLink = (msg) => (wa ? `https://wa.me/${wa}?text=${encodeURIComponent(msg)}` : '#visit');
  const waAttrs = (msg) => `href="${esc(waLink(msg))}"${wa ? ' target="_blank" rel="noopener" data-wa' : ''}`;
  const hello = `Hi ${name}, I want to know about membership.`;
  const plans = (g.plans ?? []).filter((p) => p.name && p.price);
  const timings = (g.timings ?? []).filter((t) => t.days && t.hours);
  const batches = (g.batches ?? []).filter(Boolean);
  const facilities = (g.facilities ?? []).filter(Boolean);
  const faqs = (g.faqs ?? []).filter((f) => f.q && f.a);
  const offers = (g.offers ?? []).filter(Boolean);
  const KG = [5, 10, 15, 20, 25, 30, 35, 40];
  const year = new Date().getFullYear();
  const pixel = config.site?.pixelId;

  const ld = {
    '@context': 'https://schema.org', '@type': 'ExerciseGym', name,
    ...(g.address ? { address: g.address } : {}),
    ...(phoneOk(g.frontDeskPhone) ? { telephone: `+${normalizePhone(g.frontDeskPhone)}` } : {}),
    ...(timings.length ? { openingHours: timings.map((t) => `${t.days} ${t.hours}`) } : {}),
    ...(isUrl(g.mapsLink) ? { hasMap: g.mapsLink } : {}),
  };

  const heroFacts = [
    timings[0] && `${icon('clock')}${esc(timings[0].days)} · ${esc(timings[0].hours)}`,
    g.freeTrial && `${icon('check')}Free trial`,
    g.city && `${icon('pin')}${esc(g.city)}`,
  ].filter(Boolean);

  const section = {
    plans: plans.length ? `
    <section id="plans" class="sec plans">
      <div class="head reveal"><span class="eyebrow"><i></i>Membership</span><h2>Pick your <span class="red">weight.</span></h2>
        <p>Every plan below, straight from the front desk.${g.admissionFee ? ` Admission: ${esc(g.admissionFee)}.` : ''}</p></div>
      <div class="rack">${plans.map((p, i) => `
        <article class="pcard" style="--d:${i * 90}ms">
          <div class="plate" aria-hidden="true"><div class="disc"><span class="kg">${KG[i] ?? 45}<small>KG</small></span></div></div>
          <h3>${esc(p.name)}</h3>
          <div class="price">${esc(p.price)}</div>
          ${p.includes ? `<p>${esc(p.includes)}</p>` : '<p></p>'}
          <a class="btn ghost" ${waAttrs(`Hi ${name}, I'm interested in the ${p.name} plan.`)}>Ask about this plan ${icon('arrow')}</a>
        </article>`).join('')}
      </div>
    </section>` : `
    <section id="plans" class="sec plans">
      <div class="head reveal"><span class="eyebrow"><i></i>Membership</span><h2>Pick your <span class="red">weight.</span></h2>
        <p>Ask for the current plans and fees on WhatsApp. You get an answer in seconds.</p>
        <a class="btn red" ${waAttrs(`Hi ${name}, please share the membership plans and fees.`)}>${icon('wa')}Get the price list</a></div>
    </section>`,

    offers: offers.length ? `<div class="ticker" aria-label="Current offers"><div class="track">${[...offers, ...offers, ...offers].map((o) => `<span>${esc(o)}</span>`).join('')}</div></div>` : '',

    timings: timings.length || batches.length ? `
    <section id="timings" class="sec timings">
      <div class="head reveal"><span class="eyebrow"><i></i>Timings</span><h2>Show up. <span class="outline">Every day.</span></h2></div>
      <div class="tgrid">
        ${timings.length ? `<div class="stone reveal"><h3>${icon('clock')}Open</h3><dl>${timings.map((t) => `<div><dt>${esc(t.days)}</dt><dd>${esc(t.hours)}</dd></div>`).join('')}</dl></div>` : ''}
        ${batches.length ? `<div class="stone reveal"><h3>${icon('user')}Batches</h3><ul>${batches.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></div>` : ''}
      </div>
    </section>` : '',

    facilities: facilities.length ? `
    <section id="facilities" class="sec facilities">
      <div class="head reveal"><span class="eyebrow"><i></i>Inside the temple</span><h2>Everything you <span class="red">need.</span></h2>
        ${g.trainers ? `<p>${esc(g.trainers)}</p>` : ''}</div>
      <div class="fgrid">${facilities.map((f, i) => `<div class="ftile reveal" style="--d:${(i % 4) * 70}ms"><span class="n">${String(i + 1).padStart(2, '0')}</span>${icon(facilityIcon(f))}<b>${esc(f)}</b></div>`).join('')}</div>
    </section>` : '',

    band: `
    <section class="band">
      <div class="band-in reveal">
        <h2>${g.freeTrial ? 'Your first session<br>is <span class="outline-dark">on us.</span>' : 'Your first rep starts<br>with <span class="outline-dark">a message.</span>'}</h2>
        <p>${g.freeTrial ? esc(g.freeTrial) : 'Say hi on WhatsApp. Ask about plans, batches or trainers, and book a visit.'}</p>
        <a class="btn dark" ${waAttrs(g.freeTrial ? `Hi ${name}, I want to book my free trial.` : hello)}>${icon('wa')}${g.freeTrial ? 'Book my free trial' : 'Chat on WhatsApp'}</a>
      </div>
    </section>`,

    faq: faqs.length ? `
    <section id="faq" class="sec faq">
      <div class="head reveal"><span class="eyebrow"><i></i>Questions</span><h2>Asked at the <span class="red">front desk.</span></h2></div>
      <div class="qa">${faqs.map((f) => `<details class="reveal"><summary>${esc(f.q)}<span>+</span></summary><p>${esc(f.a)}</p></details>`).join('')}</div>
    </section>` : '',

    visit: `
    <section id="visit" class="sec visit">
      <div class="vgrid">
        <div class="reveal">
          <span class="eyebrow"><i></i>Visit</span>
          <h2 class="city">${esc((g.city || name).toUpperCase())}</h2>
          ${g.address ? `<p class="addr">${icon('pin')}${esc(g.address)}</p>` : ''}
          <div class="vbtns">
            ${isUrl(g.mapsLink) ? `<a class="btn red" href="${esc(g.mapsLink)}" target="_blank" rel="noopener">${icon('pin')}Directions</a>` : ''}
            ${phoneOk(g.frontDeskPhone) ? `<a class="btn ghost" href="tel:+${normalizePhone(g.frontDeskPhone)}">${icon('phone')}${esc(formatPhone(g.frontDeskPhone))}</a>` : ''}
            ${wa ? `<a class="btn ghost" ${waAttrs(hello)}>${icon('wa')}WhatsApp</a>` : ''}
          </div>
        </div>
        ${(() => {
          const rows = [
            timings.length ? `<div><small>Today and every day</small>${timings.map((t) => `<b>${esc(t.days)}</b><span>${esc(t.hours)}</span>`).join('')}</div>` : '',
            g.paymentModes ? `<div><small>Pay by</small><span>${esc(g.paymentModes)}</span></div>` : '',
            g.instagram ? `<div><small>Follow</small><a href="https://instagram.com/${esc(g.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">${icon('insta')}${esc(g.instagram.startsWith('@') ? g.instagram : `@${g.instagram}`)}</a></div>` : '',
          ].join('');
          return rows ? `<div class="vcard reveal">${rows}</div>` : ''; // no empty box when nothing is filled in
        })()}
      </div>
    </section>`,
  };

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(name)}${g.city ? ` · ${esc(g.city)}` : ''}</title>
<meta name="description" content="${esc(`${name}${g.city ? ` in ${g.city}` : ''}. ${g.tagline || 'Plans, timings and free trial: chat with us on WhatsApp.'}`)}">
<meta name="theme-color" content="#09090b">${sample ? '\n<meta name="robots" content="noindex">' : ''}
<meta property="og:title" content="${esc(name)}"><meta property="og:type" content="website">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#e11d2e"/><text x="16" y="22" font-family="Arial Black,Arial" font-weight="900" font-size="15" fill="#fff" text-anchor="middle">BT</text></svg>')}">
<link rel="preload" href="/assets/fonts/anton.woff2" as="font" type="font/woff2" crossorigin>
${IMPORT_MAP}
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>${FONT_FACE}${CSS}</style>
${pixel && !sample ? `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(String(pixel))});fbq('track','PageView');</script>` : ''}
</head><body>
${sample ? '<div class="preview">Preview with sample content · visitors only see real details · <a href="/admin/gym">Edit gym details →</a></div>' : ''}
<header class="nav${sample ? ' has-preview' : ''}">
  <a class="brand" href="#top"><span class="mark">BT</span><span>${esc(name.replace(/\s+gym$/i, '').toUpperCase())}</span></a>
  <nav><a href="#plans">Plans</a>${timings.length || batches.length ? '<a href="#timings">Timings</a>' : ''}${facilities.length ? '<a href="#facilities">Facilities</a>' : ''}<a href="#visit">Visit</a></nav>
  <a class="btn red sm" ${waAttrs(hello)}>${icon('wa')}<span>Chat on WhatsApp</span></a>
</header>

<main id="top">
  <section class="hero">
    <canvas id="stage" aria-hidden="true"></canvas>
    <div class="hero-in">
      <span class="eyebrow"><i></i>${g.city ? `${esc(g.city)} · ` : ''}Strength · Discipline · Ritual</span>
      <h1>Your body<br>is a <span class="outline">temple.</span><br><span class="red">Train like it.</span></h1>
      ${g.localTagline ? `<p class="local" lang="mr">${esc(g.localTagline)}</p>` : ''}
      <p class="sub">${esc(g.tagline ? `${g.tagline} ` : '')}Ask about plans, timings and batches on WhatsApp. We reply in seconds.</p>
      <div class="ctas">
        <a class="btn red lg" ${waAttrs(g.freeTrial ? `Hi ${name}, I want to book my free trial.` : hello)}>${icon('wa')}${g.freeTrial ? 'Book a free trial' : 'Chat on WhatsApp'}</a>
        <a class="btn ghost lg" href="#plans">See plans ${icon('down')}</a>
      </div>
      ${heroFacts.length ? `<div class="facts">${heroFacts.map((f) => `<span>${f}</span>`).join('')}</div>` : ''}
    </div>
    <div class="scroll" aria-hidden="true"><span></span>Scroll</div>
  </section>
  ${section.offers}
  ${section.plans}
  ${section.timings}
  ${section.facilities}
  ${section.band}
  ${section.faq}
  ${section.visit}
</main>

<footer class="foot">
  <div><span class="mark sm">BT</span><b>${esc(name)}</b></div>
  <span>© ${year} ${esc(name)}</span>
  <a href="/admin/login">Staff login</a>
</footer>
<a class="sticky" ${waAttrs(hello)}>${icon('wa')}${g.freeTrial ? 'Book a free trial' : 'Chat on WhatsApp'}</a>

<script type="module">
import { mountDumbbell } from '/assets/3d/dumbbell.js';
const canvas = document.getElementById('stage');
mountDumbbell(canvas, {
  scrollFly: true,
  loose: [[5.0, -2.7, -6.5, 1.0, -0.5], [6.4, 3.1, -7.5, 0.8, 0.4]],
  place(w, h) {
    if (w > 900) return { x: 2.35, y: 0.45, scale: (h < 760 ? 0.78 : 0.86) * Math.min(1, w / 1440), camZ: 10 };
    // Phones: the hero is taller than the screen; keep the dumbbell in the
    // band above the headline (about 165 px from the top, ~320 px wide).
    const camZ = 13, unit = (2 * Math.tan((17 * Math.PI) / 180) * camZ) / h;
    return { x: 0, y: 0.4 + (h / 2 - 175) * unit, scale: Math.min(0.9, (Math.min(w, 420) * 0.82 * unit) / 4.7), camZ };
  },
});
</script>
<script>
// Price plates drop onto the rack, sections fade up, as they come into view.
(function(){
  var els=document.querySelectorAll('.reveal,.pcard');
  if(!('IntersectionObserver' in window)){els.forEach(function(e){e.classList.add('in')});return;}
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}})},{threshold:.18});
  els.forEach(function(e){io.observe(e)});
  var nav=document.querySelector('.nav');addEventListener('scroll',function(){nav.classList.toggle('solid',scrollY>40)},{passive:true});
  ${pixel && !sample ? "document.querySelectorAll('[data-wa]').forEach(function(a){a.addEventListener('click',function(){window.fbq&&fbq('track','Contact')})});" : ''}
})();
</script>
</body></html>`;
}

const CSS = `
:root{--bg:#09090b;--bg2:#111013;--line:rgba(255,255,255,.09);--txt:#f4f4f6;--mut:#a3a3ad;--red:#e11d2e;--red2:#ff3b4e;--steel:#d6dae1;
  --display:Anton,"Avenir Next Condensed","Arial Narrow",Impact,sans-serif}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--txt);font:16px/1.6 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden}
a{color:inherit;text-decoration:none}
.i{width:18px;height:18px;flex:none}
.red{color:var(--red2)}
.outline{color:transparent;-webkit-text-stroke:1.6px var(--txt)}
.outline-dark{color:transparent;-webkit-text-stroke:2px #fff}
.eyebrow{display:inline-flex;align-items:center;gap:10px;font-size:12.5px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#ff8a96}
.eyebrow i{width:26px;height:2px;background:var(--red)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:48px;padding:0 22px;border-radius:12px;font-weight:700;font-size:15px;letter-spacing:.01em;white-space:nowrap;transition:transform .08s,filter .2s,box-shadow .2s,background .2s,border-color .2s}
.btn:active{transform:translateY(1px)}
.btn.red{background:linear-gradient(180deg,var(--red2),var(--red) 55%,#b3121f);color:#fff;box-shadow:0 12px 30px rgba(225,29,46,.4),inset 0 1px 0 rgba(255,255,255,.3)}
.btn.red:hover{filter:brightness(1.08);box-shadow:0 16px 40px rgba(225,29,46,.55),inset 0 1px 0 rgba(255,255,255,.3)}
.btn.ghost{border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.04);color:#fff}
.btn.ghost:hover{border-color:rgba(255,255,255,.4);background:rgba(255,255,255,.08)}
.btn.dark{background:#0b0b0d;color:#fff;box-shadow:0 14px 34px rgba(0,0,0,.35)}
.btn.dark:hover{background:#000}
.btn.lg{height:56px;padding:0 26px;font-size:16px;border-radius:14px}
.btn.sm{height:40px;padding:0 16px;font-size:14px}
.mark{width:38px;height:38px;border-radius:11px;background:linear-gradient(145deg,var(--red2),#a50f1d);display:grid;place-items:center;font:400 15px/1 var(--display);letter-spacing:.05em;box-shadow:0 8px 24px rgba(225,29,46,.4),inset 0 1px 0 rgba(255,255,255,.35);flex:none}
.mark.sm{width:30px;height:30px;font-size:12px;border-radius:9px}

.preview{position:fixed;top:0;left:0;right:0;z-index:60;height:33px;line-height:19px;background:#f0b429;color:#1a1200;text-align:center;font-size:13px;font-weight:700;padding:7px 12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.preview a{text-decoration:underline}
.nav{position:fixed;top:0;left:0;right:0;z-index:50;display:flex;align-items:center;gap:28px;padding:18px clamp(18px,4vw,56px);transition:background .25s,backdrop-filter .25s,padding .25s,border-color .25s;border-bottom:1px solid transparent}
.nav.has-preview{top:33px}
.nav.solid{background:rgba(9,9,11,.78);backdrop-filter:blur(14px) saturate(140%);-webkit-backdrop-filter:blur(14px) saturate(140%);padding-top:12px;padding-bottom:12px;border-color:var(--line)}
.brand{display:flex;align-items:center;gap:12px;font:400 19px/1 var(--display);letter-spacing:.12em}
.nav nav{display:flex;gap:26px;margin-left:auto;font-size:14.5px;font-weight:600;color:#cfcfd8}
.nav nav a:hover{color:#fff}

.hero{position:relative;min-height:100svh;display:flex;align-items:center;padding:120px clamp(18px,5vw,80px) 90px;overflow:hidden;
  background:radial-gradient(70% 70% at 72% 45%,rgba(225,29,46,.22),transparent 65%),radial-gradient(120% 90% at 30% 40%,#1b0a0e 0%,#0d0809 45%,#09090b 75%)}
.hero::after{content:"";position:absolute;left:0;right:0;bottom:0;height:34%;pointer-events:none;
  background:linear-gradient(transparent,rgba(225,29,46,.06)),repeating-linear-gradient(90deg,rgba(255,255,255,.04) 0 1px,transparent 1px 80px);
  -webkit-mask-image:linear-gradient(transparent,#000 75%);mask-image:linear-gradient(transparent,#000 75%);transform:perspective(500px) rotateX(55deg);transform-origin:bottom}
#stage{position:absolute;inset:0;width:100%;height:100%;display:block}
.no3d .hero{background:radial-gradient(45% 50% at 74% 45%,rgba(225,29,46,.4),transparent 70%),radial-gradient(120% 90% at 30% 40%,#1b0a0e 0%,#0d0809 45%,#09090b 75%)}
.no3d #stage{display:none}
.hero-in{position:relative;z-index:2;max-width:640px}
.hero h1{margin:18px 0 16px;font:400 clamp(54px,8.6vw,128px)/.9 var(--display);letter-spacing:.005em;text-transform:uppercase}
.hero h1 .red{text-shadow:0 0 50px rgba(255,59,78,.4)}
.local{margin:0 0 10px;font-size:22px;font-weight:700;color:#ffd0d5;letter-spacing:.02em}
.sub{margin:0;color:#c4c4cd;font-size:18px;max-width:500px}
.ctas{display:flex;gap:12px;flex-wrap:wrap;margin-top:30px}
.facts{display:flex;gap:10px;flex-wrap:wrap;margin-top:34px}
.facts span{display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:99px;background:rgba(255,255,255,.05);border:1px solid var(--line);font-size:13.5px;color:#dcdce3;backdrop-filter:blur(6px)}
.facts .i{width:15px;height:15px;color:var(--red2)}
.scroll{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);z-index:2;display:flex;flex-direction:column;align-items:center;gap:8px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#8b8b95}
.scroll span{width:1px;height:38px;background:linear-gradient(var(--red2),transparent);animation:drip 1.8s ease-in-out infinite}
@keyframes drip{0%{transform:scaleY(0);transform-origin:top}50%{transform:scaleY(1);transform-origin:top}51%{transform-origin:bottom}100%{transform:scaleY(0);transform-origin:bottom}}

.ticker{overflow:hidden;background:var(--red);color:#fff;border-block:1px solid #ff5a6a}
.ticker .track{display:flex;gap:56px;width:max-content;padding:14px 0;animation:tick 28s linear infinite;font:400 20px/1 var(--display);letter-spacing:.06em;text-transform:uppercase}
.ticker span::after{content:"✦";margin-left:56px;opacity:.6}
@keyframes tick{to{transform:translateX(-33.33%)}}

.sec{padding:clamp(80px,11vw,140px) clamp(18px,5vw,80px)}
.head{max-width:760px;margin-bottom:54px}
.head h2,.band h2,.city{margin:14px 0 12px;font:400 clamp(44px,6.4vw,92px)/.92 var(--display);text-transform:uppercase;letter-spacing:.005em}
.head p{margin:0;color:var(--mut);font-size:17px;max-width:560px}
.head .btn{margin-top:26px}

.plans{background:linear-gradient(#09090b,#0d0b0c)}
.rack{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:18px;perspective:1200px}
.pcard{position:relative;padding:0 22px 24px;border-radius:20px;background:linear-gradient(170deg,#18161a,#0f0e11);border:1px solid var(--line);display:flex;flex-direction:column;
  opacity:0;transform:translateY(-140px) rotateX(55deg);transition:opacity .5s ease var(--d),transform .9s cubic-bezier(.2,1.5,.4,1) var(--d),border-color .2s,box-shadow .2s}
.pcard.in{opacity:1;transform:none}
.pcard:hover{border-color:rgba(255,59,78,.45);box-shadow:0 24px 60px rgba(0,0,0,.5),0 0 0 1px rgba(255,59,78,.2)}
.plate{display:grid;place-items:center;margin:-34px auto 14px;width:150px;height:150px;perspective:600px}
.disc{width:150px;height:150px;border-radius:50%;display:grid;place-items:center;transition:transform .7s cubic-bezier(.2,.9,.3,1.2);
  background:radial-gradient(circle at 50% 50%,#c9cdd4 0 11%,#1b1b1f 12% 14%,#141416 15% 36%,var(--red) 37% 39%,#141416 40% 86%,#29292e 87% 90%,#0e0e10 91%);
  box-shadow:0 18px 34px rgba(0,0,0,.6),inset 0 2px 3px rgba(255,255,255,.12),inset 0 -6px 12px rgba(0,0,0,.6)}
.pcard:hover .disc{transform:rotateY(180deg) rotateZ(20deg)}
.kg{font:400 30px/1 var(--display);color:#fff;text-shadow:0 2px 0 #000;display:flex;align-items:baseline;gap:2px;transform:translateY(46px)}
.kg small{font-size:13px;color:var(--red2)}
.pcard h3{margin:4px 0 2px;font-size:15px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#cfcfd8;text-align:center}
.price{font:400 42px/1.1 var(--display);text-align:center;margin:4px 0 8px;letter-spacing:.01em}
.pcard p{margin:0 0 20px;color:var(--mut);font-size:14px;text-align:center;flex:1}
.pcard .btn{height:44px;font-size:14px}

.timings{background:#0d0b0c}
.tgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px;max-width:1100px}
.stone{padding:30px;border-radius:20px;border:1px solid var(--line);
  background:linear-gradient(160deg,rgba(255,255,255,.05),rgba(255,255,255,.015)),url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.09'/%3E%3C/svg%3E")}
.stone h3{display:flex;align-items:center;gap:10px;margin:0 0 18px;font:400 22px/1 var(--display);letter-spacing:.1em;text-transform:uppercase;color:var(--red2)}
.stone dl{margin:0}.stone dl div{display:flex;justify-content:space-between;gap:16px;padding:14px 0;border-top:1px solid var(--line)}
.stone dt{color:var(--mut)}.stone dd{margin:0;font-weight:700;text-align:right}
.stone ul{margin:0;padding:0;list-style:none}.stone li{padding:14px 0;border-top:1px solid var(--line);font-weight:600}

.fgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}
.ftile{position:relative;padding:26px 22px 22px;border-radius:18px;border:1px solid var(--line);background:#111013;min-height:150px;display:flex;flex-direction:column;justify-content:flex-end;gap:12px;overflow:hidden;transition:border-color .2s,transform .2s}
.ftile:hover{border-color:rgba(255,59,78,.4);transform:translateY(-3px)}
.ftile .n{position:absolute;top:14px;right:18px;font:400 44px/1 var(--display);color:rgba(255,255,255,.06)}
.ftile .i{width:26px;height:26px;color:var(--red2)}
.ftile b{font-size:16px;line-height:1.35}

.band{padding:clamp(70px,9vw,120px) clamp(18px,5vw,80px);background:linear-gradient(120deg,#ff3b4e,#e11d2e 45%,#9e0f1c);position:relative;overflow:hidden}
.band::before{content:"BODY TEMPLE BODY TEMPLE";position:absolute;right:-4vw;bottom:-3vw;font:400 18vw/1 var(--display);color:rgba(0,0,0,.08);white-space:nowrap;pointer-events:none}
.band-in{position:relative;max-width:900px}
.band h2{color:#fff;margin-top:0}
.band p{color:#ffe1e4;font-size:18px;max-width:560px;margin:0 0 28px}

.faq{background:#0d0b0c}
.qa{max-width:860px}
.qa details{border-top:1px solid var(--line)}
.qa details:last-child{border-bottom:1px solid var(--line)}
.qa summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;gap:20px;padding:22px 2px;font-size:18px;font-weight:700}
.qa summary::-webkit-details-marker{display:none}
.qa summary span{color:var(--red2);font-size:26px;line-height:1;transition:transform .2s}
.qa details[open] summary span{transform:rotate(45deg)}
.qa p{margin:0 0 22px;color:var(--mut);max-width:700px}

.visit{background:radial-gradient(60% 80% at 85% 30%,rgba(225,29,46,.16),transparent 70%),#09090b}
.vgrid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:40px;align-items:center}
.city{font-size:clamp(56px,10vw,150px)!important;line-height:.85!important;margin:16px 0 18px!important;background:linear-gradient(180deg,#fff,#8a8a93);-webkit-background-clip:text;background-clip:text;color:transparent;word-break:break-word}
.addr{display:flex;gap:10px;color:#cfcfd8;font-size:17px;max-width:520px;margin:0 0 24px}
.addr .i{color:var(--red2);margin-top:4px}
.vbtns{display:flex;gap:10px;flex-wrap:wrap}
.vcard{display:flex;flex-direction:column;gap:22px;padding:30px;border-radius:22px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(255,255,255,.06),rgba(255,255,255,.02));backdrop-filter:blur(10px)}
.vcard:empty{display:none}
.vcard small{display:block;font-size:11.5px;letter-spacing:.18em;text-transform:uppercase;color:#8b8b95;margin-bottom:6px}
.vcard b{display:block;font-weight:700}.vcard span{display:block;color:#dcdce3;margin-bottom:6px}
.vcard a{display:inline-flex;align-items:center;gap:8px;font-weight:700}

.foot{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:28px clamp(18px,5vw,80px) 34px;border-top:1px solid var(--line);color:#8b8b95;font-size:13.5px}
.foot div{display:flex;align-items:center;gap:10px;color:#dcdce3}
.foot a:hover{color:#fff}
.sticky{display:none}

.reveal{opacity:0;transform:translateY(26px);transition:opacity .7s ease var(--d,0ms),transform .8s cubic-bezier(.2,.8,.2,1) var(--d,0ms)}
.reveal.in{opacity:1;transform:none}

@media (max-width:900px){
  .nav{gap:12px}.nav nav{display:none}.nav .btn span{display:none}.nav .btn{width:40px;padding:0;margin-left:auto}
  .hero{align-items:flex-end;padding:330px 18px 100px}
  .hero .eyebrow{font-size:11px;letter-spacing:.16em}
  .hero h1{font-size:clamp(48px,14vw,76px)}
  .sub{font-size:16px}
  .ctas .btn{flex:1 1 auto}
  .scroll{display:none}
  .vgrid{grid-template-columns:1fr}
  .sticky{position:fixed;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));z-index:55;display:flex;align-items:center;justify-content:center;gap:10px;height:54px;border-radius:14px;font-weight:800;color:#fff;
    background:linear-gradient(180deg,var(--red2),var(--red) 55%,#b3121f);box-shadow:0 14px 34px rgba(225,29,46,.5)}
  .foot{padding-bottom:96px}
}
@media (prefers-reduced-motion:reduce){
  html{scroll-behavior:auto}
  .reveal,.pcard{opacity:1;transform:none;transition:none}
  .ticker .track,.scroll span{animation:none}
}
`;
