// "בדיקות בטון לפני יציקה": a 3D reel for Kurkoos Group, rendered frame by frame (window.renderAt(t)).
// Every time comes from timing.json (the voiceover's words, 0.4 s lead). Nothing here runs on its own clock.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const W = 1080, H = 1920;
const NIGHT = 0x07293a, TEAL = 0x105572, MIST = 0x8fb6c8, RED = 0xa90b0c, PAPER = 0xf7f8fa;
const CSS = { night: '#07293a', teal: '#105572', mist: '#8fb6c8', red: '#a90b0c', paper: '#f7f8fa', redl: '#ffb3b3' };
const CONCRETE = 0x9a9b97, WET = 0x6f716e, STEEL = 0x5b6166, REBAR = 0x6b3f2c, PLY = 0xa9845a;

let LOGO = null, LOGO_W = null;
const T = await (await fetch('timing.json')).json();
const WORDS = T.words, DUR = T.duration;
const strip = s => s.replace(/[^֐-׿0-9]/g, '');
const idxSeq = (seq, from = 0) => {
  const q = seq.split(' ');
  for (let i = from; i < WORDS.length; i++) if (q.every((w, k) => WORDS[i + k] && strip(WORDS[i + k].w) === w)) return i;
  throw new Error('not in the voiceover: ' + seq);
};
const at = (seq, after = 0) => { const i0 = WORDS.findIndex(w => w.s >= after - 1e-3); return WORDS[idxSeq(seq, i0)].s; };

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, d) => clamp((t - a) / d);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eout = x => 1 - Math.pow(1 - x, 3);
const back = x => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const lerp = (a, b, k) => a + (b - a) * k;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 11; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------- the scene times ----------
const S2 = at('עד') - .12, S3 = at('בדיוק') - .12, S4 = at('בקבוצת') - .12, S5 = at('אז', S4) - .12,
      S6 = at('קבוצת קורקוס', S5) - .12, VO_END = T.vo_end;
const K = {
  n28: at('28'), pour: at('היציקה'), adv: at('מתקדם'), prob: at('מתגלה'), fix: at('התיקון'), costly: at('ויקר'),
  before: at('לפני', S3), fresh: at('בודקים', S3), slump: at('מבצעים'), samples: at('לוקחים'), lab: at('למעבדה'), ensure: at('ומוודאים'),
  kur: at('קורקוס', S4), quality: at('שאיכות'), control: at('בבקרה'),
  ask: at('תשאלו'), q1: at('מה נבדק'), q2: at('מי בודק'), q3: at('ומי מפקח'), wait: at('לא מחכים'), prevent: at('מונעים'),
};
window.TIMES = { S2, S3, S4, S5, S6, VO_END, DUR, ...K };

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
// the real footage and photos sit between the 3D canvas and the graphics
const plateCv = document.createElement('canvas'); plateCv.width = W; plateCv.height = H; document.body.appendChild(plateCv);
const PL = plateCv.getContext('2d');
const ov = document.createElement('canvas'); ov.width = W; ov.height = H; document.body.appendChild(ov);
const C = ov.getContext('2d');

const scene = new THREE.Scene();
const sky = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#2f74c8'); gr.addColorStop(.4, '#6fa6e0'); gr.addColorStop(.58, '#cfe0ee'); gr.addColorStop(1, '#d8d2c4');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
scene.background = sky;
scene.fog = new THREE.Fog(0xd3dde4, 34, 120);
const camera = new THREE.PerspectiveCamera(38, W / H, .02, 500);

const hemi = new THREE.HemisphereLight(0xdfe8ee, 0x9b8c74, .75); scene.add(hemi);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .45; }
const sun = new THREE.DirectionalLight(0xffe3bf, 2.6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 4;
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: .5, far: 70 });
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0xa9c6dc, .8); scene.add(rim, rim.target);

// ---------- materials and helpers ----------
const MATS = [];
function M(color, o = {}) {
  const { keep, ...rest } = o;
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: .62, metalness: 0, ...rest });
  m.userData.base = m.color.clone(); MATS.push(m); return m;
}
function mesh(geo, mat, parent, pos, rot, scl) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
  if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scl) m.scale.set(...scl);
  (parent || scene).add(m); return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, n = 24) => new THREE.CylinderGeometry(rt, rb, h, n);
function texCanvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.direction = 'rtl';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData.draw = (...a) => { g.clearRect(0, 0, w, h); draw(g, w, h, ...a); t.needsUpdate = true; };
  t.userData.draw(); return t;
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
// speckled surface: concrete, soil, plywood
function grain(base, amt, rep, n = 2600, size = 256) {
  const t = texCanvas(size, size, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { const l = rnd(); g.fillStyle = l > .5 ? `rgba(255,255,255,${amt * rnd()})` : `rgba(0,0,0,${amt * rnd()})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.5, 1 + rnd() * 2.5); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t;
}
const concreteM = M(0xffffff, { map: grain('#9c9d99', .16, 3), roughness: .92 });
const wetM = M(0xffffff, { map: grain('#77797a', .14, 3), roughness: .38, clearcoat: .35, clearcoatRoughness: .5 });
const soilM = M(0xffffff, { map: grain('#a3937a', .2, 90, 4000, 512), roughness: 1 });
const plyM = M(0xffffff, { map: grain('#b08b5e', .12, 2), roughness: .8 });
const steelM = M(STEEL, { roughness: .35, metalness: .7 });
const rebarM = M(REBAR, { roughness: .7, metalness: .3 });
const rubberM = M(0x1e2022, { roughness: .8 });
const hubM = M(0xc8ccd0, { roughness: .3, metalness: .8 });
const glassM = M(0x1f3442, { roughness: .08, metalness: .3, clearcoat: 1 });
const navyM = M(NIGHT, { roughness: .35, clearcoat: .8, clearcoatRoughness: .25 });
const whiteM = M(0xeef1f3, { roughness: .35, clearcoat: .8, clearcoatRoughness: .25 });
const redM = M(RED, { roughness: .35, clearcoat: .8, clearcoatRoughness: .25 });
const greyM = M(0x7c848a, { roughness: .4, metalness: .4 });
const yellowM = M(0xe0a526, { roughness: .45, metalness: .3 });

mesh(new THREE.PlaneGeometry(600, 600), soilM, scene, [0, 0, 0], [-Math.PI / 2, 0, 0]);
const asphaltM = M(0xffffff, { map: grain('#45484b', .12, 14, 3000, 256), roughness: .9 });
const curbM = M(0xc9ccc8, { roughness: .8 });
function road(cx, cz, len, ry) {
  const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry; scene.add(g);
  mesh(new THREE.PlaneGeometry(len, 6.6), asphaltM, g, [0, .012, 0], [-Math.PI / 2, 0, 0]);
  for (let x = -len / 2; x < len / 2; x += 3) mesh(box(1.5, .01, .14), M(0xf2f2ee, { roughness: .6 }), g, [x, .02, 0]);
  for (const z of [-3.4, 3.4]) { mesh(box(len, .16, .22), curbM, g, [0, .08, z]); mesh(box(len, .1, 1.8), M(0xb7b2a6, { roughness: .9 }), g, [0, .05, z + Math.sign(z) * 1.0]); }
  return g;
}
// the photo of the villa we build, behind the road: a plate that fades into the sky
const plateTex = texCanvas(1448, 1086, (g, w, h, img) => {
  if (!img) return; g.drawImage(img, 0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  const gv = g.createLinearGradient(0, 0, 0, h); gv.addColorStop(0, 'rgba(0,0,0,0)'); gv.addColorStop(.3, 'rgba(0,0,0,1)'); gv.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = gv; g.fillRect(0, 0, w, h);
  const gh = g.createLinearGradient(0, 0, w, 0); gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(.07, 'rgba(0,0,0,1)'); gh.addColorStop(.93, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gh; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
});
const plateM = new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, depthWrite: false });
function photoPlate(target, azDeg, dist, hgt) {
  const a = azDeg * Math.PI / 180, wdt = hgt * 1448 / 1086;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wdt, hgt), plateM); m.position.set(target.x - Math.sin(a) * dist, hgt / 2 - 1.2, target.z - Math.cos(a) * dist); m.rotation.y = a; m.renderOrder = -1; scene.add(m); return m;
}

// a side panel with the brand, for the trucks
const brandTex = texCanvas(1024, 256, (g, w, h) => {
  g.fillStyle = '#eef1f3'; g.fillRect(0, 0, w, h); g.fillStyle = CSS.red; g.fillRect(0, h - 34, w, 34);
});

// ---------- vehicles ----------
function wheel(parent, x, z, r = .42) {
  const g = new THREE.Group(); g.position.set(x, r, z); parent.add(g);
  mesh(cyl(r, r, .3, 28), rubberM, g, [0, 0, 0], [Math.PI / 2, 0, 0]);
  mesh(cyl(r * .55, r * .55, .32, 20), hubM, g, [0, 0, 0], [Math.PI / 2, 0, 0]);
  return g;
}
function drumTex() {
  return texCanvas(512, 512, (g, w, h) => {
    g.fillStyle = '#eef1f3'; g.fillRect(0, 0, w, h);
    for (let i = -4; i < 8; i++) { g.fillStyle = i % 2 ? CSS.night : CSS.red; g.beginPath(); const x = i * 90; g.moveTo(x, 0); g.lineTo(x + 34, 0); g.lineTo(x + 34 + 260, h); g.lineTo(x + 260, h); g.fill(); }
  });
}
// a concrete mixer truck; its rear (the chute) points to +x
function buildMixer(parent) {
  const p = {};
  p.chassis = mesh(box(4.2, .36, 1.12), greyM, parent, [0, .66, 0]);
  p.cab = new THREE.Group(); p.cab.position.set(-1.62, 1.32, 0); parent.add(p.cab);
  mesh(box(1.02, 1.08, 1.1), navyM, p.cab);
  p.glass = mesh(box(.04, .48, .96), glassM, p.cab, [-.52, .18, 0]);
  mesh(box(.6, .04, 1.12), redM, p.cab, [.05, -.36, 0]);
  p.drum = new THREE.Group(); p.drum.position.set(.42, 1.78, 0); p.drum.rotation.z = .2; parent.add(p.drum);
  const prof = [[.0, -1.25], [.38, -1.22], [.72, -.55], [.8, 0], [.7, .6], [.46, 1.15], [.42, 1.3]].map(([r, y]) => new THREE.Vector2(r, y));
  const orient = new THREE.Group(); orient.rotation.z = -Math.PI / 2; p.drum.add(orient);
  p.spin = mesh(new THREE.LatheGeometry(prof, 40), M(0xffffff, { map: drumTex(), roughness: .35, clearcoat: .7 }), orient);
  p.chute = new THREE.Group(); p.chute.position.set(1.95, 1.36, 0); p.chute.rotation.set(0, 0, 0); parent.add(p.chute);
  const tr = new THREE.Group(); tr.rotation.x = .38; p.chute.add(tr);
  mesh(box(.34, .04, 1.15), steelM, tr, [0, 0, .58]); mesh(box(.04, .14, 1.15), steelM, tr, [.17, .06, .58]); mesh(box(.04, .14, 1.15), steelM, tr, [-.17, .06, .58]);
  p.wheels = [[-1.55, .52], [-1.55, -.52], [.75, .52], [.75, -.52], [1.45, .52], [1.45, -.52]].map(([x, z]) => wheel(parent, x, z));
  return p;
}
// the chute's tip in the truck's own space
const CHUTE_TIP = V(1.95, 1.36 - Math.sin(.38) * 1.15, Math.cos(.38) * 1.15);
// a concrete pump truck; the boom folds on top
function buildPump(parent, boom = true) {
  const p = {};
  p.frameL = mesh(box(4.4, .42, .5), greyM, parent, [.1, .68, .29]);
  p.frameR = mesh(box(4.4, .42, .5), greyM, parent, [.1, .68, -.29]);
  p.cab = new THREE.Group(); p.cab.position.set(-1.75, 1.35, 0); parent.add(p.cab);
  mesh(box(1.0, 1.1, 1.14), whiteM, p.cab); p.glass = mesh(box(.04, .48, 1.0), glassM, p.cab, [-.51, .2, 0]);
  mesh(box(1.02, .14, 1.16), redM, p.cab, [0, -.3, 0]);
  if (boom) {
    p.boom1 = mesh(box(3.6, .26, .3), redM, parent, [.4, 1.28, 0]);
    p.boom2 = mesh(box(3.3, .22, .26), whiteM, parent, [.3, 1.55, 0]);
    p.boom3 = mesh(box(2.6, .18, .22), redM, parent, [.6, 1.78, 0]);
  }
  p.wheels = [[-1.6, .55], [-1.6, -.55], [1.2, .55], [1.2, -.55]].map(([x, z]) => wheel(parent, x, z));
  return p;
}
// the lab van: white, a red line, the brand on the side; its front points to -x
function buildVan(parent) {
  const p = {};
  const sideM = M(0xffffff, { map: brandTex, roughness: .35, clearcoat: .7 });
  p.bodyL = mesh(box(2.7, 1.3, .8), [whiteM, whiteM, whiteM, whiteM, sideM, whiteM], parent, [.25, 1.15, .4]);
  p.bodyR = mesh(box(2.7, 1.3, .8), [whiteM, whiteM, whiteM, whiteM, whiteM, sideM], parent, [.25, 1.15, -.4]);
  p.hood = new THREE.Group(); p.hood.position.set(-1.45, .95, 0); parent.add(p.hood);
  mesh(box(.7, .8, 1.56), whiteM, p.hood); p.glass = mesh(box(.04, .4, 1.4), glassM, p.hood, [-.2, .5, 0], [0, 0, -.5]);
  p.bumper = mesh(box(.2, .26, 1.6), redM, parent, [-1.85, .55, 0]);
  p.wheels = [[-1.2, .7], [-1.2, -.7], [1.05, .7], [1.05, -.7]].map(([x, z]) => wheel(parent, x, z, .36));
  return p;
}

// ---------- people: engineering figures, not cartoons ----------
const skinM = M(0xc99b7a, { roughness: .7 });
function makeFigure(o) {
  const g = new THREE.Group(); scene.add(g);
  const shirt = M(o.shirt, { roughness: .8 }), pants = M(o.pants ?? 0x2d3640, { roughness: .85 }), vest = o.vest ? M(o.vest, { roughness: .6 }) : shirt;
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
  const legs = [-.1, .1].map(x => { const l = new THREE.Group(); l.position.set(x, .92, 0); g.add(l); mesh(cap(.085, .7), pants, l, [0, -.43, 0]); mesh(box(.13, .08, .26), rubberM, l, [0, -.88, .05]); return l; });
  const body = new THREE.Group(); body.position.y = .92; g.add(body);
  mesh(cap(.17, .44), shirt, body, [0, .42, 0], null, [1, 1, .72]);
  mesh(cap(.185, .3), vest, body, [0, .45, 0], null, [1, 1, .78]);
  if (o.vest) for (const y of [.33, .55]) mesh(new THREE.TorusGeometry(.172, .014, 6, 30), M(0xe8ecef, { roughness: .3, metalness: .2 }), body, [0, y, 0], [Math.PI / 2, 0, 0], [1, .78, 1]);
  const head = new THREE.Group(); head.position.y = .86; body.add(head);
  mesh(cyl(.05, .055, .1, 12), skinM, head, [0, -.06, 0]);
  mesh(new THREE.SphereGeometry(.105, 24, 18), skinM, head, [0, .07, 0], null, [.92, 1.05, 1]);
  const hm = M(o.helmet ?? 0xf4f4f0, { roughness: .3, clearcoat: .8 });
  mesh(new THREE.SphereGeometry(.122, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), hm, head, [0, .1, 0]);
  mesh(cyl(.14, .14, .016, 24), hm, head, [0, .1, .02], null, [1, 1, 1.1]);
  const arms = [-1, 1].map(s => {
    const sh = new THREE.Group(); sh.position.set(.22 * s, .66, 0); body.add(sh);
    mesh(cap(.055, .24), o.vest ? shirt : shirt, sh, [0, -.15, 0]);
    const el = new THREE.Group(); el.position.y = -.3; sh.add(el);
    mesh(cap(.05, .22), shirt, el, [0, -.13, 0]); const hand = mesh(new THREE.SphereGeometry(.05, 12, 10), skinM, el, [0, -.28, 0]);
    return { sh, el, hand, s };
  });
  return { g, body, head, legs, arms };
}
// a pose: arm angles, a slow breath, a look
function pose(f, t, o = {}) {
  f.body.rotation.y = (o.turn ?? 0) + Math.sin(t * .7 + (o.ph ?? 0)) * .03;
  f.head.rotation.set((o.nod ?? 0) + Math.sin(t * .9 + (o.ph ?? 0)) * .02, o.look ?? 0, 0);
  f.body.position.y = .92 + Math.sin(t * 1.6 + (o.ph ?? 0)) * .004;
  f.arms.forEach((a, i) => {
    const q = (o.arms && o.arms[i]) || [.06, 0, -.15];
    a.sh.rotation.set(q[0], 0, (q[1] ?? .06) * a.s); a.el.rotation.x = q[2] ?? -.15;
  });
}
const TABLET = [[-.75, .12, -1.25], [-.75, .12, -1.25]];
function tablet(f, scr) {
  const g = new THREE.Group(); g.position.set(0, .5, .3); g.rotation.x = -.55; f.body.add(g);
  mesh(box(.3, .21, .015), M(0x1a1d20, { roughness: .3 }), g);
  mesh(new THREE.PlaneGeometry(.27, .18), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false }), g, [0, 0, .009]);
  return g;
}
const tabTex = texCanvas(540, 360, (g, w, h) => {
  g.fillStyle = '#f3f6f8'; g.fillRect(0, 0, w, h); g.fillStyle = CSS.night; g.fillRect(0, 0, w, 70);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 40px Almoni'; g.fillText('בקרת יציקה', w / 2, 50);
  [['בטון טרי', 120], ['שקיעה', 200], ['דגימות', 280]].forEach(([s, y]) => {
    g.fillStyle = CSS.night; g.textAlign = 'right'; g.font = '700 36px Almoni'; g.fillText(s, w - 40, y + 12);
    g.fillStyle = CSS.red; g.beginPath(); g.arc(60, y, 20, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(50, y); g.lineTo(58, y + 8); g.lineTo(72, y - 8); g.stroke();
  });
});

// ---------- the concrete stream ----------
const streamTex = texCanvas(256, 64, (g, w, h) => {
  g.fillStyle = '#7d7f7e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) { g.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.18)'; g.fillRect(rnd() * w, rnd() * h, 8 + rnd() * 40, 1 + rnd() * 3); }
});
streamTex.wrapS = streamTex.wrapT = THREE.RepeatWrapping; streamTex.repeat.set(3, 1);
const streamM = M(0xffffff, { map: streamTex, roughness: .3, clearcoat: .6, clearcoatRoughness: .4 });
function stream(pts, r) { return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 12), streamM); }
const drops = [];
function makeDrops(n) { const a = []; for (let i = 0; i < n; i++) a.push({ m: mesh(new THREE.SphereGeometry(.018 + rnd() * .02, 10, 8), wetM), ph: rnd(), dx: rnd() - .5, dz: rnd() - .5 }); return a; }

// ===== SET A: the pour (x = 0) =====
const AX = 0;
{
  for (const [w, d, x, z] of [[5.2, .06, 0, 1.83], [5.2, .06, 0, -1.83], [.06, 3.72, 2.6, 0], [.06, 3.72, -2.6, 0]]) mesh(box(w, .42, d), plyM, scene, [AX + x, .21, z]);
  mesh(box(5.1, .04, 3.6), M(0x8b8170, { roughness: 1 }), scene, [AX, .02, 0]);
  for (let i = 0; i < 11; i++) mesh(cyl(.016, .016, 3.6, 8), rebarM, scene, [AX - 2.3 + i * .46, .16, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 8; i++) mesh(cyl(.016, .016, 5.1, 8), rebarM, scene, [AX, .19, -1.6 + i * .46], [0, 0, Math.PI / 2]);
}
const fillA = mesh(box(5.08, .04, 3.58), wetM, scene, [AX, .05, 0]);
const moundA = mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), wetM, scene, [AX + .95, .05, -1.1]);
const truckA = new THREE.Group(); truckA.position.set(AX - .95, 0, -2.95); scene.add(truckA); const mixA = buildMixer(truckA);
truckA.updateMatrixWorld(true);
const tipA = CHUTE_TIP.clone().applyMatrix4(truckA.matrixWorld);
const streamA = stream([tipA.clone().add(V(0, .02, -.04)), tipA.clone().add(V(0, -.1, .16)), V(tipA.x, tipA.y - .5, tipA.z + .34), V(tipA.x, .12, tipA.z + .44)], .07);
const dropsA = makeDrops(16);
road(AX - 4, -9.5, 80, 0); const plateA = photoPlate(V(AX, 0, -1), 38, 30, 16);
const workerA = makeFigure({ shirt: 0x5b6670, vest: 0xe86f1c, helmet: 0xf2c230 }); workerA.g.position.set(AX - 1.9, 0, 1.1); workerA.g.rotation.y = 2.3;
const rakeA = new THREE.Group(); workerA.arms[1].el.add(rakeA); mesh(cyl(.016, .016, 1.6, 8), M(0x8a6a44), rakeA, [0, -.3, .45], [1.1, 0, 0]);

// ===== SET B: the villa we build, as in the photo (x = 40) =====
const BX = 40, BZ = 0;
const boardTex = texCanvas(512, 512, (g, w, h) => {
  g.fillStyle = '#a3a5a1'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 26) { g.fillStyle = `rgba(0,0,0,${.05 + rnd() * .07})`; g.fillRect(0, y, w, 2); g.fillStyle = `rgba(255,255,255,${rnd() * .07})`; g.fillRect(0, y + 3, w, 10); }
  for (let i = 0; i < 1600; i++) { g.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.12)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
});
boardTex.wrapS = boardTex.wrapT = THREE.RepeatWrapping; boardTex.repeat.set(3, 1);
const boardM = M(0xffffff, { map: boardTex, roughness: .9 });
const blockTex = texCanvas(256, 256, (g, w, h) => { g.fillStyle = '#b9bbb8'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(70,70,70,.45)'; g.lineWidth = 3; for (let r = 0; r < 8; r++) { const y = r * 32; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let c = 0; c < 3; c++) { const x = c * 96 + (r % 2) * 48; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } } });
blockTex.wrapS = blockTex.wrapT = THREE.RepeatWrapping; blockTex.repeat.set(2, 2);
const blockM = M(0xffffff, { map: blockTex, roughness: .95 });
const blueM = M(0x2f93db, { roughness: .55 });
const timberM = M(0xc49a5c, { roughness: .8 });
const formM = M(0xe1b43a, { roughness: .6 });
const floors = []; // the villa's stages, each rises from its own base
const stage = y => { const g = new THREE.Group(); g.position.set(BX, y, BZ); scene.add(g); floors.push(g); return g; };
{ // 0: the podium and the ground-floor columns, blue insulation on the front ones, block walls
  const g = stage(0);
  mesh(box(10.8, .5, 7.8), boardM, g, [0, .25, 0]);
  for (const x of [-4.6, -1.2, 1.2, 4.6]) for (const z of [3.3, -3.3]) mesh(box(.5, 3, .5), boardM, g, [x, 2, z]);
  for (const x of [-4.6, 4.6]) mesh(box(.54, 2.9, .05), blueM, g, [x, 2, 3.58]);
  mesh(box(2.2, 2.4, .22), blockM, g, [-2.9, 1.7, 3.3]); mesh(box(1.6, 1.8, .22), blockM, g, [2.9, 1.4, 3.3]);
  mesh(box(.22, 2.6, 5.8), blockM, g, [-4.6, 1.8, 0]);
}
{ // 1: the first slab, board-formed, with a deep edge beam
  const g = stage(3.5);
  mesh(box(10.6, .45, 7.6), boardM, g, [0, .22, 0]); mesh(box(10.6, .85, .3), boardM, g, [0, .1, 3.7]);
}
{ // 2: the upper floor: set-back columns, a blue band, block walls
  const g = stage(3.95);
  for (const x of [-4.2, 0, 4.2]) for (const z of [2.6, -3.0]) mesh(box(.45, 2.6, .45), boardM, g, [x, 1.3, z]);
  mesh(box(9.0, .7, .06), blueM, g, [0, 2.2, 2.86]); mesh(box(3.0, 1.9, .2), blockM, g, [-2.1, .95, 2.6]);
}
{ // 3: the roof slab
  const g = stage(6.55); mesh(box(9.8, .4, 6.6), boardM, g, [0, .2, -.2]);
}
{ // 4: formwork for the next pour: timber props and rails, a yellow form band
  const g = stage(6.95);
  for (let x = -4.6; x <= 4.6; x += .58) for (const z of [3.0, -3.4]) mesh(box(.06, 1.1 + rnd() * .3, .06), timberM, g, [x, .6, z]);
  for (let z = -3.4; z <= 3.0; z += .64) for (const x of [-4.8, 4.8]) mesh(box(.06, 1.2, .06), timberM, g, [x, .6, z]);
  for (const y of [.5, 1.05]) { mesh(box(9.8, .06, .06), timberM, g, [0, y, 3.02]); mesh(box(9.8, .06, .06), timberM, g, [0, y, -3.42]); mesh(box(.06, .06, 6.5), timberM, g, [-4.82, y, -.2]); mesh(box(.06, .06, 6.5), timberM, g, [4.82, y, -.2]); }
  mesh(box(3.2, .45, .05), formM, g, [2.6, .3, 3.0]);
}
const deckY = 6.95;
road(BX, BZ + 10, 90, 0); const plateB = photoPlate(V(BX, 0, BZ), 24, 44, 20);
const crackTex = texCanvas(200, 1300, (g, w, h, k = 0) => {
  if (k <= 0) return; let x = 110, y = 140; g.strokeStyle = 'rgba(30,28,26,.95)'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y);
  seed = 5; const n = Math.floor(26 * k);
  for (let i = 0; i < n; i++) { x = clamp(x + (rnd() - .5) * 70, 30, 170); y += 40; g.lineTo(x, y); if (i % 6 === 3) { g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 90, y + 50); g.moveTo(x, y); } }
  g.stroke();
});
const CRACK = V(BX + 1.2, 2.0, BZ + 3.3);
const crack = mesh(new THREE.PlaneGeometry(.5, 2.9), new THREE.MeshStandardMaterial({ map: crackTex, transparent: true, roughness: 1 }), scene, [CRACK.x, CRACK.y, CRACK.z + .256]);
const props = [-.6, .6].flatMap(dx => [.6].map(dz => { const g = new THREE.Group(); g.position.set(CRACK.x + dx, .5, CRACK.z + dz); scene.add(g); mesh(cyl(.05, .05, 2.95, 12), yellowM, g, [0, 1.48, 0]); mesh(box(.28, .03, .28), steelM, g, [0, 2.96, 0]); mesh(box(.28, .03, .28), steelM, g, [0, .015, 0]); return g; }));

// ===== SET C: the tests before the pour (x = -40) =====
const CX = -40;
const truckC = new THREE.Group(); truckC.position.set(CX - 2.4, 0, -2.6); scene.add(truckC); const mixC = buildMixer(truckC);
truckC.updateMatrixWorld(true);
const tipC = CHUTE_TIP.clone().applyMatrix4(truckC.matrixWorld);
const barrow = new THREE.Group(); barrow.position.set(tipC.x, 0, tipC.z + .42); scene.add(barrow);
mesh(box(.75, .3, .55), steelM, barrow, [0, .55, 0]); const barrowFill = mesh(box(.68, .04, .48), wetM, barrow, [0, .52, 0]);
for (const x of [-.3, .3]) mesh(box(.04, .45, .04), steelM, barrow, [x, .2, .2]);
const streamC = stream([tipC.clone().add(V(0, .02, -.04)), tipC.clone().add(V(0, -.08, .14)), V(tipC.x, .66, tipC.z + .42)], .05);
// slump test
const plate = mesh(box(.62, .02, .62), steelM, scene, [CX, .01, 0]);
const cone = new THREE.Group(); scene.add(cone);
mesh(new THREE.CylinderGeometry(.05, .1, .3, 36, 1, true), M(0x3a3f44, { roughness: .4, metalness: .6, side: THREE.DoubleSide }), cone);
for (const s of [-1, 1]) mesh(box(.05, .02, .03), steelM, cone, [s * .1, .02, 0]);
const slumpC = mesh(new THREE.CylinderGeometry(.048, .098, .29, 36), wetM, scene);
const rod = mesh(cyl(.008, .008, .6, 8), steelM, scene, [0, 0, 0], [0, 0, Math.PI / 2]);
const tape = mesh(box(.02, 1, .004), yellowM, scene);
// three cube moulds
const cubes = [0, 1, 2].map(i => { const g = new THREE.Group(); scene.add(g); const m = M(0x232629, { roughness: .45, metalness: .5 });
  for (const [w, d, x, z] of [[.17, .01, 0, .08], [.17, .01, 0, -.08], [.01, .17, .08, 0], [.01, .17, -.08, 0]]) mesh(box(w, .16, d), m, g, [x, .08, z]);
  mesh(box(.17, .01, .17), m, g, [0, .005, 0]); const fill = mesh(box(.15, .15, .15), wetM, g, [0, .08, 0]); return { g, fill }; });
road(CX - 4, -9.5, 80, 0); const plateC = photoPlate(V(CX, 0, -.5), 34, 30, 16);
const vanC = new THREE.Group(); vanC.position.set(CX + 2.3, 0, -.9); vanC.rotation.y = Math.PI; scene.add(vanC); buildVan(vanC);
const engC = makeFigure({ shirt: 0xe6eaed, vest: NIGHT, helmet: 0xf7f7f4 }); engC.g.position.set(CX - .75, 0, .75); engC.g.rotation.y = 2.4;
const tabC = tablet(engC, tabTex);
const workC = makeFigure({ shirt: 0x5b6670, vest: 0xe86f1c, helmet: 0xf2c230 }); workC.g.position.set(tipC.x - .75, 0, tipC.z + .55); workC.g.rotation.y = 1.4;

// ===== SET R: the robot studio (x = 90) =====
const RX = 90;
{
  const wall = texCanvas(8, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#020d14'); gr.addColorStop(.55, '#0a3247'); gr.addColorStop(1, '#07293a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  mesh(new THREE.CylinderGeometry(32, 32, 40, 64, 1, true), new THREE.MeshBasicMaterial({ map: wall, side: THREE.BackSide, fog: false }), scene, [RX, 18, 0]);
  const grid = texCanvas(512, 512, (g, w, h) => { g.fillStyle = '#0b2f42'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(143,182,200,.35)'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } });
  grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.repeat.set(16, 16);
  mesh(new THREE.CircleGeometry(31.5, 64), M(0xffffff, { map: grid, roughness: .22, metalness: .35, clearcoat: 1 }), scene, [RX, .02, 0], [-Math.PI / 2, 0, 0]);
}
const redLight = new THREE.PointLight(0xff3030, 0, 30, 1.6); redLight.position.set(RX - 4, 6, -5); scene.add(redLight);
const keyLight = new THREE.SpotLight(0xffffff, 0, 40, .55, .5, 1); keyLight.position.set(RX + 6, 14, 10); keyLight.target.position.set(RX, 3, 0); scene.add(keyLight, keyLight.target);
// the three vehicles, built in their own space; each part then flies on its own
const rigs = { mixer: new THREE.Group(), pump: new THREE.Group(), van: new THREE.Group() };
const mR = buildMixer(rigs.mixer), pR = buildPump(rigs.pump), vR = buildVan(rigs.van);
const parts = [];
const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const hpi = Math.PI / 2;
function rig(name, obj, rp, rq, rs, t0, d = .9, arc = 1.2) {
  parts.push({ rig: rigs[name], obj, lp: obj.position.clone(), lq: obj.quaternion.clone(), ls: obj.scale.clone(), rp: V(...rp), rq, rs: V(...rs), t0, d, arc });
}
const R0 = K.kur + .35;
rig('pump', pR.frameL, [-.55, 2.0, 0], Q(0, 0, hpi), [.92, 1.6, 1.3], R0, 1.0, .6);
rig('pump', pR.frameR, [.55, 2.0, 0], Q(0, 0, hpi), [.92, 1.6, 1.3], R0 + .08, 1.0, .6);
[[-.55, 2.05, .42, 1], [.55, 2.05, .42, 1], [-.55, .32, .36, 1.15], [.55, .32, .36, 1.15]].forEach(([x, y, z, s], i) => rig('pump', pR.wheels[i], [x, y, z], Q(0, 0, hpi), [s, s, s], R0 + .25 + i * .07, .8));
rig('mixer', mR.chassis, [0, 3.95, 0], Q(0, 0, 0), [.52, 1.5, .85], R0 + .45, .9);
rig('mixer', mR.drum, [0, 5.05, 0], Q(0, 0, hpi), [.74, .74, .74], R0 + .65, 1.0, 1.8);
rig('mixer', mR.cab, [0, 6.42, 0], Q(0, hpi, 0), [.6, .6, .6], R0 + 1.3, .8, 2.2);
rig('mixer', mR.chute, [0, 6.85, .05], Q(-.2, 0, 0), [.55, .55, .55], R0 + 1.7, .7, 1.5);
[[-1.22, 5.85, 0, 1.25], [1.22, 5.85, 0, 1.25], [-1.42, 4.3, .12, .9], [1.42, 4.3, .12, .9], [-.55, 3.95, .45, .8], [.55, 3.95, .45, .8]].forEach(([x, y, z, s], i) => rig('mixer', mR.wheels[i], [x, y, z], Q(0, 0, hpi), [s, s, s], R0 + .9 + i * .06, .8));
rig('van', vR.bodyL, [-1.42, 4.35, 0], Q(0, 0, hpi), [.92, .48, .82], R0 + .95, .9, 1.4);
rig('van', vR.bodyR, [1.42, 4.35, 0], Q(0, 0, hpi), [.92, .48, .82], R0 + 1.02, .9, 1.4);
rig('van', vR.hood, [1.42, 2.72, .05], Q(0, 0, 0), [.55, .55, .5], R0 + 1.4, .7);
rig('van', vR.bumper, [-1.42, 2.72, .05], Q(0, 0, hpi), [1.1, 1.5, .45], R0 + 1.45, .7);
[[-.55, 1.05, .4], [.55, 1.05, .4], [-1.42, 3.3, .38], [1.42, 3.3, .38]].forEach(([x, y, z], i) => rig('van', vR.wheels[i], [x, y, z], Q(0, 0, hpi), [.9, .9, .9], R0 + 1.2 + i * .06, .7));
rig('pump', pR.cab, [0, 4.85, .66], Q(0, -hpi, 0), [.55, .82, 1.12], R0 + 1.8, .7, 1.0);
rig('pump', pR.boom1, [-.85, 5.5, -.72], Q(-.25, 0, -.55), [.62, 1, 1], R0 + 2.0, .8, 1.5);
rig('pump', pR.boom2, [.85, 5.5, -.72], Q(-.25, 0, .55 + Math.PI), [.62, 1, 1], R0 + 2.05, .8, 1.5);
rig('pump', pR.boom3, [0, 6.1, -.75], Q(0, 0, hpi), [.6, 1, 1], R0 + 2.1, .8, 1.5);
for (const p of parts) { scene.add(p.obj); }
const LOCK = R0 + 2.95;
const chestLogo = mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false }), scene);
const visorM = mR.glass.material = M(0x1f3442, { roughness: .1, clearcoat: 1, emissive: new THREE.Color(RED), emissiveIntensity: 0 });

// ===== SET E: the active site; the pump on the road pours on the villa's roof =====
const pumpE = new THREE.Group(); pumpE.position.set(BX + 4.2, 0, BZ + 10.6); scene.add(pumpE); buildPump(pumpE, false);
const tipE = V(BX + .4, deckY + 1.15, BZ + .4);
const boomE = (() => {
  const base = new THREE.Group(); base.position.set(BX + 3.0, 2.1, BZ + 10.6); scene.add(base);
  mesh(cyl(.45, .55, .6, 20), greyM, base, [0, -.2, 0]);
  const L = [7.5, 7.0, 2.2]; const segs = []; let par = base;
  L.forEach((l, i) => { const s = new THREE.Group(); if (i) s.position.x = L[i - 1]; par.add(s); if (i < 2) mesh(box(l, .34 - i * .07, .32 - i * .06), i % 2 ? whiteM : redM, s, [l / 2, 0, 0]); else mesh(cyl(.07, .07, l, 12), rubberM, s, [l / 2, 0, 0], [0, 0, hpi]); mesh(cyl(.2, .2, .4, 14), greyM, s, [0, 0, 0], [hpi, 0, 0]); segs.push(s); par = s; });
  return { base, segs, L };
})();
{ // the boom turns to face the pour, then reaches it with two links; the hose hangs
  const b = boomE.base.position, [L1, L2, L3] = boomE.L, P2 = V(tipE.x, tipE.y + L3, tipE.z);
  boomE.base.rotation.y = Math.atan2(-(P2.z - b.z), P2.x - b.x);
  const dx = Math.hypot(P2.x - b.x, P2.z - b.z), dy = P2.y - b.y, d = Math.hypot(dx, dy), phi = Math.atan2(dy, dx);
  const B = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), a1 = phi + B;
  const ex = L1 * Math.cos(a1), ey = L1 * Math.sin(a1), a2 = Math.atan2(dy - ey, dx - ex);
  boomE.segs[0].rotation.z = a1; boomE.segs[1].rotation.z = a2 - a1; boomE.segs[2].rotation.z = -hpi - a2;
}
const streamE = stream([tipE, V(tipE.x, tipE.y - .5, tipE.z), V(tipE.x, deckY + .02, tipE.z)], .07);
const moundE = mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), wetM, scene, [tipE.x, deckY, tipE.z]);
const workE = makeFigure({ shirt: 0x5b6670, vest: 0xe86f1c, helmet: 0xf2c230 }); workE.g.position.set(BX + 1.05, deckY, BZ + .75); workE.g.rotation.y = -2.2;
const engE = makeFigure({ shirt: 0xe6eaed, vest: NIGHT, helmet: 0xf7f7f4 }); engE.g.position.set(BX - 1.5, deckY, BZ + 1.3); engE.g.rotation.y = 2.0; tablet(engE, tabTex);
// ---------- overlay: text ----------
function wordsOf(text) { return text.split(' '); }
function drawRich(text, cx, y, size, o = {}) {
  const red = o.red || [], weight = o.weight || 700;
  C.font = `${weight} ${size}px Almoni, Heebo`; C.direction = 'rtl'; C.textAlign = 'right'; C.textBaseline = 'alphabetic';
  const ws = wordsOf(text), sp = size * .28, wd = ws.map(w => C.measureText(w).width), tot = wd.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  let x = cx + tot / 2;
  ws.forEach((w, i) => {
    const isRed = red.includes(strip(w));
    if (isRed) {
      C.save(); C.shadowColor = 'rgba(0,0,0,.25)'; C.shadowBlur = 16; C.fillStyle = CSS.red;
      rrect(C, x - wd[i] - size * .16, y - size * .86, wd[i] + size * .32, size * 1.12, size * .18); C.fill(); C.restore();
    }
    C.save(); C.fillStyle = isRed ? '#fff' : (o.color || '#fff');
    if (!isRed && o.shadow !== false) { C.shadowColor = 'rgba(7,41,58,.85)'; C.shadowBlur = 26; C.shadowOffsetY = 3; }
    C.fillText(w, x, y); C.restore();
    x -= wd[i] + sp;
  });
  return tot;
}
// Reels safe area: nothing above y 250 or below y 1480 (the app's caption and buttons), sides 80 px.
const SAFE = { top: 250, bottom: 1480, side: 80 };
function fitFont(text, size, weight, maxW) {
  let s = size; C.font = `${weight} ${s}px Almoni, Heebo`;
  while (C.measureText(text).width > maxW && s > 30) { s -= 2; C.font = `${weight} ${s}px Almoni, Heebo`; }
  return s;
}
function uiCard(x, y, w, h, o = {}) {
  C.save(); C.shadowColor = 'rgba(4,20,30,.35)'; C.shadowBlur = 34; C.shadowOffsetY = 10;
  C.fillStyle = o.fill || 'rgba(7,41,58,.84)'; rrect(C, x, y, w, h, o.r ?? 30); C.fill(); C.restore();
  if (o.bar !== false) { C.fillStyle = CSS.red; rrect(C, x + w / 2 - 40, y - 5, 80, 10, 5); C.fill(); }
}
// a title: lines inside one navy card, centred, inside the safe area
function title(t, a, b, lines, y0) {
  const k = eout(P(t, a, .45)) * (1 - P(t, b - .3, .3));
  if (k <= 0) return;
  y0 = Math.max(y0, SAFE.top + 40);
  const maxW = W - 2 * SAFE.side - 80;
  const L = lines.map(ln => ({ ...ln, size: fitFont(ln.text, ln.size, ln.weight || 700, maxW) }));
  const widths = L.map(ln => { C.font = `${ln.weight || 700} ${ln.size}px Almoni, Heebo`; return C.measureText(ln.text).width + (ln.red ? ln.size * .6 : 0); });
  const cw = Math.min(W - 2 * SAFE.side, Math.max(...widths) + 90), ch = L.reduce((s, ln) => s + ln.size * 1.28, 0) + 46;
  C.save(); C.globalAlpha = k;
  const yy = y0 + (1 - k) * 36;
  C.translate(W / 2, yy + ch / 2); C.scale(.94 + .06 * k, .94 + .06 * k); C.translate(-W / 2, -(yy + ch / 2));
  uiCard(W / 2 - cw / 2, yy, cw, ch);
  let y = yy + 28;
  for (const ln of L) {
    y += ln.size * 1.02;
    const kk = ln.at ? eout(P(t, ln.at, .4)) : 1;
    if (kk > 0) { C.globalAlpha = k * kk; drawRich(ln.text, W / 2, y + (1 - kk) * 16, ln.size, { ...ln, shadow: false }); }
    y += ln.size * .26;
  }
  C.restore();
}
// captions: word by word in a soft pill, above the app's own caption area
const KEY = ['28', 'יום', 'בעיה', 'ויקר', 'לפני', 'הטרי', 'שקיעה', 'דגימות', 'למעבדה', 'קורקוס', 'בבקרה', 'נבדק', 'בודק', 'מפקח', 'בזמן'];
const chunks = [];
{
  let cur = [];
  WORDS.forEach((w, i) => {
    cur.push(w);
    const brk = /[?.,]$/.test(w.w) || cur.length >= 4 || i === WORDS.length - 1;
    if (brk) { chunks.push(cur); cur = []; }
  });
}
function captions(t) {
  const ci = chunks.findIndex((c, i) => t >= c[0].s - .06 && t < (chunks[i + 1] ? chunks[i + 1][0].s - .06 : c[c.length - 1].e + .5));
  if (ci < 0 || t > VO_END + .4) return;
  const ch = chunks[ci], y = 1400;
  const clean = s => s.replace(/[.,]/g, '');
  const ws = ch.map(w => clean(w.w));
  const size = fitFont(ws.join(' '), 66, 700, 800);
  C.font = `700 ${size}px Almoni`; C.direction = 'rtl'; C.textAlign = 'right';
  const sp = size * .27, wd = ws.map(w => C.measureText(w).width), tot = wd.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  const pk = eout(P(t, ch[0].s - .06, .15));
  C.save(); C.globalAlpha = .78 * pk; C.fillStyle = 'rgba(7,41,58,1)'; rrect(C, W / 2 - tot / 2 - 34, y - size * .95, tot + 68, size * 1.36, size * .68); C.fill(); C.restore();
  let x = W / 2 + tot / 2;
  ch.forEach((w, i) => {
    const k = eout(P(t, w.s - .05, .16));
    if (k > 0) {
      const cur = t >= w.s - .05 && t < w.e + .05;
      C.save(); C.globalAlpha = k; C.fillStyle = KEY.includes(strip(w.w)) ? CSS.redl : '#fff';
      if (!cur && !KEY.includes(strip(w.w))) C.fillStyle = '#dce8ee';
      C.fillText(ws[i], x, y + (1 - k) * 12); C.restore();
    }
    x -= wd[i] + sp;
  });
}
function checkMark(cx, cy, r, k, fill = CSS.red) {
  if (k <= 0) return;
  C.save(); C.translate(cx, cy); C.scale(back(k), back(k));
  C.fillStyle = fill; C.beginPath(); C.arc(0, 0, r, 0, Math.PI * 2); C.fill();
  C.strokeStyle = '#fff'; C.lineWidth = r * .22; C.lineCap = 'round'; C.lineJoin = 'round';
  C.beginPath(); C.moveTo(-r * .42, 0); C.lineTo(-r * .1, r * .32); C.lineTo(r * .45, -r * .3); C.stroke(); C.restore();
}
// ---------- the camera path ----------
function camPath(t, keys) {
  // keys: [time, [px,py,pz], [lx,ly,lz], fov]
  keys = keys.map(k => k.length === 2 ? [k[0], ...k[1]] : k);
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1] || a, k = eio(P(t, a[0], Math.max(.001, b[0] - a[0])));
  const p = V(...a[1]).lerp(V(...b[1]), k), l = V(...a[2]).lerp(V(...b[2]), k);
  return { p, l, fov: lerp(a[3] ?? 38, b[3] ?? 38, k) };
}
// framing: put a subject of height objH at screen height ypx, filling frac of the frame, seen from az/el degrees
function S(c, objH, frac, ypx, az = 0, el = 8, fov = 36) {
  const r = Math.PI / 180, A = az * r, E = el * r;
  const d = objH / frac / (2 * Math.tan(fov * r / 2));
  const dir = V(Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E));
  const u = V(-Math.sin(E) * Math.sin(A), Math.cos(E), -Math.sin(E) * Math.cos(A));
  const off = (960 - ypx) / 1920 * 2 * d * Math.tan(fov * r / 2);
  const l = V(...c).addScaledVector(u, -off), p = l.clone().addScaledVector(dir, d);
  return [[p.x, p.y, p.z], [l.x, l.y, l.z], fov];
}
function drift(t, amt = 1) { return V(Math.sin(t * .37) * .05 * amt, Math.sin(t * .51 + 1) * .035 * amt, Math.cos(t * .29) * .04 * amt); }


// ---------- overlay: graphics for this reel ----------
// "28 יום": the number that opens the reel
function big28(t) {
  const k = eout(P(t, K.n28 - .1, .5)) * (1 - P(t, S2 - .35, .3)); if (k <= 0) return;
  C.save(); C.globalAlpha = k; C.textAlign = 'center'; C.direction = 'rtl';
  const y = 700 + (1 - k) * 40, s = .9 + .1 * back(clamp(k));
  C.translate(W / 2, y); C.scale(s, s);
  uiCard(-230, -300, 460, 520, { bar: true });
  C.shadowColor = 'rgba(4,20,30,.6)'; C.shadowBlur = 40; C.fillStyle = '#fff'; C.font = '700 330px Almoni'; C.fillText('28', 0, 0);
  C.shadowBlur = 0; C.fillStyle = CSS.red; rrect(C, -150, 40, 300, 12, 6); C.fill();
  C.shadowColor = 'rgba(4,20,30,.6)'; C.shadowBlur = 30; C.fillStyle = '#fff'; C.font = '700 120px Almoni'; C.fillText('יום', 0, 175);
  C.restore();
}
// the gap: from the pour to the strength test, while the floors rise
function timeline(t) {
  const k = eout(P(t, S2 + .05, .45)) * (1 - P(t, K.prob - .3, .3)); if (k <= 0) return;
  const day = Math.max(1, Math.round(lerp(1, 28, eio(P(t, S2 + .3, K.prob - S2 - .8)))));
  const x0 = SAFE.side + 40, x1 = W - SAFE.side - 40, y = 1150, w = x1 - x0, px = x1 - w * (day - 1) / 27;
  C.save(); C.globalAlpha = k;
  uiCard(SAFE.side, y - 150, W - 2 * SAFE.side, 250, { bar: false });
  C.fillStyle = 'rgba(143,182,200,.35)'; rrect(C, x0, y - 6, w, 12, 6); C.fill();
  C.fillStyle = CSS.red; rrect(C, px, y - 6, x1 - px, 12, 6); C.fill();
  C.direction = 'rtl'; C.textAlign = 'center';
  C.fillStyle = '#fff'; C.beginPath(); C.arc(x1, y, 16, 0, 7); C.fill(); C.font = '700 42px Almoni'; C.fillText('יציקה', x1 - 40, y + 72);
  C.fillStyle = day >= 28 ? CSS.red : CSS.mist; C.beginPath(); C.arc(x0, y, 16, 0, 7); C.fill(); C.fillStyle = '#fff'; C.fillText('בדיקת החוזק', x0 + 90, y + 72);
  C.fillStyle = '#fff'; C.beginPath(); C.arc(px, y, 24, 0, 7); C.fill(); C.fillStyle = CSS.red; C.beginPath(); C.arc(px, y, 13, 0, 7); C.fill();
  C.fillStyle = '#fff'; C.font = '700 58px Almoni'; C.fillText(`יום ${day}`, clamp(px, x0 + 90, x1 - 90), y - 50);
  C.restore();
}
// a ring that marks the crack
function crackMark(t) {
  const k = P(t, K.prob + .2, .5) * (1 - P(t, S3 - .4, .3)); if (k <= 0) return;
  const v = CRACK.clone().add(V(0, 0, .3)).project(camera), cx = (v.x * .5 + .5) * W, cy = (-v.y * .5 + .5) * H;
  C.save(); C.globalAlpha = k; C.strokeStyle = CSS.red; C.lineWidth = 10;
  C.beginPath(); C.ellipse(cx, cy, 130 * eout(k), 300 * eout(k), 0, 0, 7); C.stroke(); C.restore();
}
// the four steps before the pour: one card, rows that fill in with the voice
function checklist(t) {
  const k = eout(P(t, K.fresh - .3, .4)) * (1 - P(t, S4 - .35, .3)); if (k <= 0) return;
  const rows = [['1', 'בודקים את הבטון הטרי', K.fresh], ['2', 'מבצעים בדיקות שקיעה', K.slump], ['3', 'לוקחים דגימות למעבדה', K.samples], ['4', 'מוודאים את תהליך היציקה', K.ensure]];
  const x0 = SAFE.side + 20, w = W - 2 * x0, rh = 80, n = rows.filter(r => t >= r[2] - .15).length;
  const y0 = 1335 - 36 - rh * Math.max(1, n) - 30, h = 36 + rh * Math.max(1, n);
  C.save(); C.globalAlpha = k; uiCard(x0, y0, w, h);
  rows.forEach(([num, txt, tt], i) => {
    const kk = eout(P(t, tt - .15, .35)); if (kk <= 0) return;
    const y = y0 + 18 + i * rh; C.globalAlpha = k * kk;
    if (i) { C.fillStyle = 'rgba(143,182,200,.25)'; C.fillRect(x0 + 40, y, w - 80, 2); }
    C.fillStyle = CSS.mist; C.font = '700 46px Almoni'; C.textAlign = 'center'; C.direction = 'rtl'; C.fillText(num, x0 + w - 52, y + 56);
    C.fillStyle = '#fff'; C.textAlign = 'right'; C.fillText(txt, x0 + w - 100 + (1 - kk) * 20, y + 56);
    checkMark(x0 + 62, y + rh / 2, 27, P(t, tt + .35, .3));
  });
  C.restore();
}
// three questions to ask, one card each
function questions(t) {
  const out = 1 - P(t, K.wait - .3, .3);
  [['מה נבדק?', K.q1], ['מי בודק?', K.q2], ['מי מפקח?', K.q3]].forEach(([s, tt], i) => {
    const k = eout(P(t, tt - .12, .4)) * out; if (k <= 0) return;
    const w = 640, h = 150, x = W / 2 - w / 2 + (1 - k) * 80, y = 330 + i * 185;
    C.save(); C.globalAlpha = k; uiCard(x, y, w, h, { bar: false });
    C.fillStyle = CSS.red; C.beginPath(); C.arc(x + w - 80, y + h / 2, 46, 0, 7); C.fill();
    C.fillStyle = '#fff'; C.font = '700 66px Almoni'; C.textAlign = 'center'; C.direction = 'ltr'; C.fillText('?', x + w - 80, y + h / 2 + 24);
    C.direction = 'rtl'; C.textAlign = 'right'; C.font = '700 74px Almoni'; C.fillText(s.replace('?', ''), x + w - 150, y + h / 2 + 26);
    C.restore();
  });
}
// anime focus lines while the vehicles combine
function speedLines(t) {
  const k = P(t, R0 - .1, .3) * (1 - P(t, LOCK + .1, .4)); if (k <= 0) return;
  C.save(); C.globalAlpha = .32 * k; C.fillStyle = '#e6f0f5';
  seed = 99 + Math.floor(t * 12);
  for (let i = 0; i < 70; i++) { const a = rnd() * Math.PI * 2, r0 = 560 + rnd() * 260, r1 = 1300, wd = .004 + rnd() * .01;
    C.beginPath(); C.moveTo(W / 2 + Math.cos(a - wd) * r1, H / 2 + Math.sin(a - wd) * r1); C.lineTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0); C.lineTo(W / 2 + Math.cos(a + wd) * r1, H / 2 + Math.sin(a + wd) * r1); C.fill(); }
  C.restore();
}
function lockFlash(t) { const k = P(t, LOCK, .05) * (1 - P(t, LOCK + .05, .4)); if (k <= 0) return; C.save(); C.globalAlpha = .22 * k; C.fillStyle = '#fff'; C.fillRect(0, 0, W, H); C.restore(); }
function closing(t) {
  const k = eout(P(t, S6 + .05, .6)); if (k <= 0) return;
  C.save(); C.globalAlpha = k; C.fillStyle = 'rgba(7,41,58,.8)'; C.fillRect(0, 0, W, H);
  const k2 = eio(P(t, VO_END + .1, .6));
  if (LOGO) { const lw = 260 - 60 * k2, lh = lw * LOGO.height / LOGO.width; C.drawImage(LOGO, W / 2 - lw / 2, lerp(470, 330, k2) + (1 - k) * 30, lw, lh); }
  C.textAlign = 'center'; C.direction = 'rtl';
  const a = 1 - k2;
  [['קבוצת קורקוס', 96, 700, '#fff', 1010], ['מקרקע ועד מסירת מפתח.', 60, 400, CSS.mist, 1100]].forEach(([s, size, wt, col, y], i) => {
    const kk = eout(P(t, S6 + .2 + i * .12, .5)); C.globalAlpha = k * kk * a; C.fillStyle = col; C.font = `${wt} ${size}px Almoni`; C.fillText(s, W / 2, y + (1 - kk) * 24);
  });
  if (k2 > 0) {
    const r = [[0, 'לא מחכים לתוצאה.', 92, 760], [.15, 'בודקים בזמן.', 110, 890]];
    r.forEach(([d, s, size, y]) => { const kk = eout(P(t, VO_END + .25 + d, .5)); C.globalAlpha = kk; drawRich(s, W / 2, y + (1 - kk) * 24, size, { red: ['בזמן'], shadow: false }); });
    const kc = eout(P(t, VO_END + .75, .5)); C.globalAlpha = kc; C.textAlign = 'center'; C.direction = 'rtl';
    uiCard(SAFE.side + 30, 1000, W - 2 * SAFE.side - 60, 196, { fill: CSS.red, bar: false });
    C.fillStyle = '#fff'; C.font = '700 66px Almoni'; C.fillText('תייגו מישהו', W / 2, 1082); C.font = '400 54px Almoni'; C.fillText('שעומד לצקת שלד בקרוב', W / 2, 1152);
    C.globalAlpha = eout(P(t, VO_END + 1.0, .5)); C.fillStyle = '#fff'; C.font = '700 70px Almoni'; C.fillText('055-981-1814', W / 2, 1310); C.fillStyle = CSS.mist; C.font = '400 46px Almoni'; C.fillText('kurkoos-group.co.il', W / 2, 1378);
  }
  C.globalAlpha = k * a; C.fillStyle = CSS.red; C.fillRect(W / 2 - 60, 1160, 120, 8);
  C.restore();
}
function cover(t) {
  const k = 1 - P(t, .3, .3); if (k <= 0) return;
  C.save(); C.globalAlpha = k;
  const gr = C.createLinearGradient(0, 0, 0, 980); gr.addColorStop(0, 'rgba(7,41,58,.85)'); gr.addColorStop(1, 'rgba(7,41,58,0)'); C.fillStyle = gr; C.fillRect(0, 0, W, 980);
  C.fillStyle = CSS.red; C.fillRect(W / 2 - 50, 300, 100, 10);
  drawRich('בדיקת החוזק של הבטון', W / 2, 430, 92, {}); drawRich('מגיעה רק אחרי', W / 2, 545, 92, {});
  drawRich('28 יום', W / 2, 710, 170, { red: ['28', 'יום'] });
  const gb = C.createLinearGradient(0, 1150, 0, H); gb.addColorStop(0, 'rgba(7,41,58,0)'); gb.addColorStop(1, 'rgba(7,41,58,.85)'); C.fillStyle = gb; C.fillRect(0, 1150, W, H - 1150);
  if (LOGO_W) { const lw = 150, lh = lw * LOGO_W.height / LOGO_W.width; C.drawImage(LOGO_W, W / 2 - lw / 2, 1300, lw, lh); }
  C.restore();
}

// ---------- post: depth of field, a soft glow, a cinematic grade ----------
const APERTURE = .0006;
const composer = new EffectComposer(renderer); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 3, aperture: APERTURE, maxblur: .004 }); composer.addPass(bokeh);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .14, .4, 1.4); composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - .5; d.y *= 1.4; float v = smoothstep(.95, .2, length(d));
      c.rgb = mix(c.rgb * vec3(.78, .84, .92), c.rgb, v);                    // a cool vignette
      float l = dot(c.rgb, vec3(.299, .587, .114));
      c.rgb = mix(vec3(l), c.rgb, .9);                                         // concrete tones: a little less colour
      c.rgb += mix(vec3(-.012, -.004, .014), vec3(.016, .008, -.01), l);      // cool shadows, warm light
      c.rgb = (c.rgb - .5) * 1.1 + .5;
      gl_FragColor = c; }`,
}));

