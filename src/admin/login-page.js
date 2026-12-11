// The lead desk's sign-in page: a lit 3D dumbbell (three.js, served from
// /admin/assets/3d/) behind a glass login card. Works without WebGL and
// without motion (prefers-reduced-motion): the form never depends on the scene.
import { esc } from './ui.js';

const CSS = `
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
.mark{width:42px;height:42px;border-radius:12px;background:linear-gradient(145deg,var(--red-2),#a50f1d);display:grid;place-items:center;
  font:900 16px/1 "Avenir Next Condensed","Arial Narrow",Impact,sans-serif;letter-spacing:.04em;box-shadow:0 8px 30px rgba(225,29,46,.45),inset 0 1px 0 rgba(255,255,255,.35)}
.brand b{display:block;font:800 17px/1 "Avenir Next Condensed","Arial Narrow",Impact,sans-serif;letter-spacing:.16em}
.brand small{display:block;color:var(--muted);font-size:11.5px;letter-spacing:.14em;text-transform:uppercase;margin-top:4px}
.copy{align-self:end;padding-bottom:6vh;max-width:620px;z-index:1;pointer-events:none}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#ff8a96}
.eyebrow i{width:22px;height:2px;background:var(--red)}
.copy h1{margin:14px 0 14px;font:900 clamp(38px,5.2vw,74px)/.95 "Avenir Next Condensed","Arial Narrow",Impact,sans-serif;letter-spacing:-.005em;text-transform:uppercase}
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
  .card{padding:26px 22px 22px}
}
@media (prefers-reduced-motion:reduce){.card{transition:none}}
`;

