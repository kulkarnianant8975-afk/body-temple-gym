// The lead desk's sign-in page: a lit 3D dumbbell (three.js, served from
// /admin/assets/3d/) behind a glass login card. Works without WebGL and
// without motion (prefers-reduced-motion): the form never depends on the scene.
import { esc } from './ui.js';
import { IMPORT_MAP, FONT_FACE } from '../web/assets.js';

const CSS = `${FONT_FACE}
:root{--ink:#09090b;--red:#e11d2e;--red-2:#ff3b4e;--steel:#d6dae1;--muted:#9a9aa6}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;background:radial-gradient(120% 90% at 22% 38%,#2a0a10 0%,#12080a 38%,#070708 72%);color:#f4f4f6;
  font:15px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden}
#stage{position:fixed;inset:0;width:100vw;height:100vh;display:block}
.grain{position:fixed;inset:0;pointer-events:none;opacity:.06;mix-blend-mode:overlay;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
.floor{position:fixed;left:0;right:0;bottom:0;height:38vh;pointer-events:none;
  background:linear-gradient(transparent,rgba(225,29,46,.07)),repeating-linear-gradient(90deg,rgba(255,255,255,.035) 0 1px,transparent 1px 72px);
  -webkit-mask-image:linear-gradient(transparent,#000 70%);mask-image:linear-gradient(transparent,#000 70%);transform:perspective(500px) rotateX(55deg);transform-origin:bottom}
.wrap{position:relative;min-height:100vh;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(360px,440px);gap:40px;align-items:center;padding:40px clamp(24px,5vw,80px)}
.brand{position:absolute;top:32px;left:clamp(24px,5vw,80px);display:flex;align-items:center;gap:12px;z-index:2}
.brand{color:inherit;text-decoration:none}
.back{position:absolute;top:40px;right:clamp(24px,5vw,80px);z-index:2;color:#b9b9c3;text-decoration:none;font-size:13.5px;font-weight:600;padding:8px 14px;border-radius:99px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04)}
.back:hover{color:#fff;border-color:rgba(255,255,255,.3)}
.logo{width:48px;height:48px;border-radius:50%;box-shadow:0 0 0 2px rgba(255,199,44,.35),0 8px 26px rgba(225,29,46,.45)}
.brand b em{font-style:normal;color:#ffc72c}
.mark{width:42px;height:42px;border-radius:12px;background:linear-gradient(145deg,var(--red-2),#a50f1d);display:grid;place-items:center;
  font:900 16px/1 "Avenir Next Condensed","Arial Narrow",Impact,sans-serif;letter-spacing:.04em;box-shadow:0 8px 30px rgba(225,29,46,.45),inset 0 1px 0 rgba(255,255,255,.35)}
.brand b{display:block;font:400 17px/1 Anton,"Avenir Next Condensed","Arial Narrow",Impact,sans-serif;letter-spacing:.16em}
.brand small{display:block;color:var(--muted);font-size:11.5px;letter-spacing:.14em;text-transform:uppercase;margin-top:4px}
.copy{align-self:end;padding-bottom:6vh;max-width:620px;z-index:1;pointer-events:none}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#ff8a96}
.eyebrow i{width:22px;height:2px;background:var(--red)}
.copy h1{margin:14px 0 14px;font:400 clamp(38px,5.2vw,74px)/.95 Anton,"Avenir Next Condensed","Arial Narrow",Impact,sans-serif;letter-spacing:.005em;text-transform:uppercase}
.copy h1 em{font-style:normal;color:transparent;-webkit-text-stroke:1.5px #f4f4f6}
.copy h1 span{color:var(--red-2);text-shadow:0 0 40px rgba(255,59,78,.45)}
.copy p{margin:0;color:#b9b9c3;font-size:16px;max-width:460px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:22px}
.chips span{display:inline-flex;align-items:center;gap:7px;padding:7px 12px;border-radius:99px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);font-size:12.5px;color:#d9d9e0;backdrop-filter:blur(6px)}
.chips span::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--red-2);box-shadow:0 0 10px var(--red-2)}
.card{position:relative;z-index:2;padding:34px 32px 30px;border-radius:22px;
  background:linear-gradient(160deg,rgba(255,255,255,.09),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.12);
  box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.12);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);
  transform-style:preserve-3d;transition:transform .25s ease-out}
.card::before{content:"";position:absolute;inset:-1px;border-radius:inherit;padding:1px;pointer-events:none;
  background:linear-gradient(140deg,rgba(255,59,78,.75),transparent 35%,transparent 70%,rgba(255,255,255,.25));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.card h2{margin:0;font-size:26px;letter-spacing:-.02em}
.card .sub{margin:6px 0 24px;color:var(--muted);font-size:14px}
label{display:block;font-size:12.5px;font-weight:650;color:#cfcfd8;margin:0 0 7px;letter-spacing:.02em}
.field{position:relative;margin-bottom:16px}
.field svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);width:17px;height:17px;color:#7d7d88;pointer-events:none}
input{width:100%;height:50px;border-radius:13px;border:1px solid rgba(255,255,255,.12);background:rgba(8,8,10,.55);color:#fff;padding:0 14px 0 42px;font:inherit;outline:none;transition:border-color .15s,box-shadow .15s,background .15s}
input::placeholder{color:#6d6d78}
input:focus{border-color:var(--red-2);background:rgba(8,8,10,.75);box-shadow:0 0 0 4px rgba(225,29,46,.22)}
button{margin-top:8px;width:100%;height:52px;border:0;border-radius:13px;cursor:pointer;color:#fff;font:700 15.5px/1 inherit;letter-spacing:.02em;
  background:linear-gradient(180deg,var(--red-2),var(--red) 55%,#b3121f);box-shadow:0 12px 30px rgba(225,29,46,.45),inset 0 1px 0 rgba(255,255,255,.3);
  display:flex;align-items:center;justify-content:center;gap:10px;transition:transform .08s,box-shadow .2s,filter .2s}
button:hover{filter:brightness(1.07);box-shadow:0 16px 40px rgba(225,29,46,.6),inset 0 1px 0 rgba(255,255,255,.3)}
button:active{transform:translateY(1px)}
button svg{width:18px;height:18px}
.err{display:flex;gap:9px;align-items:flex-start;background:rgba(225,29,46,.14);border:1px solid rgba(255,59,78,.35);color:#ffb3bb;font-size:13.5px;font-weight:600;padding:10px 12px;border-radius:12px;margin-bottom:18px}
.foot{margin-top:20px;display:flex;align-items:center;gap:8px;color:#7d7d88;font-size:12.5px}
.foot svg{width:15px;height:15px}
.no3d #stage{display:none}
.no3d body,.no3d{background:radial-gradient(60% 50% at 25% 45%,rgba(225,29,46,.35),transparent 70%),radial-gradient(120% 90% at 22% 38%,#2a0a10 0%,#12080a 38%,#070708 72%)}
@media (max-width:900px){
  .wrap{grid-template-columns:1fr;align-content:end;gap:18px;padding:96px 18px 22px;min-height:100svh}
  .copy{align-self:auto;padding:30vh 0 0;max-width:none}
  .copy h1{font-size:clamp(34px,10vw,48px)}
  .copy p,.chips{display:none}
  .brand{top:22px;left:18px}
  .back{top:28px;right:18px}
  .card{padding:26px 22px 22px}
}
@media (prefers-reduced-motion:reduce){.card{transition:none}}
`;