// ---------- per-frame ----------
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), mL = new THREE.Matrix4();
const pa = V(0, 0, 0), pb = V(0, 0, 0), sa = V(1, 1, 1), sb = V(1, 1, 1), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
function placeRig(g, from, to, ry, k) { g.position.copy(from).lerp(to, k); g.quaternion.setFromEuler(new THREE.Euler(0, ry, 0)); g.scale.set(1, 1, 1); g.updateMatrix(); }
function robot(t) {
  const on = t >= S4 - .2 && t < S5; parts.forEach(p => p.obj.visible = on); chestLogo.visible = on; if (!on) return;
  const dk = eout(P(t, S4, R0 - S4));
  placeRig(rigs.mixer, V(RX - 16, 0, 1.7), V(RX - 3.6, 0, 1.5), Math.PI, dk);
  placeRig(rigs.pump, V(RX + 16, 0, 1.2), V(RX + 3.6, 0, .9), 0, dk);
  placeRig(rigs.van, V(RX, 0, -16), V(RX, 0, -3.4), hpi, dk);
  mR.spin.rotation.y = t * 1.5;
  const bob = Math.sin(t * 1.3) * .03 * P(t, LOCK, .5);
  const Mr = new THREE.Matrix4().compose(V(RX, bob, 0), Q(0, Math.sin(t * .6) * .03 * P(t, LOCK, .5), 0), V(1, 1, 1));
  for (const p of parts) {
    mA.multiplyMatrices(p.rig.matrix, mL.compose(p.lp, p.lq, p.ls)); mA.decompose(pa, qa, sa);
    mB.multiplyMatrices(Mr, mL.compose(p.rp, p.rq, p.rs)); mB.decompose(pb, qb, sb);
    const k = P(t, p.t0, p.d), e = eio(k);
    p.obj.position.copy(pa).lerp(pb, e); p.obj.position.y += Math.sin(Math.PI * k) * p.arc;
    p.obj.quaternion.copy(qa).slerp(qb, e); p.obj.scale.copy(sa).lerp(sb, e);
  }
  visorM.emissiveIntensity = 3 * P(t, LOCK, .3);
  const lp = V(0, 4.85, 1.03).applyMatrix4(Mr); chestLogo.position.copy(lp); chestLogo.quaternion.setFromRotationMatrix(Mr);
  chestLogo.material.opacity = eout(P(t, K.control - .3, .6));
  redLight.intensity = 40 * P(t, R0 + .5, 1);
}
function pourA(t) {
  mixA.spin.rotation.y = t * .5;
  streamTex.offset.x = -t * .35;
  const f = eout(P(t, 0, S2)); fillA.position.y = .05 + f * .09; moundA.scale.set(.35 + f * .55, .06 + f * .12, .3 + f * .5);
  dropsA.forEach((d, i) => { const ph = (t * .28 + d.ph) % 1; d.m.position.set(tipA.x + d.dx * .3 * ph, tipA.y - .1 - ph * (tipA.y - .15) - ph * ph * .2, tipA.z + .25 + d.dz * .35 * ph + ph * .35); });
  pose(workerA, t, { turn: 0, nod: .35, arms: [[-.5, .1, -.9], [-.6, .15, -.7]] });
}
function skeleton(t) {
  floors.forEach((f, i) => { const t0 = S2 + .15 + i * (K.prob - S2 - .9) / floors.length, k = t >= S4 ? 1 : eout(P(t, t0, .5)); f.scale.y = Math.max(.001, k); f.visible = k > .001; });
  crackTex.userData.draw(P(t, K.prob, .9)); crack.visible = t < S3 + 1 && t > K.prob;
  props.forEach((p, i) => { const k = back(P(t, K.fix + .3 + i * .15, .45)); p.scale.set(1, Math.max(.001, k), 1); p.visible = k > .001 && t < S3 + 1; });
}
function testsC(t) {
  mixC.spin.rotation.y = t * .5; streamTex.offset.x = -t * .35;
  const fk = P(t, S3, K.fresh - S3); barrowFill.position.y = .4 + fk * .14; streamC.visible = fk < 1;
  // slump: the cone lifts, the concrete settles, the cone stands upside down beside it, a rod and a tape measure the drop
  const lift = eio(P(t, K.slump + .45, .6)), settle = eout(P(t, K.slump + .75, .7)), flip = eio(P(t, K.slump + 1.3, .5)), meas = eout(P(t, K.slump + 1.7, .4));
  cone.position.set(CX + flip * .27, .17 + lift * .5 * (1 - flip) + flip * .0, 0); cone.rotation.z = flip * Math.PI;
  if (flip > 0) cone.position.y = lerp(.67, .17, flip);
  slumpC.scale.set(1 + settle * .32, 1 - settle * .3, 1 + settle * .32); slumpC.position.set(CX, .02 + .145 * (1 - settle * .3), 0);
  rod.visible = meas > 0; rod.position.set(CX + .12, .325, 0); rod.scale.set(1, meas, 1);
  const top = .02 + .29 * (1 - settle * .3); tape.visible = meas > .5; tape.scale.y = .325 - top; tape.position.set(CX, (top + .325) / 2, .02);
  // cubes: they fill, then go to the lab van
  cubes.forEach((c, i) => {
    const f = eout(P(t, K.samples + i * .2, .5)), go = eio(P(t, K.lab + .2 + i * .15, .8));
    c.fill.scale.y = Math.max(.01, f); c.fill.position.y = .01 + .075 * f;
    const a = V(CX + .55 + i * .22, .02, .35), b = V(CX + .78 + i * .17, .62, -.8 + i * .0);
    c.g.position.copy(a).lerp(b, go); c.g.position.y += Math.sin(Math.PI * go) * .35;
  });
  pose(engC, t, { nod: .3, look: Math.sin(t * .4) * .2, arms: [[-.75, .12, -1.25], [-.75, .12, -1.25]] });
  pose(workC, t, { nod: .5, arms: [[-.6, .1, -.6], [-.5, .1, -.7]] });
}
function siteE(t) {
  streamTex.offset.x = -t * .35;
  const f = eout(P(t, S5, S6 - S5)); moundE.scale.set(.5 + f * .9, .08 + f * .14, .5 + f * .9);
  pose(workE, t, { nod: .4, arms: [[-.9, .2, -.5], [-.9, .2, -.5]] });
  pose(engE, t, { nod: .3, look: -.2, arms: [[-.75, .12, -1.25], [-.75, .12, -1.25]] });
}

