// "מה קבלן רשום אומר": a 3D reel for Kurkoos Group, rendered frame by frame (window.renderAt(t)).
// Timing comes from timing.json (the voiceover's words at 1.12x). Nothing here runs on its own clock.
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
const endOf = (seq, after = 0) => { const i0 = WORDS.findIndex(w => w.s >= after - 1e-3); const i = idxSeq(seq, i0); return WORDS[i + seq.split(' ').length - 1].e; };

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, d) => clamp((t - a) / d);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eout = x => 1 - Math.pow(1 - x, 3);
const back = x => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const lerp = (a, b, k) => a + (b - a) * k;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- the scene times ----------
const S2 = at('קבלן רשום') - .12, S3 = at('איך בודקים') - .12, S4 = at('אבל זו') - .12, S5 = at('בקבוצת קורקוס') - .12,
      S6 = at('רוצים לדעת') - .12, VO_END = T.vo_end;
const K = {
  build: at('מתכננים'), plot: at('יש בדיקה'), sign: at('שחותמים'),
  title2: at('תואר'), book: at('בפנקס'), anaf: at('והענף'), sivug: at('והסיווג'), scope: at('להיקף'),
  ask: at('מבקשים'), enter: at('נכנסים'), search: at('ומחפשים'), num2: at('מספר', at('לפי')), name: at('שם', at('לפי')),
  check3: at('כך תוכלו'), before: at('עוד לפני'),
  start: at('ההתחלה'), does: at('מבצע'), ins: at('ביטוחים'), sup: at('מפקח'), war: at('האחריות'),
  exec: at('הביצוע', S5), supv: at('והפיקוח', S5), outsource: at('להעביר'),
  eight: at('שמונה'), guide: at('המדריך'), site: at('באתר'),
};
window.TIMES = { S2, S3, S4, S5, S6, VO_END, DUR, ...K };

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const ov = document.createElement('canvas'); ov.width = W; ov.height = H; document.body.appendChild(ov);
const C = ov.getContext('2d');

const scene = new THREE.Scene();
const sky = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#7fa9c0'); gr.addColorStop(.45, '#cfe0e8'); gr.addColorStop(.62, '#f3ece0'); gr.addColorStop(1, '#efe6d6');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
scene.background = sky;
scene.fog = new THREE.Fog(0xeee7da, 28, 95);
const camera = new THREE.PerspectiveCamera(38, W / H, .03, 400);

const hemi = new THREE.HemisphereLight(0xe6f0f5, 0xb7a487, .8); scene.add(hemi);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .4; }
const sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 4;
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: .5, far: 60 });
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0x9cc3e0, .9); scene.add(rim, rim.target);

// ---------- materials and helpers ----------
const MATS = [];
function M(color, o = {}) {
  const { keep, ...rest } = o;
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: .62, metalness: 0, ...rest });
  m.userData.base = m.color.clone(); m.userData.keep = !!keep; MATS.push(m); return m;
}
function mesh(geo, mat, parent, pos, rot, scl) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
  if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scl) m.scale.set(...scl);
  (parent || scene).add(m); return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function texCanvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.direction = 'rtl';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData.draw = (...a) => { g.clearRect(0, 0, w, h); draw(g, w, h, ...a); t.needsUpdate = true; };
  t.userData.draw(); return t;
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function texMat(tex, o = {}) { const m = M(0xffffff, { map: tex, roughness: .75, ...o }); return m; }

// ---------- characters ----------
function makeChar(o) {
  const g = new THREE.Group(); scene.add(g);
  const skin = M(o.skin ?? 0xe8b48f, { roughness: .48, sheen: .35, sheenColor: new THREE.Color(0xffb6a0), sheenRoughness: .5 }), shirt = M(o.shirt, { sheen: .6, sheenRoughness: .8, sheenColor: new THREE.Color(0xffffff) }), pants = M(o.pants ?? 0x2e3a48, { sheen: .5, sheenRoughness: .8, sheenColor: new THREE.Color(0xc8d4e0) }), shoe = M(0x2b2520, { roughness: .4, clearcoat: .4 });
  const hairM = M(o.hair ?? 0x3a2618, { roughness: .7 });
  const legs = [];
  for (const s of [-1, 1]) {
    const L = new THREE.Group(); L.position.set(.11 * s, .8, 0); g.add(L);
    mesh(new THREE.CapsuleGeometry(.088, .58, 6, 14), pants, L, [0, -.36, 0]);
    mesh(new THREE.SphereGeometry(.1, 18, 12), shoe, L, [0, -.74, .05], null, [1, .62, 1.55]);
    legs.push(L);
  }
  const body = new THREE.Group(); body.position.y = .8; g.add(body);
  const torso = mesh(new THREE.CapsuleGeometry(.25, .4, 10, 24), shirt, body, [0, .37, 0], null, [1, 1, .8]);
  if (o.collar) mesh(new THREE.TorusGeometry(.1, .025, 8, 20), shirt, body, [0, .68, .02], [Math.PI / 2, 0, 0]);
  mesh(new THREE.CylinderGeometry(.07, .08, .14, 14), skin, body, [0, .72, 0]);
  const head = new THREE.Group(); head.position.set(0, 1.03, 0); body.add(head);
  mesh(new THREE.SphereGeometry(.3, 48, 32), skin, head, [0, 0, 0], null, [1, 1.05, .97]);
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(.06, 14, 10), skin, head, [.29 * s, -.01, 0], null, [.55, 1, 1]);
  mesh(new THREE.SphereGeometry(.052, 18, 12), skin, head, [0, -.045, .29], null, [1, .9, 1]);
  const white = M(0xffffff, { roughness: .12, clearcoat: 1, clearcoatRoughness: .05 }), iris = M(o.eye ?? 0x4a3221, { roughness: .2, clearcoat: 1, clearcoatRoughness: .05 }), pupil = M(0x0a0a0a, { roughness: .1, clearcoat: 1 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(.112 * s, .05, .238); head.add(e);
    mesh(new THREE.SphereGeometry(.078, 24, 18), white, e, [0, 0, 0], null, [1, 1.18, .62]);
    mesh(new THREE.SphereGeometry(.044, 20, 14), iris, e, [0, -.004, .036], null, [1, 1.1, .5]);
    mesh(new THREE.SphereGeometry(.025, 16, 12), pupil, e, [0, -.004, .052], null, [1, 1, .4]);
    const sh = mesh(new THREE.SphereGeometry(.012, 8, 8), shine, e, [.016 * s * -1 + .006, .02, .064]); sh.castShadow = false;
    eyes.push(e);
  }
  const brows = [];
  for (const s of [-1, 1]) brows.push(mesh(new THREE.CapsuleGeometry(.015, .075, 4, 8), hairM, head, [.115 * s, .165, .262], [0, 0, Math.PI / 2 - .14 * s]));
  const mouth = mesh(new THREE.TorusGeometry(.058, .012, 8, 24, Math.PI * .8), M(0x5a1f1f), head, [0, -.128, .262], [0, 0, Math.PI * 1.1], [1, 1, .35]);
  const cheek = M(0xf2908a, { transparent: true, opacity: .32, roughness: .9 });
  for (const s of [-1, 1]) { const c = mesh(new THREE.SphereGeometry(.05, 14, 10), cheek, head, [.165 * s, -.085, .225], null, [1, .7, .35]); c.castShadow = false; }
  // hair
  if (o.style === 'long') {
    mesh(new THREE.SphereGeometry(.318, 40, 24, 0, Math.PI * 2, 0, Math.PI * .56), hairM, head, [0, .02, -.01], [-.32, 0, 0]);
    mesh(new THREE.SphereGeometry(.2, 24, 18), hairM, head, [0, -.08, -.2], null, [1.35, 1.25, .8]);
    mesh(new THREE.CapsuleGeometry(.085, .3, 6, 14), hairM, head, [0, -.33, -.24], [.25, 0, 0]);
    for (const s of [-1, 1]) mesh(new THREE.CapsuleGeometry(.07, .22, 6, 12), hairM, head, [.25 * s, -.1, -.05], [0, 0, .15 * s]);
  } else if (o.style !== 'none') {
    mesh(new THREE.SphereGeometry(.314, 40, 24, 0, Math.PI * 2, 0, Math.PI * .42), hairM, head, [0, .02, -.02], [-.42, 0, 0]);
    mesh(new THREE.SphereGeometry(.24, 24, 18), hairM, head, [0, .02, -.14], null, [1.2, 1.05, .9]);
  }
  if (o.moustache) mesh(new THREE.CapsuleGeometry(.022, .1, 4, 10), hairM, head, [0, -.095, .285], [0, 0, Math.PI / 2]);
  if (o.helmet) {
    const hm = M(o.helmet, { roughness: .35 });
    mesh(new THREE.SphereGeometry(.335, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), hm, head, [0, .06, -.01], [-.12, 0, 0]);
    mesh(new THREE.CylinderGeometry(.38, .38, .025, 36), hm, head, [0, .06, .03], [-.12, 0, 0], [1, 1, 1.1]);
  }
  if (o.vest) {
    const vm = M(0xf2692a, { roughness: .55 }), strip = M(0xe8eef0, { roughness: .2, metalness: .1 });
    mesh(new THREE.CapsuleGeometry(.262, .3, 8, 24), vm, body, [0, .36, 0], null, [1, 1, .82]);
    for (const y of [.26, .44]) mesh(new THREE.TorusGeometry(.26, .018, 6, 32), strip, body, [0, y, 0], [Math.PI / 2, 0, 0], [1, .82, 1]);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const A = new THREE.Group(); A.position.set(.3 * s, .64, 0); body.add(A);
    mesh(new THREE.SphereGeometry(.085, 14, 10), o.vest ? M(0xf2692a) : shirt, A, [0, 0, 0]);
    mesh(new THREE.CapsuleGeometry(.07, .42, 6, 14), o.sleeve ?? shirt, A, [0, -.26, 0]);
    const hand = new THREE.Group(); hand.position.set(0, -.56, 0); A.add(hand);
    mesh(new THREE.SphereGeometry(.075, 16, 12), skin, hand, [0, 0, 0], null, [1, 1.1, .9]);
    A.userData.rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, .1 * s));
    A.quaternion.copy(A.userData.rest);
    arms.push({ A, hand });
  }
  return { g, body, head, eyes, brows, mouth, arms, legs, torso, phase: o.phase ?? 0 };
}
// arm 0 is the character's right hand (local -x), arm 1 the left
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), DOWN = V(0, -1, 0);
function reach(ch, side, worldTarget, k) {
  const { A } = ch.arms[side];
  if (k <= 0) { A.quaternion.copy(A.userData.rest); return; }
  ch.g.updateMatrixWorld(true);
  const tl = ch.body.worldToLocal(worldTarget.clone()).sub(A.position).normalize();
  _q.setFromUnitVectors(DOWN, tl); A.quaternion.copy(A.userData.rest).slerp(_q, clamp(k));
}
function idle(ch, t, o = {}) {
  const p = ch.phase;
  ch.body.scale.y = 1 + .012 * Math.sin(t * 2.2 + p);
  ch.body.rotation.z = .015 * Math.sin(t * .9 + p);
  ch.head.rotation.set(.04 * Math.sin(t * .8 + p) + (o.nod ?? 0), (o.look ?? 0) + .06 * Math.sin(t * .55 + p * 2), .03 * Math.sin(t * .7 + p));
  const bt = (t + p * 1.7) % 3.4, bl = bt < .14 ? Math.abs(Math.cos(bt / .14 * Math.PI)) : 1;
  for (const e of ch.eyes) e.scale.y = Math.max(.08, bl);
  const sm = o.smile ?? 1; ch.mouth.scale.set(1, sm, .35);
  for (const b of ch.brows) b.position.y = .165 + (o.brow ?? 0);
}
function walk(ch, t, speed) {
  const a = Math.sin(t * 8) * .5 * speed;
  ch.legs[0].rotation.x = a; ch.legs[1].rotation.x = -a;
  ch.body.position.y = .8 + Math.abs(Math.cos(t * 8)) * .03 * speed;
}