// The shared dumbbell (src/web/dumbbell.js), placed clear of the headline.
const SCENE = `
import { mountDumbbell } from '/assets/3d/dumbbell.js';
mountDumbbell(document.getElementById('stage'), {
  place(w, h) {
    if (w <= 900) return { x: 0, y: 2.4, scale: 0.78, camZ: 12.5 };
    const short = h < 760;
    return { x: -2.4, y: short ? 1.8 : 1.7, scale: short ? 0.66 : 0.74, camZ: 10 };
  },
});
// The login card leans toward the pointer a little.
const card = document.querySelector('.card');
if (card && !matchMedia('(prefers-reduced-motion: reduce)').matches) addEventListener('pointermove', (e) => {
  if (innerWidth <= 900) { card.style.transform = ''; return; }
  const r = card.getBoundingClientRect();
  const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth, dy = (e.clientY - (r.top + r.height / 2)) / innerHeight;
  card.style.transform = 'perspective(900px) rotateY(' + (dx * 8).toFixed(2) + 'deg) rotateX(' + (-dy * 8).toFixed(2) + 'deg)';
}, { passive: true });
`;

const I = {
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  alert: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none;margin-top:1px"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>',
};

export function loginPage({ error = '', next = '/admin' }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex"><meta name="theme-color" content="#09090b"><title>Log in · Body Temple</title>
<link rel="icon" href="/assets/img/logo.png" type="image/png">
${IMPORT_MAP}
<link rel="preload" href="/assets/fonts/anton.woff2" as="font" type="font/woff2" crossorigin>
<style>${CSS}</style></head>
<body>
<canvas id="stage" aria-hidden="true"></canvas><div class="floor" aria-hidden="true"></div><div class="grain" aria-hidden="true"></div>
<a class="brand" href="/"><img class="logo" src="/assets/img/logo.png" alt="" width="48" height="48"><span><b>BODY TEMPLE <em>GYM</em></b><small>Lead desk · Workout is Worship</small></span></a>
<a class="back" href="/">← Website</a>
<main class="wrap">
  <section class="copy">
    <span class="eyebrow"><i></i>WhatsApp lead desk</span>
    <h1>Every enquiry<br><em>becomes</em> a <span>member.</span></h1>
    <p>Replies in seconds, brochure sent, every lead saved. Log in to see who messaged and who needs a call.</p>
    <div class="chips"><span>Instant AI replies</span><span>Brochure auto-sent</span><span>Leads in Excel</span></div>
  </section>
  <form class="card" method="post" action="/admin/login">
    <h2>Welcome back</h2>
    <p class="sub">Log in to see WhatsApp leads and chats.</p>
    ${error ? `<div class="err" role="alert">${I.alert}<span>${esc(error)}</span></div>` : ''}
    <input type="hidden" name="next" value="${esc(next)}">
    <label for="u">Username or email</label>
    <div class="field">${I.user}<input id="u" name="user" autocomplete="username" placeholder="admin" required autofocus></div>
    <label for="p">Password</label>
    <div class="field">${I.lock}<input id="p" name="password" type="password" autocomplete="current-password" placeholder="••••••••" required></div>
    <button>Log in ${I.arrow}</button>
    <div class="foot">${I.shield}Private to the Body Temple team</div>
  </form>
</main>
<script type="module">${SCENE}</script>
</body></html>`;
}