// ---------- the cut ----------
// Real footage and photos carry the story; 3D only where no footage exists (the crack, the tests, the engineer on the roof).
// A shot is a 9:16 crop of its source that moves from [cx, cy, zoom] to [cx, cy, zoom]; a video shot starts at source second `at`.
const SHOTS = [
  { t0: 0, t1: 2.05, vid: 'B', n: 258, at: .3, from: [.5, .44, 1.08], to: [.5, .42, 1.14] },          // mixers and the pump boom
  { t0: 2.05, t1: S2, vid: 'B', n: 258, at: 2.6, from: [.55, .40, 1.3], to: [.55, .39, 1.36] },           // the boom over the frame (cut on the pan)
  { t0: S2, t1: 5.3, img: 'photo_front.jpg', from: [.5, .56, 1.0], to: [.5, .52, 1.08] },              // the frame, from the ground
  { t0: 5.3, t1: 6.45, img: 'photo_top.jpg', from: [.53, .64, 1.12], to: [.53, .42, 1.2] },            // tilt up to the top floor in formwork
  { t0: 6.45, t1: S3, vid: 'C', n: 101, at: 0, from: [.5, .5, 1.0], to: [.52, .46, 1.12] },              // AI 3D: the crack opens in the column (1.2x slow, holds its end)
  { t0: S3, t1: 12.7, vid: 'A', n: 284, at: 1.6, from: [.48, .5, 1], to: [.52, .5, 1.04] },            // formwork and props before the pour
  { t0: 12.7, t1: 15.65, vid: 'F', n: 94, at: 0, from: [.42, .29, 1.6], to: [.44, .28, 1.68] },        // AI 3D: worker and engineer at the truck, fresh concrete (cone kept out of frame)
  { t0: 15.65, t1: K.samples - .12, vid: 'G2', n: 53, at: 0, from: [.55, .24, 1.75], to: [.55, .22, 1.85] },   // AI 3D: the engineer measures the slump and smiles
  { t0: K.samples - .12, t1: K.samples + 2.33, vid: 'D', n: 75, at: 0, from: [.5, .52, 1.0], to: [.5, .5, 1.06] },   // AI 3D: the sample cubes are filled
  { t0: K.samples + 2.33, t1: S4, vid: 'A', n: 284, at: 4.3, from: [.5, .5, 1.04], to: [.48, .5, 1.1] },   // formwork checked before the pour
  { t0: S4, t1: 25.55, vid: 'B', n: 258, at: 5.0, from: [.5, .45, 1.0], to: [.5, .43, 1.06] },           // the pour in progress
  { t0: 25.55, t1: S5, vid: 'E', n: 101, at: 0, from: [.5, .5, 1.0], to: [.5, .48, 1.05] },             // AI 3D: the engineer watches the slab pour
  { t0: S5, t1: 34.7, img: 'villa.webp', from: [.5, .5, 1.0], to: [.5, .45, 1.11] },          // the questions over the real site
  { t0: 34.7, t1: DUR, img: 'photo_street.jpg', from: [.55, .62, 1.15], to: [.56, .64, 1.3] },          // the villa and the crew on the roof
];
const bxC = barrow.position.x, bzC = barrow.position.z;
const CAMS = {
  crack: [[6.45, S([CRACK.x, CRACK.y, CRACK.z], 3.4, .42, 930, 22, 5)], [S3, S([CRACK.x, CRACK.y, CRACK.z], 3.4, .45, 930, 12, 5)]],
  tests: [
    [12.7, S([CX - .2, 1.0, -.7], 3.4, .4, 900, 30, 14)],
    [K.fresh - .12, S([CX - .1, 1.0, -.6], 3.4, .42, 900, 22, 14)],
    [K.fresh - .12, S([bxC - .2, .95, bzC + .4], 2.3, .4, 640, 40, 16)],
    [K.slump - .12, S([bxC - .2, .95, bzC + .4], 2.3, .42, 640, 30, 16)],
    [K.slump - .12, S([CX + .1, .2, 0], .72, .5, 620, 12, 16)],
    [K.samples - .12, S([CX + .1, .2, 0], .72, .52, 620, 4, 16)],
    [K.samples - .12, S([CX + .85, .25, -.15], 1.1, .45, 620, -18, 24)],
    [K.ensure - .12, S([CX + .95, .3, -.3], 1.3, .45, 620, -24, 22)],
    [K.ensure - .12, S([CX - .2, 1.0, -.1], 2.6, .44, 620, 40, 10)],
    [S4, S([CX - .2, 1.0, -.1], 2.6, .42, 620, 48, 10)],
  ],
  roof: [[25.55, S([BX - .3, deckY + .9, BZ + .8], 2.5, .3, 1170, -30, 16)], [S5, S([BX - .3, deckY + .9, BZ + .8], 2.5, .3, 1170, -42, 17)]],
  villa: [[S5, S([BX + 1.5, 5.5, BZ + 3], 11.5, .5, 980, 30, 3)], [K.ask, S([BX + 1.5, 5.5, BZ + 3], 11.5, .52, 980, 24, 4)]],
};
const PHOTOS = {}, frames = new Map();
const frame = src => { if (!frames.has(src)) { frames.set(src, loadImg(src)); if (frames.size > 8) frames.delete(frames.keys().next().value); } return frames.get(src); };
// one grade for footage and photos: natural colour, controlled contrast, the same cool vignette as the 3D pass
async function drawPlate(t, s, blur) {
  const img = s.vid ? await frame(`/plates/${s.vid}/${String(clamp(Math.round((s.at + t - s.t0) * 30), 0, s.n - 1) + 1).padStart(4, '0')}.jpg`) : PHOTOS[s.img];
  const sw = img.width, sh = img.height, k = clamp((t - s.t0) / (s.t1 - s.t0));
  const [cx, cy, z] = s.from.map((v, i) => lerp(v, s.to[i], k));
  let cw, ch; if (sw / sh > W / H) { ch = sh; cw = sh * W / H; } else { cw = sw; ch = sw * H / W; }
  cw /= z; ch /= z;
  const x = clamp(cx * sw - cw / 2, 0, sw - cw), y = clamp(cy * sh - ch / 2, 0, sh - ch);
  PL.save(); PL.imageSmoothingEnabled = true; PL.imageSmoothingQuality = 'high';
  PL.filter = `saturate(.84) contrast(1.08) brightness(.97)${blur > 0 ? ` blur(${blur.toFixed(1)}px)` : ''}`;
  PL.drawImage(img, x, y, cw, ch, 0, 0, W, H); PL.filter = 'none';
  const g = PL.createRadialGradient(W / 2, H / 2, H * .28, W / 2, H / 2, H * .78);
  g.addColorStop(0, 'rgba(16,34,48,0)'); g.addColorStop(1, 'rgba(16,34,48,.38)'); PL.fillStyle = g; PL.fillRect(0, 0, W, H);
  PL.restore();
}