// ---------- ground ----------
mesh(new THREE.PlaneGeometry(500, 500), M(0xc4c8a2, { roughness: .95 }), scene, [0, 0, 0], [-Math.PI / 2, 0, 0]);

// ===== SET A: the plot and the meeting table (origin) =====
const plot = mesh(new THREE.PlaneGeometry(9, 7), M(0xd8c39b, { roughness: 1 }), scene, [0, .005, -7.5], [-Math.PI / 2, 0, 0]);
const stakes = new THREE.Group(); scene.add(stakes);
const stakeM = M(0xb08a5a), ropeM = M(RED, { roughness: .5 });
const corners = [[-4.5, -4], [4.5, -4], [4.5, -11], [-4.5, -11]];
for (const [x, z] of corners) mesh(new THREE.CylinderGeometry(.04, .03, .7, 8), stakeM, stakes, [x, .35, z]);
for (let i = 0; i < 4; i++) {
  const [x1, z1] = corners[i], [x2, z2] = corners[(i + 1) % 4]; const len = Math.hypot(x2 - x1, z2 - z1);
  mesh(new THREE.CylinderGeometry(.012, .012, len, 6), ropeM, stakes, [(x1 + x2) / 2, .55, (z1 + z2) / 2], [0, -Math.atan2(z2 - z1, x2 - x1), Math.PI / 2]);
}
// trees around the plot
const trunkM = M(0x7a5a3e), leafM = M(0x7f9c6b, { roughness: .85 }), leafM2 = M(0x93ad78, { roughness: .85 });
for (const [x, z, s] of [[-6.5, -6, 1.1], [6.8, -9, 1.3], [-7.2, -11.5, 1.4], [7.5, -4.5, .9], [-9, -3, 1.2], [9.5, -12, 1.5]]) {
  mesh(new THREE.CylinderGeometry(.09 * s, .13 * s, 1.6 * s, 10), trunkM, scene, [x, .8 * s, z]);
  mesh(new THREE.SphereGeometry(.9 * s, 24, 18), (x + z) % 2 ? leafM : leafM2, scene, [x, 2.1 * s, z], null, [1, .9, 1]);
  mesh(new THREE.SphereGeometry(.6 * s, 20, 14), leafM2, scene, [x + .4 * s, 2.6 * s, z + .2], null, [1, .9, 1]);
}
// villa (rises at the end)
const villa = new THREE.Group(); villa.position.set(0, 0, -7.6); scene.add(villa);
{
  const wallM = M(0xf2efe8, { roughness: .8 }), woodM = M(0xa8784c, { roughness: .7 }), glassM = M(0x2f4f60, { roughness: .08, metalness: .4 }),
        roofM = M(0xe2ddd3), stoneM = M(0xcfc6b6);
  mesh(box(6.4, .25, 5), stoneM, villa, [0, .125, 0]);
  mesh(box(6, 3, 4.4), wallM, villa, [0, 1.75, 0]);
  mesh(box(4.4, 2.7, 4), wallM, villa, [-.7, 4.6, -.2]);
  mesh(box(1.8, 2.7, .12), woodM, villa, [1.6, 4.6, 1.85]);
  mesh(box(6.6, .18, 4.9), roofM, villa, [0, 3.3, .1]);
  mesh(box(4.9, .18, 4.5), roofM, villa, [-.7, 6.0, -.1]);
  mesh(box(3.2, 2.1, .06), glassM, villa, [-1.1, 1.45, 2.22]);
  mesh(box(1.1, 2.3, .06), glassM, villa, [1.9, 1.4, 2.22]);
  mesh(box(2.4, 1.6, .06), glassM, villa, [-1.2, 4.6, 1.82]);
  for (const x of [-2.75, .55]) mesh(box(.08, 2.1, .1), woodM, villa, [x, 1.45, 2.26]);
  mesh(box(3, .05, 1.6), M(0x6fb3c9, { roughness: .1, metalness: .1 }), villa, [1.2, .27, 3.4]);
}
villa.scale.set(1, 0, 1); villa.visible = false;
// table, blueprints, contract, pen
const table = new THREE.Group(); scene.add(table);
const tableTop = M(0xd9c3a0, { roughness: .55 }), tableLeg = M(0x5b4a3a);
mesh(box(2.4, .07, 1.3), tableTop, table, [0, .94, 0]);
for (const [x, z] of [[-1.1, -.55], [1.1, -.55], [-1.1, .55], [1.1, .55]]) mesh(box(.07, .94, .07), tableLeg, table, [x, .47, z]);
const bpTex = texCanvas(512, 384, (g, w, h) => {
  g.fillStyle = '#1d5a78'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1;
  for (let x = 0; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.strokeStyle = '#e9f3f8'; g.lineWidth = 5; g.strokeRect(70, 60, 360, 250);
  g.lineWidth = 3; g.beginPath(); g.moveTo(250, 60); g.lineTo(250, 200); g.moveTo(70, 200); g.lineTo(330, 200); g.moveTo(330, 200); g.lineTo(330, 310); g.stroke();
  g.beginPath(); g.arc(250, 200, 50, Math.PI, Math.PI * 1.5); g.stroke();
});
mesh(new THREE.PlaneGeometry(.95, .7), texMat(bpTex), table, [-.45, .978, -.1], [-Math.PI / 2, 0, .18]);
mesh(new THREE.PlaneGeometry(.95, .7), texMat(bpTex), table, [.1, .976, -.3], [-Math.PI / 2, 0, -.12]);
const contractTex = texCanvas(300, 420, (g, w, h) => {
  g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1b2d38'; g.font = '700 34px Almoni'; g.textAlign = 'center'; g.fillText('חוזה', w / 2, 52);
  g.fillStyle = '#c9cdd1'; for (let y = 82; y < 320; y += 20) g.fillRect(30 + (y % 3) * 6, y, w - 60 - (y % 5) * 10, 7);
  g.strokeStyle = '#1b2d38'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 380); g.lineTo(170, 380); g.stroke();
});
const contract = mesh(new THREE.PlaneGeometry(.3, .42), texMat(contractTex), scene, [.42, .978, .2], [-Math.PI / 2, 0, .35]);
const penM = M(RED, { roughness: .3, keep: true }), penTip = M(0xd8dde0, { roughness: .2, metalness: .8, keep: true });
const pen = new THREE.Group();
mesh(new THREE.CylinderGeometry(.012, .012, .15, 12), penM, pen, [0, 0, 0]);
mesh(new THREE.ConeGeometry(.012, .03, 12), penTip, pen, [0, -.09, 0], [Math.PI, 0, 0]);
mesh(box(.004, .06, .01), penTip, pen, [.012, .04, 0]);
const penGlow = new THREE.PointLight(0xff4a4a, 0, .8); pen.add(penGlow);
// the couple and the contractor
const woman = makeChar({ shirt: 0x2f7d8c, pants: 0x3c4a5a, hair: 0x4a2a1a, style: 'long', skin: 0xeab892, phase: .7, eye: 0x3d6b4a });
const man = makeChar({ shirt: 0xe9e4da, pants: 0x34495e, hair: 0x2d2018, style: 'short', skin: 0xd9a27c, phase: 2.1 });
const contractor = makeChar({ shirt: 0x9cc0d6, collar: true, pants: 0x3b3b44, hair: 0x6b6258, style: 'short', moustache: true, skin: 0xe0a882, phase: 1.3 });
const folder = mesh(box(.04, .32, .24), M(TEAL), contractor.arms[1].hand, [0, -.08, 0]);
const phone = new THREE.Group();
const phoneBody = mesh(box(.112, .2, .012), M(0x1a1f24, { roughness: .3, metalness: .4 }), phone);
const phoneTex = texCanvas(720, 1280, () => {});
const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(.1, .1778), new THREE.MeshBasicMaterial({ map: phoneTex, toneMapped: false }));
phoneScreen.position.z = .0065; phone.add(phoneScreen);
const noteTex = texCanvas(300, 170, (g, w, h) => {
  g.fillStyle = '#fffdf3'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b2d38'; g.textAlign = 'center';
  g.font = '700 34px Almoni'; g.fillText('מספר רישום', w / 2, 62); for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w / 2 + (i - 2.5) * 34, 118, 9, 0, Math.PI * 2); g.fill(); }
});
const note = mesh(new THREE.PlaneGeometry(.15, .085), texMat(noteTex, { side: THREE.DoubleSide }), scene);