// Built from three.js primitives; runs as a module so it never blocks the form.
const SCENE = `
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
(function () {
  const canvas = document.getElementById('stage');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch { document.documentElement.classList.add('no3d'); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a0708, 9, 22);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);

  // Materials: chrome sleeves, knurled handle, black rubber plates with red rings.
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe6e9ee, metalness: 1, roughness: 0.16 });
  const knurl = new THREE.MeshStandardMaterial({ color: 0xa9aeb7, metalness: 1, roughness: 0.5 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x151517, metalness: 0.15, roughness: 0.48 });
  const red = new THREE.MeshStandardMaterial({ color: 0xe11d2e, metalness: 0.35, roughness: 0.3, emissive: 0x4a0309, emissiveIntensity: 0.9 });

  // Plate face: "BODY TEMPLE" around the hub, drawn once on a canvas.
  function faceTexture(kg) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    g.translate(256, 256);
    g.fillStyle = '#16161a'; g.beginPath(); g.arc(0, 0, 256, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#e11d2e'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 150, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 232, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#e9e9ee'; g.font = '800 40px "Avenir Next Condensed","Arial Narrow",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = 'BODY TEMPLE  •  BODY TEMPLE  •  ';
    const step = (Math.PI * 2) / text.length;
    for (let i = 0; i < text.length; i++) { g.save(); g.rotate(i * step); g.translate(0, -192); g.fillText(text[i], 0, 0); g.restore(); }
    g.fillStyle = '#ff3b4e'; g.font = '900 46px "Avenir Next Condensed","Arial Narrow",Impact,sans-serif'; g.fillText(kg + ' KG', 0, 108);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const face20 = new THREE.MeshStandardMaterial({ map: faceTexture(20), metalness: 0.2, roughness: 0.5 });
  const face10 = new THREE.MeshStandardMaterial({ map: faceTexture(10), metalness: 0.2, roughness: 0.5 });

  // A plate lies along the Y axis; the dumbbell is turned on its side later.
  function plate(r, h, faceMat) {
    const p = new THREE.Group();
    p.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.96, h, 72), rubber));
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, h * 0.5, 18, 96), rubber); lip.rotation.x = Math.PI / 2; p.add(lip);
    for (const s of [1, -1]) {
      const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.93, 72), faceMat);
      face.rotation.x = -s * Math.PI / 2; face.position.y = s * (h / 2 + 0.002); p.add(face);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.3, h * 0.07, 12, 64), red);
      ring.rotation.x = Math.PI / 2; ring.position.y = s * (h / 2 + 0.01); p.add(ring);
    }
    p.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, h * 1.12, 40), chrome));
    return p;
  }

  const bell = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.9, 40), knurl);
  bell.add(handle);
  for (let i = -6; i <= 6; i++) { // grip rings
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.012, 8, 40), chrome);
    ring.rotation.x = Math.PI / 2; ring.position.y = i * 0.12; bell.add(ring);
  }
  for (const s of [1, -1]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.14, 48), chrome); collar.position.y = s * 1.02; bell.add(collar);
    const big = plate(1.12, 0.3, face20); big.position.y = s * 1.3; bell.add(big);
    const mid = plate(0.86, 0.24, face10); mid.position.y = s * 1.6; bell.add(mid);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 40), chrome); sleeve.position.y = s * 1.88; bell.add(sleeve);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 48), chrome); cap.position.y = s * 2.1; bell.add(cap);
  }
  bell.rotation.z = Math.PI / 2;
  const rig = new THREE.Group(); rig.add(bell); scene.add(rig);

  // Loose plates drifting in the background.
  const loose = [];
  for (const [x, y, z, r, s] of [[-4.6, 2.2, -6, 0.9, 0.7], [4.2, -2.4, -8, 1.1, -0.5], [5.8, 2.9, -11, 1.3, 0.4]]) {
    const p = plate(r, 0.26, face20); p.position.set(x, y, z); p.rotation.set(1.1, 0.4, 0.2);
    p.userData.spin = s; scene.add(p); loose.push(p);
  }

  // Red dust.
  const n = 260, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 22; pos[i * 3 + 1] = (Math.random() - 0.5) * 12; pos[i * 3 + 2] = -Math.random() * 14 + 2; }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xff4a5c, size: 0.045, transparent: true, opacity: 0.7, depthWrite: false }));
  scene.add(dust);

  // Soft shadow under the dumbbell.
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const sg = sc.getContext('2d'); const grd = sg.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,.75)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = grd; sg.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 2.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; scene.add(shadow);

  // Lights: warm key, red rim from behind, cool fill.
  scene.add(new THREE.AmbientLight(0xffffff, 0.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-4, 6, 6); scene.add(key);
  const rim = new THREE.PointLight(0xff2438, 60, 18, 1.6); rim.position.set(1.5, 1.2, -3); scene.add(rim);
  const rim2 = new THREE.PointLight(0xff2438, 30, 14, 1.6); rim2.position.set(-3.5, -1.5, -1.5); scene.add(rim2);
  const fill = new THREE.DirectionalLight(0x8fb2ff, 0.5); fill.position.set(5, -2, 4); scene.add(fill);

  let wide = true;
  function layout() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; wide = w > 900;
    camera.position.set(0, 0.4, wide ? 10 : 12.5);
    camera.updateProjectionMatrix();
    // Wide: upper left, clear of the headline. Narrow: above the card.
    const short = h < 760;
    rig.position.set(wide ? -2.4 : 0, wide ? (short ? 1.8 : 1.7) : 2.4, 0);
    rig.scale.setScalar(wide ? (short ? 0.66 : 0.74) : 0.78);
    shadow.position.set(rig.position.x, rig.position.y - 1.75 * rig.scale.x, 0);
    shadow.scale.setScalar(rig.scale.x);
  }
  new ResizeObserver(layout).observe(canvas); layout();

  const mouse = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });

  // The login card leans toward the pointer a little.
  const card = document.querySelector('.card');
  if (card && !reduce) addEventListener('pointermove', (e) => {
    if (innerWidth <= 900) return;
    const r = card.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth, dy = (e.clientY - (r.top + r.height / 2)) / innerHeight;
    card.style.transform = 'perspective(900px) rotateY(' + (dx * 8).toFixed(2) + 'deg) rotateX(' + (-dy * 8).toFixed(2) + 'deg)';
  }, { passive: true });

  const clock = new THREE.Clock();
  function frame() {
    const t = clock.getElapsedTime();
    tilt.x += (mouse.y * 0.5 - tilt.x) * 0.05; tilt.y += (mouse.x * 0.8 - tilt.y) * 0.05;
    bell.rotation.x = reduce ? 0.5 : t * 0.35;            // turns about its own bar
    rig.rotation.set(0.22 + tilt.x, -0.55 + tilt.y + (reduce ? 0 : Math.sin(t * 0.3) * 0.25), 0.08);
    const bob = reduce ? 0 : Math.sin(t * 1.1) * 0.12;
    rig.children[0].position.y = bob;
    shadow.material.opacity = 0.85 - bob * 1.2;
    for (const p of loose) { p.rotation.y += reduce ? 0 : 0.002 * p.userData.spin; p.rotation.x += reduce ? 0 : 0.0012; }
    dust.rotation.y = reduce ? 0 : t * 0.015;
    rim.intensity = 55 + (reduce ? 0 : Math.sin(t * 0.8) * 10);
    renderer.render(scene, camera);
    if (!reduce) requestAnimationFrame(frame);
  }
  frame();
  document.documentElement.classList.add('has3d');
})();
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
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#e11d2e"/><text x="16" y="22" font-family="Arial Black,Arial" font-weight="900" font-size="15" fill="#fff" text-anchor="middle">BT</text></svg>')}">
<link rel="modulepreload" href="/admin/assets/3d/three.module.js">
<script type="importmap">{"imports":{"three":"/admin/assets/3d/three.module.js","three/addons/environments/RoomEnvironment.js":"/admin/assets/3d/RoomEnvironment.js"}}</script>
<style>${CSS}</style></head>
<body>
<canvas id="stage" aria-hidden="true"></canvas><div class="floor" aria-hidden="true"></div><div class="grain" aria-hidden="true"></div>
<div class="brand"><span class="mark">BT</span><span><b>BODY TEMPLE</b><small>Lead desk</small></span></div>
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
    <label for="u">Username</label>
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