async function renderAt(t) {
  C.clearRect(0, 0, W, H); PL.clearRect(0, 0, W, H); renderer.domElement.style.filter = '';
  const shot = SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
  const blur = P(t, S6 + .05, .7) * 10;
  if (!shot.three) await drawPlate(t, shot, blur);
  else {
    skeleton(t); pourA(t); testsC(t); siteE(t);
    redLight.intensity = 0; keyLight.intensity = 0; scene.environmentIntensity = .45; bloom.strength = .14;
    for (const o of [pumpE, boomE.base, streamE, moundE, workE.g, engE.g]) o.visible = shot.three === 'roof' || shot.three === 'villa';
    const cam = camPath(t, CAMS[shot.three]), d = drift(t, .6);
    camera.position.copy(cam.p).add(d); camera.lookAt(cam.l); camera.fov = cam.fov; camera.updateProjectionMatrix();
    sun.position.copy(cam.l).add(V(-7, 9, 6)); sun.target.position.copy(cam.l); sun.target.updateMatrixWorld();
    rim.position.copy(cam.l).add(V(6, 5, -8)); rim.target.position.copy(cam.l); rim.target.updateMatrixWorld();
    bokeh.uniforms.focus.value = camera.position.distanceTo(cam.l);
    bokeh.uniforms.aperture.value = APERTURE;
    composer.render();
    if (shot.three === 'crack') crackMark(t);
    if (blur > 0) renderer.domElement.style.filter = `blur(${blur.toFixed(1)}px)`;
  }
  // the graphics follow the voice, not the shots
  title(t, .55, K.n28 - .2, [{ text: 'בדיקת החוזק של הבטון', size: 84 }], 300);
  big28(t);
  if (t >= S2 && t < S3) {
    title(t, S2 + .1, K.prob - .25, [{ text: 'עד אז, השלד כבר מתקדם', size: 80 }], 290);
    title(t, K.prob - .1, S3, [{ text: 'אם מתגלה בעיה', size: 92 }, { text: 'התיקון מורכב ויקר יותר', size: 74, red: ['ויקר'], at: K.fix }], 290);
    timeline(t);
  }
  if (t >= S3 && t < S4) {
    title(t, S3 + .05, K.fresh - .1, [{ text: 'הבדיקות החשובות', size: 88 }, { text: 'מתחילות לפני שהבטון נשפך', size: 72, red: ['לפני'], at: K.before - .1 }], 290);
    checklist(t);
  }
  if (t >= S4 && t < S5) {
    title(t, S4 + .05, K.control - .3, [{ text: 'בקבוצת קורקוס', size: 96 }], 290);
    title(t, K.control - .15, S5, [{ text: 'בקרה מקצועית', size: 92, red: ['בקרה'] }, { text: 'לאורך כל הדרך', size: 76 }], 290);
  }
  if (t >= S5 && t < S6) {
    questions(t);
    title(t, K.wait - .1, S6 + .2, [{ text: 'לא מחכים לגלות בעיות', size: 84 }, { text: 'מונעים אותן בזמן', size: 84, red: ['בזמן'], at: K.prevent }], 290);
  }
  if (t < .6) cover(t);
  captions(t);
  closing(t);
}
window.renderAt = renderAt;

// ---------- boot ----------
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
await document.fonts.load('700 40px Almoni'); await document.fonts.load('400 40px Almoni');
LOGO = await loadImg('/assets/logo-white.png'); LOGO_W = LOGO;
plateTex.userData.draw(await loadImg('villa.webp'));
for (const f of ['photo_front.jpg', 'photo_top.jpg', 'photo_street.jpg']) PHOTOS[f] = await loadImg('/media/' + f);
PHOTOS['villa.webp'] = await loadImg('villa.webp');
brandTex.userData.draw(); tabTex.userData.draw(); drumTex;
chestLogo.material.map = texCanvas(512, 512, (g, w, h) => {
  g.fillStyle = CSS.night; rrect(g, 0, 0, w, h, 90); g.fill(); g.strokeStyle = CSS.red; g.lineWidth = 18; rrect(g, 9, 9, w - 18, h - 18, 82); g.stroke();
  if (LOGO) { const lh = 380, lw = lh * LOGO.width / LOGO.height; g.drawImage(LOGO, w / 2 - lw / 2, 66, lw, lh); }
}); chestLogo.material.needsUpdate = true;
window.READY = true;