// ===== SET B: the office wall (x = 40) =====
const BX = 40;
mesh(new THREE.PlaneGeometry(16, 8), M(0xb58c66, { roughness: .7 }), scene, [BX, .01, 1.5], [-Math.PI / 2, 0, 0]);
const wallM = M(0xeee7db, { roughness: .9 }), wainM = M(0xd9cfbf, { roughness: .8 });
const wallL = new THREE.Group(), wallR = new THREE.Group(); scene.add(wallL, wallR);
mesh(box(8, 6, .2), wallM, wallL, [-4, 3, 0]); mesh(box(8, 1, .05), wainM, wallL, [-4, .5, .12]);
mesh(box(8, 6, .2), wallM, wallR, [4, 3, 0]); mesh(box(8, 1, .05), wainM, wallR, [4, .5, .12]);
wallL.position.set(BX, 0, -2); wallR.position.set(BX, 0, -2);
const certTex = texCanvas(560, 720, (g, w, h) => {
  g.fillStyle = '#fbf7ec'; g.fillRect(0, 0, w, h);
  g.strokeStyle = CSS.teal; g.lineWidth = 10; g.strokeRect(22, 22, w - 44, h - 44); g.lineWidth = 2; g.strokeRect(40, 40, w - 80, h - 80);
  g.fillStyle = CSS.night; g.textAlign = 'center'; g.font = '700 64px Almoni'; g.fillText('תעודת רישום', w / 2, 150);
  g.font = '400 40px Almoni'; g.fillText('פנקס הקבלנים', w / 2, 215);
  g.fillStyle = '#c8c3b6'; for (let y = 290; y < 520; y += 34) g.fillRect(90, y, w - 180, 10);
  g.strokeStyle = CSS.night; g.lineWidth = 2; g.beginPath(); g.moveTo(90, 620); g.lineTo(250, 620); g.moveTo(310, 620); g.lineTo(470, 620); g.stroke();
});
const cert = new THREE.Group(); cert.position.set(BX - .6, 2.05, -1.86); scene.add(cert);
mesh(box(1.25, 1.6, .06), M(0x3a2b20, { roughness: .4 }), cert, [0, 0, 0]);
const certFace = mesh(new THREE.PlaneGeometry(1.1, 1.42), texMat(certTex), cert, [0, 0, .035]);
// the ≠ sign
const neq = new THREE.Group(); neq.position.set(BX - 1.3, 2.4, -1.45); scene.add(neq);
const neqM = M(RED, { roughness: .35 });
mesh(box(.5, .09, .09), neqM, neq, [0, .1, 0]); mesh(box(.5, .09, .09), neqM, neq, [0, -.1, 0]);
mesh(box(.09, .62, .09), neqM, neq, [0, 0, .02], [0, 0, -.5]);
// the book
const book = new THREE.Group(); book.position.set(BX - .6, 1.95, -1.3); scene.add(book);
const coverM = M(TEAL, { roughness: .5 }), pageM = M(0xf8f4ea, { roughness: .9 });
const coverL = new THREE.Group(), coverR = new THREE.Group(); book.add(coverL, coverR);
mesh(box(.42, .58, .025), coverL === coverL ? coverM : coverM, coverL, [-.21, 0, 0]);
mesh(box(.42, .58, .025), coverM, coverR, [.21, 0, 0]);
mesh(box(.4, .55, .05), pageM, coverL, [-.2, 0, .035]); mesh(box(.4, .55, .05), pageM, coverR, [.2, 0, .035]);
function ledgerTex(side) {
  return texCanvas(400, 550, (g, w, h) => {
    g.fillStyle = '#fbf8f0'; g.fillRect(0, 0, w, h);
    g.fillStyle = CSS.night; g.textAlign = 'center'; g.font = '700 34px Almoni';
    g.fillText(side ? 'פנקס הקבלנים' : 'רישום וסיווג', w / 2, 52);
    g.fillStyle = CSS.red; g.fillRect(w / 2 - 30, 66, 60, 5);
    g.font = '700 22px Almoni'; g.fillStyle = CSS.teal; g.textAlign = 'right';
    g.fillText('קבלן', w - 24, 106); g.fillText('ענף', w - 200, 106); g.fillText('סיווג', w - 300, 106);
    g.fillStyle = '#d9d3c4'; g.fillRect(20, 116, w - 40, 2);
    for (let r = 0; r < 9; r++) {
      const y = 140 + r * 44;
      g.fillStyle = '#c9c3b5'; g.fillRect(w - 170, y, 146 - (r * 37 % 50), 9); g.fillRect(w - 260, y, 50, 9); g.fillRect(w - 350, y, 40, 9);
      g.fillStyle = '#ebe6da'; g.fillRect(20, y + 22, w - 40, 1.5);
    }
  });
}
mesh(new THREE.PlaneGeometry(.38, .53), texMat(ledgerTex(0)), coverL, [-.2, 0, .062]);
mesh(new THREE.PlaneGeometry(.38, .53), texMat(ledgerTex(1)), coverR, [.2, 0, .062]);
const flipTex = ledgerTex(1);
const flips = []; for (let i = 0; i < 4; i++) { const f = new THREE.Group(); book.add(f); mesh(new THREE.PlaneGeometry(.38, .53), texMat(flipTex, { side: THREE.DoubleSide }), f, [.2, 0, .066]); flips.push(f); }
// tags ענף / סיווג
function tagTex(text) {
  return texCanvas(400, 160, (g, w, h, glow = 0) => {
    rrect(g, 6, 6, w - 12, h - 12, 70); g.fillStyle = glow ? CSS.red : CSS.teal; g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 92px Almoni'; g.fillText(text, w / 2, h / 2 + 32);
  });
}
const tagA = mesh(new THREE.PlaneGeometry(.55, .22), texMat(tagTex('ענף'), { transparent: true, keep: true }), scene);
const tagS = mesh(new THREE.PlaneGeometry(.55, .22), texMat(tagTex('סיווג'), { transparent: true, keep: true }), scene);
// the model house
const house = new THREE.Group(); house.position.set(BX + 1.35, 0, -1.35); scene.add(house);
mesh(box(.8, 1, .8), M(0xe7dfd2), house, [0, .5, 0]);
const hWall = M(0xfaf7f1), hGlass = M(0x2f4f60, { roughness: .1, metalness: .4 });
mesh(box(.7, .3, .5), hWall, house, [0, 1.15, 0]); mesh(box(.3, .16, .01), hGlass, house, [-.1, 1.14, .255]);
const floor2 = new THREE.Group(); floor2.position.y = 1.3; house.add(floor2);
mesh(box(.55, .26, .45), hWall, floor2, [-.06, .13, -.02]); mesh(box(.25, .14, .01), hGlass, floor2, [-.1, .13, .205]);
mesh(box(.62, .03, .5), M(0xd7d1c6), floor2, [-.06, .275, -.02]);
const frame = new THREE.LineSegments(new THREE.EdgesGeometry(box(1.15, 1.15, .7)), new THREE.LineBasicMaterial({ color: RED, transparent: true }));
frame.position.set(BX + 1.35, 1.38, -1.35); scene.add(frame);
const contractor2 = makeChar({ shirt: 0x9cc0d6, collar: true, pants: 0x3b3b44, hair: 0x6b6258, style: 'short', moustache: true, skin: 0xe0a882, phase: 1.3 });
contractor2.g.position.set(BX - 1.55, 0, 1.1); contractor2.g.rotation.y = Math.PI - .35;
mesh(box(.04, .32, .24), M(TEAL), contractor2.arms[1].hand, [0, -.08, 0]);

