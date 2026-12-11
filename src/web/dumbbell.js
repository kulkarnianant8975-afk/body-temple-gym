// Browser module (served at /assets/3d/dumbbell.js): the Body Temple 3D dumbbell
// used by the website hero and the lead-desk login. three.js comes from the
// page's import map.
//
//   mountDumbbell(canvas, {
//     place(w, h) → { x, y, scale, camZ }   where the dumbbell sits for this size
//     scrollFly: true                        outer plates slide off as the page scrolls
//     loose: true | [[x,y,z,r,spin],…]       extra plates drifting in the background
//   })
// Returns false (and adds html.no3d) when WebGL is not available.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function mountDumbbell(canvas, { place, scrollFly = false, loose = true } = {}) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    document.documentElement.classList.add('no3d');
    return false;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a0708, 9, 22);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);

  // Chrome sleeves, knurled handle, black rubber plates with red rings.
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe6e9ee, metalness: 1, roughness: 0.16 });
  const knurl = new THREE.MeshStandardMaterial({ color: 0xa9aeb7, metalness: 1, roughness: 0.5 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x151517, metalness: 0.15, roughness: 0.48 });
  const red = new THREE.MeshStandardMaterial({ color: 0xe11d2e, metalness: 0.35, roughness: 0.3, emissive: 0x4a0309, emissiveIntensity: 0.9 });

  // Plate face: "BODY TEMPLE" around the hub, drawn once on a canvas.
  const redraws = [];
  function faceTexture(kg) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const draw = () => {
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 512, 512);
    g.translate(256, 256);
    g.fillStyle = '#16161a'; g.beginPath(); g.arc(0, 0, 256, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#e11d2e'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 150, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 232, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#e9e9ee'; g.font = '400 34px Anton,"Avenir Next Condensed","Arial Narrow",Impact,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = 'BODY TEMPLE GYM  •  WORKOUT IS WORSHIP  •  ';
    const step = (Math.PI * 2) / text.length;
    for (let i = 0; i < text.length; i++) { g.save(); g.rotate(i * step); g.translate(0, -192); g.fillText(text[i], 0, 0); g.restore(); }
    g.fillStyle = '#ffc72c'; g.font = '400 46px Anton,"Avenir Next Condensed","Arial Narrow",Impact,sans-serif'; g.fillText(`${kg} KG`, 0, 108);
    t.needsUpdate = true;
    };
    draw(); redraws.push(draw);
    return t;
  }
  // The plates use the Anton font: redraw them once it has loaded.
  document.fonts?.load('40px Anton').then(() => redraws.forEach((d) => d())).catch(() => {});
  const face20 = new THREE.MeshStandardMaterial({ map: faceTexture(20), metalness: 0.2, roughness: 0.5 });
  const face10 = new THREE.MeshStandardMaterial({ map: faceTexture(10), metalness: 0.2, roughness: 0.5 });

  // A plate lies along the Y axis; the dumbbell is turned on its side below.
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
  bell.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.9, 40), knurl));
  for (let i = -6; i <= 6; i++) { // grip rings
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.012, 8, 40), chrome);
    ring.rotation.x = Math.PI / 2; ring.position.y = i * 0.12; bell.add(ring);
  }
  const outer = []; // the parts that slide off when scrollFly is on
  for (const s of [1, -1]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.14, 48), chrome); collar.position.y = s * 1.02; bell.add(collar);
    const big = plate(1.12, 0.3, face20); big.position.y = s * 1.3; bell.add(big);
    const end = new THREE.Group(); end.userData.side = s;
    const mid = plate(0.86, 0.24, face10); mid.position.y = s * 1.6; end.add(mid);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 40), chrome); sleeve.position.y = s * 1.88; end.add(sleeve);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 48), chrome); cap.position.y = s * 2.1; end.add(cap);
    bell.add(end); outer.push(end);
  }
  bell.rotation.z = Math.PI / 2;
  const rig = new THREE.Group(); rig.add(bell); scene.add(rig);

  const drifting = [];
  // [x, y, z, radius, spin] per plate; `loose: [...]` places them yourself.
  const LOOSE = Array.isArray(loose) ? loose : loose ? [[-4.6, 2.2, -6, 0.9, 0.7], [4.2, -2.4, -8, 1.1, -0.5], [5.8, 2.9, -11, 1.3, 0.4]] : [];
  {
    for (const [x, y, z, r, s] of LOOSE) {
      const p = plate(r, 0.26, face20); p.position.set(x, y, z); p.rotation.set(1.1, 0.4, 0.2);
      p.userData.spin = s; scene.add(p); drifting.push(p);
    }
  }

  // Red dust.
  const n = 260; const pos = new Float32Array(n * 3);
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

  // Warm key, red rim from behind, cool fill.
  scene.add(new THREE.AmbientLight(0xffffff, 0.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-4, 6, 6); scene.add(key);
  const rim = new THREE.PointLight(0xff2438, 60, 18, 1.6); rim.position.set(1.5, 1.2, -3); scene.add(rim);
  const rim2 = new THREE.PointLight(0xff2438, 30, 14, 1.6); rim2.position.set(-3.5, -1.5, -1.5); scene.add(rim2);
  const fill = new THREE.DirectionalLight(0x8fb2ff, 0.5); fill.position.set(5, -2, 4); scene.add(fill);

  const defaultPlace = (w) => ({ x: 0, y: 0.4, scale: w > 900 ? 1 : 0.8, camZ: 10 });
  function layout() {
    const w = canvas.clientWidth; const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const p = (place ?? defaultPlace)(w, h);
    camera.position.set(0, 0.4, p.camZ ?? 10);
    camera.updateProjectionMatrix();
    rig.position.set(p.x, p.y, 0);
    rig.scale.setScalar(p.scale);
    shadow.position.set(p.x, p.y - 1.75 * p.scale, 0);
    shadow.scale.setScalar(p.scale);
  }
  new ResizeObserver(layout).observe(canvas); layout();

  const mouse = { x: 0, y: 0 }; const tilt = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });

  // Stop drawing while the canvas is off screen (saves battery on long pages).
  let visible = true; let running = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !running && !reduce) { running = true; requestAnimationFrame(frame); } }).observe(canvas);

  const clock = new THREE.Clock();
  function frame() {
    const t = clock.getElapsedTime();
    tilt.x += (mouse.y * 0.5 - tilt.x) * 0.05; tilt.y += (mouse.x * 0.8 - tilt.y) * 0.05;
    bell.rotation.x = reduce ? 0.5 : t * 0.35;
    rig.rotation.set(0.22 + tilt.x, -0.55 + tilt.y + (reduce ? 0 : Math.sin(t * 0.3) * 0.25), 0.08);
    const bob = reduce ? 0 : Math.sin(t * 1.1) * 0.12;
    bell.position.y = bob;
    shadow.material.opacity = 0.85 - bob * 1.2;
    if (scrollFly) {
      // 0 at the top of the page, 1 once the hero has scrolled away: the 10 kg
      // plates slide off the bar, heading for the price list below.
      const k = Math.min(1, Math.max(0, scrollY / Math.max(1, canvas.clientHeight * 0.8)));
      const e = k * k * (3 - 2 * k);
      for (const end of outer) end.position.y = end.userData.side * e * 3.2;
    }
    for (const p of drifting) { p.rotation.y += reduce ? 0 : 0.002 * p.userData.spin; p.rotation.x += reduce ? 0 : 0.0012; }
    dust.rotation.y = reduce ? 0 : t * 0.015;
    rim.intensity = 55 + (reduce ? 0 : Math.sin(t * 0.8) * 10);
    renderer.render(scene, camera);
    if (!reduce && visible) requestAnimationFrame(frame); else running = false;
  }
  running = true; frame();
  if (reduce && scrollFly) addEventListener('scroll', () => requestAnimationFrame(frame), { passive: true });
  document.documentElement.classList.add('has3d');
  return true;
}