// ===== SET D: the construction site, behind the office wall =====
const DZ = -15;
const site = new THREE.Group(); site.position.set(BX, 0, DZ); scene.add(site);
mesh(new THREE.PlaneGeometry(30, 22), M(0xcdb48e, { roughness: 1 }), site, [0, .012, 2], [-Math.PI / 2, 0, 0]);
{
  const conc = M(0xbfbcb5, { roughness: .9 }), rebar = M(0x8a4b2a, { roughness: .6, metalness: .3 });
  for (const lvl of [0, 1]) {
    for (const x of [-2.6, -.9, .9, 2.6]) for (const z of [-2.2, 0, 2.2]) mesh(box(.3, 3.1, .3), conc, site, [x, lvl * 3.2 + 1.55, z]);
    mesh(box(5.8, .25, 5), conc, site, [0, lvl * 3.2 + 3.2, 0]);
  }
  for (let x = -2.6; x <= 2.61; x += .29) mesh(box(.035, .035, 5), rebar, site, [x, 6.4 + .17, 0]);
  for (let z = -2.4; z <= 2.41; z += .3) mesh(box(5.6, .035, .035), rebar, site, [0, 6.4 + .21, z]);
  const tube = M(0x9aa3a8, { roughness: .4, metalness: .6 }), plank = M(0xb48a5a);
  for (const x of [-2.9, -1, 1, 2.9]) for (const z of [2.75, 3.55]) mesh(new THREE.CylinderGeometry(.035, .035, 6.6, 8), tube, site, [x, 3.3, z]);
  for (const y of [1.6, 3.2, 4.8, 6.4]) for (const z of [2.75, 3.55]) mesh(new THREE.CylinderGeometry(.03, .03, 5.8, 8), tube, site, [0, y + .4, z], [0, 0, Math.PI / 2]);
  mesh(box(5.9, .06, .8), plank, site, [0, 3.2, 3.15]);
}
const workers = [0, 1].map(i => makeChar({ shirt: 0x105572, pants: 0x3a3f46, style: 'none', helmet: 0xf7f8fa, skin: i ? 0xc98f6a : 0xe2ad86, phase: i * 1.9 }));
const hammers = workers.map(w => mesh(box(.04, .22, .04), M(0x6b4a2a), w.arms[0].hand, [0, -.08, .05]));
const supervisor = makeChar({ shirt: 0xe9eef0, pants: 0x34495e, style: 'none', helmet: 0xf7f8fa, vest: true, skin: 0xe3ae8a, phase: .4 });
const clipboard = mesh(box(.22, .3, .02), M(0x7a5a3e), supervisor.arms[1].hand, [0, -.06, .06], [.4, 0, 0]);
mesh(new THREE.PlaneGeometry(.18, .22), M(0xffffff), clipboard, [0, 0, .011]);
// umbrella
const umb = new THREE.Group(); umb.position.set(BX, 8.4, DZ); scene.add(umb);
const umbM = M(TEAL, { roughness: .6, side: THREE.DoubleSide, keep: true });
const canopy = mesh(new THREE.ConeGeometry(4.2, 1.3, 8, 1, true), umbM, umb, [0, 0, 0]);
mesh(new THREE.CylinderGeometry(.06, .06, 3.2, 8), M(0x2b2b2b), umb, [0, -1.3, 0]);
mesh(new THREE.SphereGeometry(.12, 12, 10), M(RED), umb, [0, .68, 0]);
// key and shield
const kshield = new THREE.Group(); kshield.position.set(BX + 1.8, 3.4, DZ + 5.6); scene.add(kshield);
{
  const s = new THREE.Shape(); s.moveTo(0, .55); s.quadraticCurveTo(.45, .5, .5, .38); s.lineTo(.46, -.05); s.quadraticCurveTo(.35, -.45, 0, -.62);
  s.quadraticCurveTo(-.35, -.45, -.46, -.05); s.lineTo(-.5, .38); s.quadraticCurveTo(-.45, .5, 0, .55);
  mesh(new THREE.ExtrudeGeometry(s, { depth: .12, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3 }), M(TEAL, { roughness: .4 }), kshield, [0, 0, -.06]);
  const gold = M(0xd8b25a, { roughness: .3, metalness: .8 });
  const key = new THREE.Group(); key.position.set(0, .02, .12); key.rotation.z = -.6; kshield.add(key);
  mesh(new THREE.TorusGeometry(.13, .045, 12, 24), gold, key, [0, .22, 0]);
  mesh(box(.06, .42, .06), gold, key, [0, -.08, 0]);
  mesh(box(.14, .05, .06), gold, key, [.07, -.22, 0]); mesh(box(.1, .05, .06), gold, key, [.05, -.12, 0]);
}

// ===== SET E: the sign, two pillars and one roof (in front of the site) =====
const EZ = -9.2;
const signTex = texCanvas(1140, 720, (g, w, h) => {
  g.fillStyle = CSS.night; g.fillRect(0, 0, w, h); g.fillStyle = CSS.red; g.fillRect(0, h - 34, w, 34);
  if (LOGO) { const lh = 230, lw = lh * LOGO.width / LOGO.height; g.drawImage(LOGO, w / 2 - lw / 2, 40, lw, lh); }
  g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '700 158px Almoni'; g.fillText('קבוצת קורקוס', w / 2, 468);
  g.fillStyle = CSS.mist; g.font = '400 66px Almoni'; g.fillText('מקרקע ועד מסירת מפתח', w / 2, 590);
});
const sign = new THREE.Group(); sign.position.set(BX, 0, EZ); sign.scale.setScalar(1.1); scene.add(sign);
mesh(new THREE.PlaneGeometry(1.9, 1.2), new THREE.MeshStandardMaterial({ map: signTex, roughness: .8 }), sign, [0, 1.85, .03]);
mesh(box(2, 1.3, .05), M(0x0c1f2a), sign, [0, 1.85, 0]);
for (const x of [-.8, .8]) mesh(box(.08, 1.3, .08), M(0x5d6870), sign, [x, .65, -.03]);
function pillarTex(text, col) {
  return texCanvas(240, 720, (g, w, h) => {
    g.fillStyle = col; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 84px Almoni';
    g.save(); g.translate(w / 2, h / 2); g.fillText(text, 0, 30); g.restore();
  });
}
const pillars = [['ביצוע', TEAL, 1.6], ['פיקוח', RED, -1.6]].map(([txt, col, x]) => {
  const p = new THREE.Group(); p.position.set(BX + x, 0, EZ); scene.add(p);
  mesh(box(.46, 3.0, .46), M(col, { roughness: .45 }), p, [0, 1.6, 0]);
  mesh(box(.62, .14, .62), M(0xf7f8fa), p, [0, 3.13, 0]); mesh(box(.62, .14, .62), M(0xf7f8fa), p, [0, .07, 0]);
  return p;
});
const roof = new THREE.Group(); roof.position.set(BX, 3.2, EZ); roof.scale.set(1.12, 1, 1); scene.add(roof);
{
  const rm = M(NIGHT, { roughness: .5 });
  for (const s of [-1, 1]) mesh(box(2.25, .14, .9), rm, roof, [1.0 * s, .5, 0], [0, 0, -.42 * s]);
  mesh(box(4, .12, .9), M(0xf7f8fa), roof, [0, .02, 0]);
}
const truck = new THREE.Group(); scene.add(truck);
{
  const tm = M(0xf7f8fa), dark = M(0x23313a), win = M(0x2f4f60, { roughness: .1, metalness: .4 });
  mesh(box(.9, .8, .95), tm, truck, [-.95, .7, 0]); mesh(box(.05, .35, .8), win, truck, [-1.41, .85, 0]);
  mesh(box(1.6, .12, 1), dark, truck, [.35, .4, 0]);
  for (const [x, w] of [[.35, 1.6]]) { mesh(box(w, .45, .05), M(TEAL), truck, [x, .68, .5]); mesh(box(w, .45, .05), M(TEAL), truck, [x, .68, -.5]); mesh(box(.05, .45, 1), M(TEAL), truck, [1.15, .68, 0]); }
  for (const x of [-.95, .6]) for (const z of [-.5, .5]) mesh(new THREE.CylinderGeometry(.2, .2, .14, 18), dark, truck, [x, .2, z], [Math.PI / 2, 0, 0]);
}

// ===== SET F: the "8" studio (x = -40) =====
const FX = -40;
mesh(new THREE.PlaneGeometry(30, 30), M(0x0d3346, { roughness: .35 }), scene, [FX, .02, 0], [-Math.PI / 2, 0, 0]);
mesh(new THREE.PlaneGeometry(30, 14), M(0x0a2c3d, { roughness: .9 }), scene, [FX, 7, -5]);
const eight = new THREE.Group(); eight.position.set(FX, 2.45, 0); scene.add(eight);
const rebarM = M(0x8a4b2a, { roughness: .5, metalness: .4 }), concM = M(0xcfcbc3, { roughness: .85 });
const rings = [], pours = [];
for (const [y, r] of [[.92, .74], [-.88, .86]]) {
  const rg = new THREE.Group(); rg.position.y = y; eight.add(rg);
  for (const k of [-1, 1]) for (const d of [-1, 1]) mesh(new THREE.TorusGeometry(r + .1 * d, .018, 6, 64), rebarM, rg, [0, 0, .1 * k]);
  rings.push(rg);
  const pm = mesh(new THREE.TorusGeometry(r, .28, 24, 80, .01), concM, eight, [0, y, 0]); pm.userData.r = r; pours.push(pm);
}
const guideTex = texCanvas(720, 1240, (g, w, h) => {
  g.fillStyle = '#f7f8fa'; g.fillRect(0, 0, w, h); g.fillStyle = CSS.red; g.fillRect(0, 0, w, 22);
  g.textAlign = 'center'; g.fillStyle = CSS.red; g.font = '700 420px Almoni'; g.fillText('8', w / 2, 470);
  g.fillStyle = CSS.night; g.font = '700 92px Almoni'; g.fillText('בדיקות', w / 2, 600);
  g.font = '400 58px Almoni'; g.fillText('לפני שבוחרים קבלן', w / 2, 720); g.fillText('לבניית הבית', w / 2, 795);
  g.fillStyle = CSS.teal; rrect(g, 110, 900, w - 220, 120, 60); g.fill();
  g.fillStyle = '#fff'; g.font = '700 54px Almoni'; g.fillText('המדריך המלא', w / 2, 978);
  g.fillStyle = CSS.night; g.font = '400 44px Almoni'; g.fillText('kurkoos-group.co.il', w / 2, 1120);
});
const card = mesh(new THREE.PlaneGeometry(2.5, 4.3), new THREE.MeshStandardMaterial({ map: guideTex, roughness: .7 }), eight, [0, 0, -.42], [0, Math.PI, 0]);
const studioLight = new THREE.SpotLight(0xfff2e0, 0, 30, .5, .6); studioLight.position.set(FX + 3, 9, 6); studioLight.target.position.set(FX, 2, 0); scene.add(studioLight, studioLight.target);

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
const KEY = ['רשום', 'הקבלנים', 'והענף', 'והסיווג', 'ענף', 'סיווג', 'מבצע', 'ביטוחים', 'מפקח', 'האחריות', 'קורקוס', 'שמונה', 'הרישום'];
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
// the three steps: one card, rows that fill in with the voice
function checklist(t) {
  const k = eout(P(t, K.ask - .3, .4)) * (1 - P(t, S4 - .35, .3)); if (k <= 0) return;
  const rows = [['1', 'מבקשים מספר רישום', K.ask], ['2', 'נכנסים לפנקס הקבלנים', K.enter], ['3', 'בודקים ענף וסיווג', K.check3]];
  const x0 = SAFE.side + 20, w = W - 2 * x0, rh = 92, n = rows.filter(r => t >= r[2] - .15).length;
  const y0 = 1030, h = 36 + rh * Math.max(1, n);
  C.save(); C.globalAlpha = k;
  uiCard(x0, y0, w, h);
  rows.forEach(([num, txt, tt], i) => {
    const kk = eout(P(t, tt - .15, .35)); if (kk <= 0) return;
    const y = y0 + 18 + i * rh;
    C.globalAlpha = k * kk;
    if (i) { C.fillStyle = 'rgba(143,182,200,.25)'; C.fillRect(x0 + 40, y, w - 80, 2); }
    C.fillStyle = CSS.mist; C.font = '700 50px Almoni'; C.textAlign = 'center'; C.direction = 'rtl'; C.fillText(num, x0 + w - 56, y + 62);
    C.fillStyle = '#fff'; C.font = '700 50px Almoni'; C.textAlign = 'right'; C.fillText(txt, x0 + w - 106 + (1 - kk) * 20, y + 62);
    checkMark(x0 + 64, y + rh / 2, 30, P(t, tt + .35, .3));
  });
  C.restore();
}
function icon(kind, cx, cy, r) {
  C.save(); C.translate(cx, cy); C.strokeStyle = '#fff'; C.fillStyle = '#fff'; C.lineWidth = r * .09; C.lineCap = 'round'; C.lineJoin = 'round';
  const s = r / 50;
  if (kind === 'crew') { C.beginPath(); C.arc(0, 6 * s, 26 * s, Math.PI, 0); C.closePath(); C.stroke(); C.beginPath(); C.moveTo(-32 * s, 6 * s); C.lineTo(32 * s, 6 * s); C.stroke(); C.fillRect(-4 * s, -22 * s, 8 * s, 10 * s); C.beginPath(); C.moveTo(-18 * s, 22 * s); C.lineTo(18 * s, 22 * s); C.stroke(); }
  if (kind === 'umb') { C.beginPath(); C.arc(0, 0, 30 * s, Math.PI, 0); C.closePath(); C.stroke(); C.beginPath(); C.moveTo(0, 0); C.lineTo(0, 26 * s); C.arc(-7 * s, 26 * s, 7 * s, 0, Math.PI); C.stroke(); }
  if (kind === 'sup') { C.strokeRect(-20 * s, -24 * s, 40 * s, 50 * s); C.fillRect(-10 * s, -30 * s, 20 * s, 10 * s); C.beginPath(); C.moveTo(-10 * s, 0); C.lineTo(-3 * s, 8 * s); C.lineTo(11 * s, -8 * s); C.stroke(); C.beginPath(); C.moveTo(-10 * s, 16 * s); C.lineTo(10 * s, 16 * s); C.stroke(); }
  if (kind === 'war') { C.beginPath(); C.moveTo(0, -30 * s); C.quadraticCurveTo(24 * s, -26 * s, 26 * s, -18 * s); C.lineTo(24 * s, 2 * s); C.quadraticCurveTo(18 * s, 22 * s, 0, 32 * s); C.quadraticCurveTo(-18 * s, 22 * s, -24 * s, 2 * s); C.lineTo(-26 * s, -18 * s); C.quadraticCurveTo(-24 * s, -26 * s, 0, -30 * s); C.stroke(); C.beginPath(); C.arc(0, -6 * s, 7 * s, 0, Math.PI * 2); C.stroke(); C.beginPath(); C.moveTo(0, 1 * s); C.lineTo(0, 16 * s); C.moveTo(0, 10 * s); C.lineTo(6 * s, 10 * s); C.stroke(); }
  C.restore();
}
// four checks behind the build: one card, four tiles, right to left
function iconRow(t) {
  const k = eout(P(t, K.does - .3, .35)) * (1 - P(t, S5 - .3, .3)); if (k <= 0) return;
  const items = [['crew', 'מי מבצע', K.does], ['umb', 'ביטוחים', K.ins], ['sup', 'מי מפקח', K.sup], ['war', 'אחריות', K.war]];
  const x0 = SAFE.side + 20, w = W - 2 * x0, y0 = 1060, h = 250, gap = w / 4, r = 58;
  items.forEach(([kind, label, tt], i) => {
    const kk = P(t, tt - .1, .35); if (kk <= 0) return;
    const cx = x0 + w - gap * (i + .5), cy = y0 + 98;
    C.save(); C.globalAlpha = k * clamp(kk * 2); uiCard(cx - gap / 2 + 8, y0 + (1 - eout(kk)) * 30, gap - 16, h, { bar: false, r: 26 }); C.restore();
    C.save(); C.globalAlpha = k * clamp(kk * 2); C.translate(cx, cy); C.scale(back(kk), back(kk));
    C.fillStyle = CSS.teal; C.beginPath(); C.arc(0, 0, r, 0, Math.PI * 2); C.fill(); C.restore();
    C.save(); C.globalAlpha = k * clamp(kk * 2); icon(kind, cx, cy, r * back(kk));
    C.fillStyle = '#fff'; C.font = '700 42px Almoni'; C.textAlign = 'center'; C.direction = 'rtl'; C.fillText(label, cx, cy + r + 58); C.restore();
    C.save(); C.globalAlpha = k; checkMark(cx + r * .74, cy - r * .74, 22, P(t, tt + .45, .3)); C.restore();
  });
}
function phoneUI(t) {
  phoneTex.userData.draw = phoneTex.userData.draw; // the texture draws itself below
  const c = phoneTex.image, g = c.getContext('2d'); const w = c.width, h = c.height;
  g.direction = 'rtl'; g.fillStyle = '#eef3f6'; g.fillRect(0, 0, w, h);
  g.fillStyle = CSS.night; g.fillRect(0, 0, w, 200);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 58px Almoni'; g.fillText('פנקס הקבלנים', w / 2, 112);
  g.fillStyle = CSS.mist; g.font = '400 36px Almoni'; g.fillText('חיפוש קבלן רשום', w / 2, 166);
  // tabs
  const tab = t >= K.name ? 1 : 0, show = P(t, K.enter, .3);
  g.globalAlpha = show;
  [['מספר', w / 2 + 150], ['שם', w / 2 - 150]].forEach(([s, x], i) => {
    const on = i === tab; rrect(g, x - 130, 214, 260, 78, 39); g.fillStyle = on ? CSS.teal : '#fff'; g.fill();
    g.strokeStyle = CSS.teal; g.lineWidth = 3; g.stroke(); g.fillStyle = on ? '#fff' : CSS.teal; g.font = '700 44px Almoni'; g.fillText(s, x, 268);
  });
  // search field
  rrect(g, 50, 316, w - 100, 104, 24); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#b9c7cf'; g.lineWidth = 3; g.stroke();
  const typed = Math.floor(clamp((t - K.enter - .3) / 1.2) * 6);
  g.fillStyle = CSS.night;
  if (!tab) for (let i = 0; i < typed; i++) { g.beginPath(); g.arc(w - 104 - i * 40, 368, 11, 0, Math.PI * 2); g.fill(); }
  if (tab) { g.fillStyle = '#9aa9b2'; g.font = '400 44px Almoni'; g.fillText('שם הקבלן', w - 90, 384); }
  g.strokeStyle = CSS.teal; g.lineWidth = 6; g.beginPath(); g.arc(120, 362, 22, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(136, 378); g.lineTo(156, 398); g.stroke();
  // result card
  const rk = eout(P(t, K.search + .2, .4));
  if (rk > 0) {
    g.globalAlpha = rk; const y = 446 + (1 - rk) * 40;
    g.save(); g.shadowColor = 'rgba(0,0,0,.15)'; g.shadowBlur = 30; rrect(g, 50, y, w - 100, 300, 28); g.fillStyle = '#fff'; g.fill(); g.restore();
    g.fillStyle = '#c9d3d9'; rrect(g, w - 400, y + 50, 300, 34, 17); g.fill(); rrect(g, w - 300, y + 105, 200, 26, 13); g.fill();
    g.fillStyle = '#2e8b57'; g.beginPath(); g.arc(130, y + 80, 34, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(114, y + 80); g.lineTo(126, y + 93); g.lineTo(148, y + 68); g.stroke();
    const glow = P(t, K.check3 + .9, .3);
    [['ענף', w - 230], ['סיווג', w - 520]].forEach(([s, x], i) => {
      const gk = P(t, K.check3 + .5 + i * .45, .3);
      rrect(g, x - 120, y + 170, 240, 88, 44); g.fillStyle = gk > .5 ? CSS.red : CSS.teal; g.fill();
      g.fillStyle = '#fff'; g.font = '700 50px Almoni'; g.textAlign = 'center'; g.fillText(s, x, y + 230);
    });
  }
  // the lower part of the screen: the record's details, as placeholders
  g.globalAlpha = show; g.fillStyle = CSS.night; g.font = '700 38px Almoni'; g.textAlign = 'right'; g.fillText('פרטי הרישום', w - 60, 820);
  for (let r = 0; r < 4; r++) { const y = 860 + r * 96; rrect(g, 50, y, w - 100, 76, 18); g.fillStyle = '#fff'; g.fill();
    g.fillStyle = '#c9d3d9'; rrect(g, w - 330, y + 28, 250, 20, 10); g.fill(); rrect(g, 90, y + 28, 140, 20, 10); g.fill(); }
  g.globalAlpha = 1; phoneTex.needsUpdate = true;
}
// the phone as a graphic: whole, centred above the checklist, over a soft background
function phoneCard(t) {
  const k = eout(P(t, K.enter - .35, .45)) * (1 - P(t, K.before - .2, .35)); if (k <= 0) return;
  renderer.domElement.style.filter = `blur(${(k * 7).toFixed(1)}px)`;
  C.save(); C.globalAlpha = k * .35; C.fillStyle = CSS.night; C.fillRect(0, 0, W, H); C.restore();
  const sw = 372, sh = sw * 1280 / 720, b = 18, pw = sw + 2 * b, ph = sh + 2 * b, x = W / 2 - pw / 2, y = 300 + (1 - k) * 60;
  C.save(); C.globalAlpha = k;
  C.translate(W / 2, y + ph / 2); C.scale(.92 + .08 * k, .92 + .08 * k); C.translate(-W / 2, -(y + ph / 2));
  C.shadowColor = 'rgba(4,20,30,.45)'; C.shadowBlur = 50; C.shadowOffsetY = 18;
  C.fillStyle = '#1a1f24'; rrect(C, x, y, pw, ph, 52); C.fill(); C.shadowColor = 'transparent';
  C.save(); rrect(C, x + b, y + b, sw, sh, 36); C.clip(); C.drawImage(phoneTex.image, x + b, y + b, sw, sh); C.restore();
  C.fillStyle = '#1a1f24'; rrect(C, W / 2 - 50, y + b + 10, 100, 22, 11); C.fill();
  C.restore();
}
// the two pillars' names: sharp Almoni labels that sit on each pillar, with an icon
let pillarLabels = null;
function drawPillarLabels(t, { pe, ps }) {
  [['ביצוע', 'crew', CSS.teal, 1.6, pe], ['פיקוח', 'sup', CSS.red, -1.6, ps]].forEach(([txt, ic, col, x, k]) => {
    if (k <= .05) return;
    const v = V(BX + x, 3.0, EZ + .24).project(camera);
    const cx = (v.x * .5 + .5) * W, cy = (-v.y * .5 + .5) * H, kk = eout(clamp((k - .3) / .7)); if (kk <= 0) return;
    C.save(); C.globalAlpha = kk; C.translate(cx, cy); C.scale(.85 + .15 * back(kk), .85 + .15 * back(kk));
    C.font = '700 68px Almoni'; C.direction = 'rtl'; const tw = C.measureText(txt).width, r = 40, pw = tw + r * 2 + 70, ph = 104;
    C.shadowColor = 'rgba(4,20,30,.35)'; C.shadowBlur = 24; C.shadowOffsetY = 8;
    C.fillStyle = '#fff'; rrect(C, -pw / 2, -ph / 2, pw, ph, ph / 2); C.fill(); C.shadowColor = 'transparent';
    C.fillStyle = col; C.beginPath(); C.arc(pw / 2 - ph / 2, 0, r, 0, Math.PI * 2); C.fill();
    icon(ic, pw / 2 - ph / 2, 0, r * .9);
    C.fillStyle = col; C.textAlign = 'right'; C.fillText(txt, pw / 2 - ph - 10, 24);
    C.restore();
  });
}
function closing(t) {
  const k = eout(P(t, VO_END + .05, .6)); if (k <= 0) return;
  C.save(); C.globalAlpha = k; C.fillStyle = 'rgba(7,41,58,.72)'; C.fillRect(0, 0, W, H);
  if (LOGO) { const lw = 300, lh = lw * LOGO.height / LOGO.width; C.drawImage(LOGO, W / 2 - lw / 2, 470 + (1 - k) * 30, lw, lh); }
  C.textAlign = 'center'; C.direction = 'rtl';
  const rows = [['קבוצת קורקוס', 96, 700, '#fff', 1010], ['מקרקע ועד מסירת מפתח.', 60, 400, CSS.mist, 1100], ['055-981-1814', 92, 700, '#fff', 1270], ['kurkoos-group.co.il', 52, 400, CSS.mist, 1350]];
  rows.forEach(([s, size, wt, col, y], i) => {
    const kk = eout(P(t, VO_END + .2 + i * .12, .5)); C.globalAlpha = k * kk; C.fillStyle = col; C.font = `${wt} ${size}px Almoni, Heebo`; C.fillText(s, W / 2, y + (1 - kk) * 24);
  });
  C.globalAlpha = k; C.fillStyle = CSS.red; C.fillRect(W / 2 - 60, 1170, 120, 8);
  C.restore();
}
function cover(t) {
  const k = 1 - P(t, .3, .3); if (k <= 0) return;
  C.save(); C.globalAlpha = k;
  const gr = C.createLinearGradient(0, 0, 0, 900); gr.addColorStop(0, 'rgba(7,41,58,.75)'); gr.addColorStop(1, 'rgba(7,41,58,0)'); C.fillStyle = gr; C.fillRect(0, 0, W, 900);
  C.fillStyle = CSS.red; C.fillRect(W / 2 - 50, 300, 100, 10);
  drawRich('בדקתם שהקבלן', W / 2, 440, 124, {}); drawRich('רשום?', W / 2, 590, 150, { red: ['רשום'] });
  drawRich('לפני שחותמים', W / 2, 700, 66, { color: '#e8f1f5' });
  const gb = C.createLinearGradient(0, 1100, 0, H); gb.addColorStop(0, 'rgba(7,41,58,0)'); gb.addColorStop(1, 'rgba(7,41,58,.8)'); C.fillStyle = gb; C.fillRect(0, 1100, W, H - 1100);
  if (LOGO_W) { const lw = 150, lh = lw * LOGO_W.height / LOGO_W.width; C.drawImage(LOGO_W, W / 2 - lw / 2, 1290, lw, lh); }
  C.restore();
}

// ---------- post: depth of field, a soft glow, a filmic grade ----------
const APERTURE = .0007;
const composer = new EffectComposer(renderer); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 3, aperture: APERTURE, maxblur: .0035 }); composer.addPass(bokeh);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .12, .4, 1.6));
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - .5; d.y *= 1.4; float v = smoothstep(.95, .25, length(d));
      c.rgb = mix(c.rgb * vec3(.86, .9, .97), c.rgb, v);           // cool, soft vignette
      c.rgb = c.rgb * vec3(1.02, 1.0, .97) + vec3(.012, .008, 0.);  // a warm lift
      c.rgb = mix(vec3(dot(c.rgb, vec3(.299, .587, .114))), c.rgb, 1.12); c.rgb = (c.rgb - .5) * 1.06 + .5;
      gl_FragColor = c; }`,
}));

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

// ---------- per-frame ----------
const tmp = new THREE.Vector3();
function resetMats(f) {
  const blue = new THREE.Color(0x6f8ea0);
  for (const m of MATS) {
    if (m.userData.keep || !m.userData.base) continue;
    if (f <= 0) { m.color.copy(m.userData.base); continue; }
    const b = m.userData.base, l = b.r * .3 + b.g * .59 + b.b * .11;
    m.color.setRGB(l, l, l).multiply(blue).multiplyScalar(1.45).lerp(b, 1 - f * .9);
  }
}
function placeChar(ch, x, z, ry) { ch.g.position.set(x, 0, z); ch.g.rotation.y = ry; ch.body.position.y = .8; ch.legs.forEach(l => l.rotation.x = 0); }

function renderAt(t) {
  C.clearRect(0, 0, W, H);
  renderer.domElement.style.filter = '';
  let cam;
  // defaults
  resetMats(0);
  villa.visible = false; stakes.visible = true; pen.visible = true; note.visible = false; penGlow.intensity = 0;
  for (const ch of [woman, man, contractor]) { ch.arms.forEach(a => a.A.quaternion.copy(a.A.userData.rest)); }
  phone.visible = false;
  // set A cast, default places
  placeChar(woman, 1.25, .3, -Math.PI / 2 + .55);
  placeChar(man, 1.45, -.55, -Math.PI / 2 + .25);
  placeChar(contractor, -1.35, -.05, Math.PI / 2 - .4);
  idle(woman, t); idle(man, t, { look: .2 }); idle(contractor, t);

  if (t < S2) {
    // ---- scene 1: the plot, the couple, the contract, the freeze ----
    const tf = K.sign; const fz = P(t, tf, .3);
    const handTo = woman.arms[0];
    const penOver = V(.5, 1.06, .22);
    const reachK = eio(P(t, tf - 1.8, 1.1));
    reach(woman, 0, penOver.clone().add(V(.05, .1, 0)), t < .6 ? 1 : reachK);
    reach(contractor, 1, V(-.3, 1.1, .1), eio(P(t, K.plot, .9)) * (1 - eio(P(t, tf - 1.2, .8))));
    woman.g.updateMatrixWorld(true); handTo.hand.getWorldPosition(tmp);
    pen.position.copy(tmp).add(V(0, -.04, 0)); pen.rotation.set(.0, 0, .5); scene.add(pen);
    idle(woman, t, { look: -.25, nod: .25 }); idle(contractor, t, { look: .25, nod: .12 });
    cam = camPath(t, [
      [0, S([.05, 1.1, 0], 2.3, .33, 1060, -50, 14)],
      [.45, S([.05, 1.1, 0], 2.3, .33, 1060, -50, 14)],
      [1.9, [-2.2, 6.8, 7.5], [0, .4, -6.5], 40],
      [3.2, S([.05, 1.1, 0], 2.3, .36, 1000, -50, 12)],
      [tf, S([.9, 1.1, .3], 2.3, .48, 1000, -45, 14)],
      [S2, S([.9, 1.1, .3], 2.3, .5, 1000, -45, 14)],
    ]);
    resetMats(fz);
    title(t, .7, tf - .2, [{ text: 'בונים בית?', size: 96 }], 330);
    title(t, tf + .05, S2 + .2, [{ text: 'בדקתם שהקבלן רשום?', size: 104, red: ['רשום'] }], 340);
  } else if (t < S3) {
    // ---- scene 2: the certificate, ≠, the book, ענף and סיווג, the house ----
    const t2 = t - S2;
    idle(contractor2, t, { look: .1 });
    neq.scale.setScalar(Math.max(.0001, back(P(t, K.title2 - .1, .4)) * .6 * (1 - eio(P(t, K.book - .2, .4)))));
    neq.rotation.y = Math.sin(t * 1.3) * .2;
    const bo = eout(P(t, K.book - .1, .6));
    book.scale.setScalar(Math.max(.0001, bo * .7)); book.position.z = -1.3 + bo * .2;
    const bopen = eio(P(t, K.book + .2, .5));
    coverL.rotation.y = (Math.PI - .06) * (1 - bopen); coverR.rotation.y = 0;
    flips.forEach((f, i) => { f.position.z = .004 * i; f.rotation.y = -Math.PI * .97 * eio(P(t, K.book + .7 + i * .2, .35)); f.visible = bopen > .9; });
    const fly = (tag, tt, i) => {
      const k = eout(P(t, tt - .1, .55)), k2 = eio(P(t, K.scope + .1 + i * .15, .7));
      const a = V(BX - .6, 1.95, -1.0), b = V(BX - .2 - i * .75, 1.55, -.75), c = V(BX + 1.35, 2.22 - i * .3, -.9);
      tag.position.copy(a.lerp(b, k).lerp(c, k2)); tag.position.y += Math.sin(t * 2 + i) * .02;
      tag.scale.setScalar(Math.max(.0001, back(clamp(k))) * (1 - .15 * k2)); tag.rotation.set(0, -.15 + i * .3 - k2 * .1, 0);
    };
    fly(tagA, K.anaf, 0); fly(tagS, K.sivug, 1);
    const fg = eout(P(t, K.scope + .2, .8));
    floor2.scale.set(1, Math.max(.001, fg), 1); floor2.visible = fg > .01;
    frame.material.opacity = P(t, K.scope + .9, .4) * (.75 + .25 * Math.sin(t * 6));
    frame.visible = frame.material.opacity > 0;
    cam = camPath(t, [
      [S2, S([BX - .8, 2.05, -1.7], 1.8, .38, 970, 12, 6)],
      [K.title2 + .2, S([BX - .85, 2.05, -1.7], 1.7, .4, 960, 0, 4)],
      [K.anaf, S([BX - .5, 1.8, -1.0], 1.1, .36, 960, -5, 8)],
      [K.scope, S([BX + 1.3, 1.3, -1.1], 2.8, .44, 980, -8, 6)],
      [S3, S([BX + 1.3, 1.3, -1.1], 2.8, .46, 980, -10, 6)],
    ]);
    title(t, K.title2 - .1, S3, [{ text: 'קבלן רשום ≠ רק תעודה', size: 88 }, { text: 'בדקו גם ענף וסיווג', size: 88, red: ['ענף', 'וסיווג'], at: K.anaf }], 300);
  } else if (t < S4) {
    // ---- scene 3: the phone ----
    phone.visible = true;
    woman.g.updateMatrixWorld(true);
    const phonePos = V(.92, 1.52, .62);
    reach(woman, 1, phonePos.clone().add(V(.05, -.12, -.05)), eio(P(t, S3, .6)));
    reach(woman, 0, V(.55, 1.05, .25), .4);
    idle(woman, t, { look: .3, nod: .2 });
    phone.position.copy(phonePos); phone.rotation.set(0, 0, 0); scene.add(phone);
    // the note
    const nk = eio(P(t, K.ask, .9));
    reach(contractor, 0, V(-.1 + nk * .5, 1.25, .45), clamp(P(t, K.ask - .2, .4)) * (1 - P(t, K.enter + .6, .4)));
    contractor.g.updateMatrixWorld(true); contractor.arms[0].hand.getWorldPosition(tmp);
    note.visible = t < K.enter + 1.2; note.position.copy(tmp).add(V(.04, .02, .04)); note.rotation.set(-.2, .5, 0);
    if (t > K.ask + .9) { note.position.lerp(V(.78, 1.42, .66), P(t, K.ask + .9, .4)); }
    pen.position.set(.55, .99, .3); pen.rotation.set(Math.PI / 2, 0, .4); scene.add(pen);
    phoneUI(t);
    const screenC = V(.92, 1.52, .62 + .0065);
    const inP = V(screenC.x, screenC.y, screenC.z + .275);
    const outK = eio(P(t, K.before - .1, .9));
    penGlow.intensity = P(t, K.before + .3, .4) * 1.2;
    cam = camPath(t, [
      [S3, S([.5, 1.1, .2], 2.3, .33, 620, -40, 10)],
      [K.ask + .2, S([.4, 1.25, .3], 1.3, .34, 620, -40, 12)],
      [K.enter - .2, S([.5, 1.1, .2], 2.3, .33, 620, -40, 10)],
      [K.before + .2, S([.55, 1.1, .2], 2.3, .35, 620, -36, 10)],
      [S4, S([.55, 1.1, .2], 2.3, .35, 620, -34, 10)],
    ]);
    if (outK > 0 && t > K.before) { /* camPath already pulls out */ }
    phoneCard(t);
    checklist(t);
  } else if (t < S5) {
    // ---- scene 4: around the contractor, the wall opens onto the site ----
    idle(contractor2, t, { look: -.1 });
    const op = eio(P(t, K.start - .3, 1.1));
    wallL.position.x = BX - op * 8.5; wallR.position.x = BX + op * 8.5;
    cert.visible = op < .05; neq.visible = false; book.visible = false; tagA.visible = tagS.visible = false; house.visible = op < .05; frame.visible = false;
    // workers hammering on the scaffold
    workers.forEach((w, i) => {
      placeChar(w, BX - 1.4 + i * 2.6, DZ + 3.15, 0); w.g.position.y = 3.23;
      idle(w, t, { look: i ? -.3 : .3 });
      reach(w, 0, V(BX - 1.4 + i * 2.6 + .1, 4.5 + Math.max(0, Math.sin(t * 6 + i * 2)) * .35, DZ + 2.4), 1);
    });
    // the supervisor walks in
    const sw = eout(P(t, K.sup - .6, 1.2));
    placeChar(supervisor, BX + 4.2 - sw * 2.4, DZ + 4.0, -Math.PI / 2 * (1 - sw) + .2 * sw);
    if (sw < 1) walk(supervisor, t, 1 - sw);
    idle(supervisor, t, { look: .2 * sw, nod: .05 });
    reach(supervisor, 1, V(BX + 2.3 - sw * 2.4, 1.35, DZ + 4.4), .6);
    // umbrella opens
    const uo = eout(P(t, K.ins - .1, .7));
    umb.visible = uo > 0; canopy.scale.set(Math.max(.05, uo), 1, Math.max(.05, uo)); umb.position.y = 8.4 + (1 - uo) * 1.5;
    const ks = back(P(t, K.war, .5)); kshield.visible = ks > 0; kshield.scale.setScalar(Math.max(.0001, ks)); kshield.rotation.y = Math.sin(t * 1.4) * .35;
    cam = camPath(t, [
      [S4, S([BX - .5, 1.4, -.3], 3.0, .36, 820, 25, 8)],
      [K.start - .2, S([BX - .8, 1.7, -1.0], 3.4, .4, 820, 10, 6)],
      [K.start + 1.0, S([BX + .3, 3.0, DZ + 3.5], 6.0, .36, 830, 0, 8)],
      [S5, S([BX + .3, 3.0, DZ + 3.5], 6.0, .38, 830, 6, 8)],
    ]);
    title(t, K.start - .15, S5, [{ text: 'לא מסתפקים ברישום.', size: 84 }, { text: 'בודקים את כל מה שמאחורי הבנייה.', size: 64, at: K.does - .4 }], 240);
    iconRow(t);
  } else if (t < S6) {
    // ---- scene 5: the sign, two pillars, one roof ----
    wallL.position.x = BX - 8.5; wallR.position.x = BX + 8.5; cert.visible = false; house.visible = false; neq.visible = book.visible = tagA.visible = tagS.visible = frame.visible = false;
    umb.visible = false; kshield.visible = false;
    const sg = eout(P(t, S5 + .1, .8)); sign.position.y = -2.6 * (1 - sg);
    const pe = eout(P(t, K.exec - .1, .7)), ps = eout(P(t, K.supv - .1, .7));
    pillars[0].scale.y = Math.max(.001, pe); pillars[1].scale.y = Math.max(.001, ps);
    const rf = P(t, K.supv + .9, .7); roof.position.y = 3.2 + (1 - eout(rf)) * 3; roof.visible = rf > 0;
    workers.forEach((w, i) => { placeChar(w, BX + 1.72, EZ + .85 - i * 30, -.3); idle(w, t, { look: -.2 }); });
    placeChar(supervisor, BX - 1.72, EZ + .85, .3); idle(supervisor, t, { look: .2 }); reach(supervisor, 1, V(BX - 1.4, 1.35, EZ + 1.2), .6);
    truck.visible = false;
    pillarLabels = { pe, ps };
    cam = camPath(t, [
      [S5, S([BX, 2.1, EZ], 4.4, .39, 975, 3, 7)],
      [S6, S([BX, 2.1, EZ], 4.4, .37, 975, -3, 9)],
    ]);
    title(t, K.exec - .1, S6, [{ text: 'ביצוע ופיקוח', size: 96 }, { text: 'תחת קורת גג אחת', size: 80, red: ['אחת'], at: K.supv + .9 }], 300);
  } else {
    // ---- scene 6: the 8, the guide card, the signature, the house ----
    const tCut = K.guide - .1;
    if (t < tCut) {
      studioLight.intensity = 60;
      const r = eout(P(t, S6, .5)); rings.forEach((rg, i) => rg.scale.setScalar(Math.max(.001, eout(P(t, S6 + i * .25, .5)))));
      pours.forEach((pm, i) => {
        const k = eio(P(t, K.eight - .1 + i * .25, .9));
        pm.geometry.dispose(); pm.geometry = new THREE.TorusGeometry(pm.userData.r, .28, 24, 80, Math.max(.01, k * Math.PI * 2));
        pm.rotation.z = Math.PI / 2;
      });
      const fl = eio(P(t, K.eight + 1.25, .8)); eight.rotation.y = fl * Math.PI + Math.sin(t * .8) * .06 * (1 - fl);
      eight.position.y = 2.45 + Math.sin(t * 1.2) * .04;
      cam = camPath(t, [
        [S6, S([FX, 2.45, 0], 4.6, .5, 860, 6, 4)],
        [tCut, S([FX, 2.45, 0], 4.6, .55, 860, 0, 2)],
      ]);
      scene.fog.near = 40;
    } else {
      // the table: they sign, a handshake, the camera rises over the finished house
      studioLight.intensity = 0;
      placeChar(man, .72, -.95, -Math.PI / 2 + .35); placeChar(contractor, -.72, -.95, Math.PI / 2 - .35);
      idle(man, t, { look: 0, smile: 1.3 }); idle(contractor, t, { smile: 1.3 }); idle(woman, t, { look: -.3, nod: .3, smile: 1.3 });
      const sk = P(t, tCut + .1, 1.0);
      reach(woman, 0, V(.42 + Math.sin(sk * 18) * .04 * (sk < 1), 1.06, .2 + sk * .05), clamp(sk * 3));
      woman.g.updateMatrixWorld(true); woman.arms[0].hand.getWorldPosition(tmp); pen.position.copy(tmp).add(V(0, -.04, 0)); pen.rotation.set(0, 0, .5); scene.add(pen);
      const hs = eio(P(t, tCut + .7, .5)) * (1 - eio(P(t, VO_END - .3, .5))), shake = Math.sin(t * 14) * .03 * hs;
      reach(man, 0, V(0, 1.12 + shake, -.75), hs); reach(contractor, 0, V(0, 1.12 + shake, -.75), hs);
      const vr = eout(P(t, tCut + 1.1, 1.3)); villa.visible = vr > 0; villa.scale.set(1, Math.max(.001, vr), 1); stakes.visible = vr < .2;
      cam = camPath(t, [
        [tCut, S([.3, 1.1, -.2], 2.4, .42, 990, 25, 12)],
        [tCut + 1.1, S([.3, 1.1, -.2], 2.4, .4, 990, 28, 13)],
        [VO_END + .3, [1.8, 5.0, 10.8], [.3, 2.7, -7.6], 42],
        [DUR, [2.0, 5.3, 11.4], [.3, 2.7, -7.6], 42],
      ]);
      const blur = P(t, VO_END + .05, .7) * 10; if (blur > 0) renderer.domElement.style.filter = `blur(${blur.toFixed(1)}px)`;
    }
    title(t, K.site - .1, VO_END + .1, [{ text: 'לכתבה המלאה באתר:', size: 64 }, { text: 'kurkoos-group.co.il', size: 76 }], 300);
  }
  if (window.CAMOVR && t < .45) cam = { p: V(...window.CAMOVR[0]), l: V(...window.CAMOVR[1]), fov: window.CAMOVR[2] };
  // camera
  const d = drift(t, 1);
  camera.position.copy(cam.p).add(d); camera.lookAt(cam.l); camera.fov = cam.fov; camera.updateProjectionMatrix();
  // lights follow the shot
  sun.position.copy(cam.l).add(V(5, 11, 7)); sun.target.position.copy(cam.l); sun.target.updateMatrixWorld();
  rim.position.copy(cam.l).add(V(-6, 5, -8)); rim.target.position.copy(cam.l); rim.target.updateMatrixWorld();
  if (t >= S6 && t < K.guide - .1) scene.fog.near = 40; else scene.fog.near = 28;
  bokeh.uniforms.focus.value = camera.position.distanceTo(cam.l);
  bokeh.uniforms.aperture.value = cam.ap ?? APERTURE;
  composer.render();
  // overlay
  if (pillarLabels) drawPillarLabels(t, pillarLabels); pillarLabels = null;
  if (t < .6) cover(t);
  captions(t);
  closing(t);
}

// scene-2/4 props default visibility when not in their scene
const _render = renderAt;
window.renderAt = t => {
  const inB = t >= S2 && t < S5;
  cert.visible = book.visible = house.visible = neq.visible = true; frame.visible = false;
  tagA.visible = tagS.visible = t >= S2 && t < S3;
  contractor2.g.visible = t >= S4 && t < S5;
  floor2.visible = true; umb.visible = false; kshield.visible = false; roof.visible = true; truck.visible = false;
  sign.position.y = 0; pillars.forEach(p => p.scale.y = 1);
  if (t < S5) { sign.position.y = -3; pillars.forEach(p => p.scale.y = .001); roof.visible = false; }
  if (t < S4) { wallL.position.x = BX; wallR.position.x = BX; }
  for (const w of workers) { placeChar(w, BX - 1.4, DZ + 3.15, 0); w.g.position.y = 0; }
  placeChar(supervisor, BX + 3, DZ + 5.2, 0);
  _render(t);
};

// ---------- boot ----------
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
await document.fonts.load('700 40px Almoni'); await document.fonts.load('400 40px Almoni'); await document.fonts.load('700 40px Heebo');
LOGO = await loadImg('/assets/logo-white.png'); LOGO_W = LOGO;
for (const m of MATS) if (m.map && m.map.userData.draw) m.map.userData.draw();
signTex.userData.draw(); certTex.userData.draw(); contractTex.userData.draw(); noteTex.userData.draw(); guideTex.userData.draw();
window.READY = true;
