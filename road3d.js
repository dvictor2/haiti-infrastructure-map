// The road rides: route 30 (Saint-Marc to Gonaïves) and route 31 (Gonaïves to Cap-Haïtien) seen from a car, on a canvas of their own.
//
// A ride (RIDES, by route number) is a list of stretches; each is built around the camera only and freed before the next one.
// Two kinds of stretch. Route 30: a straight piece of the line that sways (BEND). `free` (route 31): follows the line round its
// corners, with its own curves, heights, viaducts and tunnel. Both answer the same questions: at(s, r), lie(x, z), yaw(s), level(s).
// Frame of a stretch: X = metres along the plan's line, Y = metres above the sea, Z = metres to the right of the line.
// `r` = metres to the right of the middle of the whole corridor, which sways gently (BEND) round the plan's straight line.
// Ground: the map's own height files (heights.js repairs them), smoothed; the river: data/rivers.geojson.
// Everything standing here is a typical example, not a design. Shapes and pictures are drawn by this code; train and masts: ASSET_CREDITS.md.
// Never make a sky picture (PMREM) here: see docs/3d-handover.md. The sky in the paint and glass is worked out by formula (gloss()).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { DEM_URL, repairPixels } from './heights.js?v=20261231a';
import { SUN, skyLight, tame } from './models3d.js?v=20261231a';
import { skyDome, HAZE } from './walk3d.js?v=20261231a';
import { GROW } from './places3d.js?v=20261231a';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const breathe = () => new Promise((ok) => setTimeout(ok));
const TAU = Math.PI * 2, Y = new THREE.Vector3(0, 1, 0);

const IN0 = 0, OUT0 = 1; // the lane we start in: by the middle, or the outer one
// Metres along route 30; `river`: id in data/rivers.geojson. The bridge stands where the line meets the river.
// `dry`: 0 = green plain, 1 = dry hills. `out`, `back`: seconds when we pull out to overtake, and back. `ahead`: metres added to the slower
// cars before us. `train`: when its nose reaches us; `to`: -1 = it comes towards us.
const RIDE30 = [
  { key: 'hills', from: 3800, to: 4640, seed: 11, dry: 0.75, stand: 430, start: IN0, ahead: -34, shift: 3, train: { meet: 9, to: -1 } },
  { key: 'river', from: 10960, to: 12330, river: 'r8', seed: 5, dry: 0, stand: 330, out: 5, back: 48.4, ahead: 24, shift: 0, train: { meet: 23.5, to: 1 } },
  { key: 'arrival', from: 33060, to: 33900, seed: 8, dry: 0.85, start: OUT0, ahead: 130, shift: 6, train: { meet: 15, to: 1 } },
];
// Route 31, also in metres along the line, all chosen with tools/look/road/profile.mjs. `sway`: [metres, length of a wave, where it starts], our own curves.
// `way`: heights of the road, [metre, height]; without it the road follows the ground. `spans`: viaducts, from and to. `hole`: where the
// plan's tunnel ends (data/numbers.json). `cut`: how steep the cut slopes are. `tail`: metres of road built beyond the end; `next`: there the plan's next tunnel begins (its mouth only).
// `rise`: the camera leaves the car: [from, over, until, over], then for computer and phone: back, up, r, look ahead, look up, look r, angle.
const RIDE31 = [
  { key: 'leave', free: true, from: 4420, to: 5080, seed: 21, dry: 0.7, tail: 640, start: IN0, ahead: -20, shift: 1, sway: [[16, 1500, 0.4]], train: { meet: 14, to: 1 } },
  { key: 'pass', free: true, from: 16760, to: 18040, seed: 22, dry: 0, lush: 1, tail: 1700, next: true, out: 22, back: 999, ahead: 95, shift: 2, cut: 1.25, sway: [[42, 1700, 2.6]], gantry: 480, train: { meet: 36, to: -1 },
    hole: 16940, spans: [[17462, 19480]], pier: 92, deep: 2.6, way: [[15500, 393], [16770, 393], [17120, 396], [17470, 405], [17810, 414], [18160, 423], [18510, 431], [18860, 440], [19210, 449], [19910, 466]],
    rise: [17440, 170, 99999, 1, 58, 66, 17, 21, -52, -44, 26, 18, -6, -6, -2, 0, 48, 58] },
  { key: 'valley', free: true, from: 38020, to: 38840, seed: 23, dry: 0, lush: 1, tail: 640, out: 4, back: 999, ahead: 24, shift: 3, cut: 0.9, sway: [[46, 1150, -0.55]], train: { meet: 17, to: -1, v: 30 },
    spans: [[38130, 38370], [38650, 38920]], pier: 40, deep: 0.8, way: [[37000, 126], [37900, 95], [38020, 91], [38300, 80], [38600, 68], [38900, 58], [39300, 51], [39900, 46]] },
  { key: 'sea', free: true, from: 49100, to: 49800, seed: 24, dry: 0.1, lush: 0.35, tail: 560, start: IN0, ahead: 70, shift: 4, sea: true, stand: 330, train: { meet: 12, to: 1 },
    rise: [49470, 190, 99999, 1, 30, 40, 15, 19, 30, 26, 40, 30, 1, 1, -24, -18, 48, 60] },
];
// The same places from the train. `at`: metres per second in the open, `slow`: in the tunnel. Longer in the tunnel: it starts 540 m before the mouth.
// `side`: like `rise`, but the camera goes over to the right of the railway: [from, over, until, over], then for computer and phone: back, up, r, look ahead, look up, look r, angle.
// (The fourth number of `sway` keeps the curves where they are on the car ride, although this one starts earlier.)
const [LEAVE31, PASS31, VALLEY31, SEA31] = RIDE31;
const TRAIN31 = [
  { ...LEAVE31, at: 29 },
  { ...PASS31, from: 16400, at: 30, slow: 17, sway: [[42, 1700, 2.6 - (360 / 1700) * TAU, 2.6]], gantry: 840, side: [17330, 200, 99999, 1, 60, 74, 20, 26, 62, 60, 80, 74, 0, -8, 4, 6, 50, 60] },
  { ...VALLEY31, at: 27 },
  { ...SEA31, at: 28, side: [49370, 200, 99999, 1, 34, 42, 17, 27, 46, 42, 60, 60, 1, 1, 2, 4, 50, 62] },
];
// `signs`: the towns on the boards and where they stand on the line, nearest first; `back`: what a bus coming towards us says.
export const RIDES = {
  30: { stretches: RIDE30, signs: [['Gonayiv', 36600], ['Okap', 99600]] },
  31: { saved: 'ride-31.json', stretches: RIDE31, train: TRAIN31, back: 'Gonayiv', signs: [['Plezans', 29300], ['Lenbe', 42400], ['Okap', 62900]] },
};
export const SPEED = 26; // m/s, about 94 km/h
// Across the corridor, metres (r). The same lanes as on the bridge of route 41 (cap3d.js).
const ROAD = -9.6, RAIL = 13.4, TRACK = 2.25, IN = 2.7, OUT = 6.4, HALF = 10.4;
const EDGE = [-21.4, 20.6]; // the raised ground the road and the railway share
const BEND = (s) => 20 * Math.sin((s / 1900) * TAU + 0.6);

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function picture(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// 20.8 m across, 12 m along: one lane dash.
function roadPicture() {
  const [c, g] = canvas(1024, 1024), r = GROW.dice(3), X = (m) => ((m + HALF) / (2 * HALF)) * 1024;
  g.fillStyle = '#54565a'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 26000; i++) { const v = 52 + r() * 70; g.fillStyle = `rgba(${v},${v},${v + 2},0.4)`; g.fillRect(r() * 1024, r() * 1024, 2, 2.5); }
  for (const m of [-OUT, -IN, IN, OUT]) for (const d of [-0.85, 0.85]) { const q = g.createLinearGradient(X(m + d) - 24, 0, X(m + d) + 24, 0); q.addColorStop(0, 'rgba(20,21,24,0)'); q.addColorStop(0.5, 'rgba(20,21,24,0.2)'); q.addColorStop(1, 'rgba(20,21,24,0)'); g.fillStyle = q; g.fillRect(X(m + d) - 24, 0, 48, 1024); }
  for (const m of [-9.6, 9.6]) { g.fillStyle = 'rgba(150,138,112,0.16)'; g.fillRect(X(m) - 40, 0, 80, 1024); }
  const paint = (x, y, w, h) => { g.fillStyle = '#eeece4'; g.fillRect(x, y, w, h); for (let i = 0; i < (w * h) / 22; i++) { g.fillStyle = 'rgba(70,72,74,0.28)'; g.fillRect(x + r() * w, y + r() * h, 1.5, 1.5); } };
  for (const m of [-8.25, 8.25]) paint(X(m) - 5, 0, 10, 1024);
  for (const m of [-0.95, 0.95]) paint(X(m) - 4, 0, 8, 1024);
  for (const m of [-4.55, 4.55]) paint(X(m) - 4, 380, 8, 290);
  return picture(c, true);
}
// 9.6 m across, 6 m along: ballast with the sleepers of two tracks.
function trackPicture(img) {
  const [c, g] = canvas(1024, 640), X = (m) => ((m + 4.8) / 9.6) * 1024;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.drawImage(img, i * 256, j * 214, 256, 214);
  g.fillStyle = 'rgba(168,160,150,0.42)'; g.fillRect(0, 0, 1024, 640);
  for (const t of [-TRACK, TRACK]) {
    g.fillStyle = 'rgba(80,58,42,0.2)'; g.fillRect(X(t - 0.95), 0, X(0.4) - X(0), 640); g.fillRect(X(t + 0.55), 0, X(0.4) - X(0), 640);
    for (let i = 0; i < 10; i++) { const y = i * 64 + 18; g.fillStyle = 'rgba(30,26,22,0.45)'; g.fillRect(X(t - 1.3) - 2, y + 24, X(2.6) - X(0) + 4, 8); g.fillStyle = '#b9b5aa'; g.fillRect(X(t - 1.3), y, X(2.6) - X(0), 26); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(X(t - 1.3), y, X(2.6) - X(0), 5); }
  }
  return picture(c, true);
}
function concretePicture(img) {
  const [c, g] = canvas(512, 512); g.drawImage(img, 0, 0, 512, 512);
  const px = g.getImageData(0, 0, 512, 512), d = px.data;
  for (let i = 0; i < d.length; i += 4) { const v = 196 + ((d[i] + d[i + 1] + d[i + 2]) / 3 - 126) * 0.8; d[i] = v + 3; d[i + 1] = v; d[i + 2] = v - 8; }
  g.putImageData(px, 0, 0); g.fillStyle = 'rgba(60,56,48,0.35)'; g.fillRect(0, 0, 3, 512);
  return picture(c, true);
}

// ---------------------------------------------------------------------------
// Vehicles: a body drawn from cross-sections, its paint, windows, lamps and doors in pictures seen from the side, above,
// the front and the back. Metres; x = forward, y = up, z = right. All shapes are our own, no maker's name or badge.
// ---------------------------------------------------------------------------
// The sky and the ground mirrored in paint and glass, by formula. `k`: how glossy the paint is; dark glass mirrors more.
function gloss(m, k = 1) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      { vec3 E = normalize(vViewPosition), R = inverseTransformDirection(reflect(-E, normal), viewMatrix);
        float up = clamp(R.y, -1., 1.), dark = 1. - smoothstep(.02, .09, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
        vec3 sky = mix(vec3(.62, .72, .80), vec3(.16, .34, .62), smoothstep(.0, .75, up)); sky = mix(vec3(.075, .075, .07), sky, smoothstep(-.06, .05, up));
        float f = pow(1. - clamp(dot(E, normal), 0., 1.), 5.);
        outgoingLight += sky * (mix(.035, .10, dark) + mix(.45, .7, dark) * f) * ${k.toFixed(2)}; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `gloss${k}`;
  return m;
}
// Inside the tunnel no sun: from its mouth (`x`) inwards everything takes the light of the lamps, one every 12 m.
function lampLight(m, x) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r); s.uniforms.mouth = x;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vIn;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        q = instanceMatrix * q;
      #endif
      vIn = (modelMatrix * q).x; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIn; uniform float mouth;').replace('#include <opaque_fragment>', `
      { float lamp = .5 + .5 * cos((vIn - mouth) * .5236 + 1.); outgoingLight *= mix(vec3(1.), vec3(1., .92, .79) * (.25 + .20 * lamp * lamp), smoothstep(.5, 42., mouth - vIn)); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `lamp${key?.() ?? ''}`;
}
const between = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [a, u] = P[i - 1], [b, v] = P[i]; return b === a ? v : u + ((v - u) * (x - a)) / (b - a); } return P.at(-1)[1]; };
// Cuts the corners of a profile, so that edges are round like pressed metal.
const round = (P, n = 2) => { for (; n--; ) P = [P[0], ...P.slice(1).flatMap((b, i) => { const a = P[i]; return [[mix(a[0], b[0], 0.22), mix(a[1], b[1], 0.22)], [mix(a[0], b[0], 0.78), mix(a[1], b[1], 0.78)]]; }), P.at(-1)]; return P; };

// `top`, `bot`, `half`: height of roof and underside and half the width along x; `belt`: where the windows begin; `lean`: how far the sides lean in at the roof.
const VIEW = { side: [0, 0.5, 1, 0.5], top: [0, 0, 1, 0.5] }; // part of the picture: side above, then top view (0..0.6), front and back
function body({ top, bot, half, belt, lean = 0.2, soft = 0.1, crease = 0.62 }) {
  const T = round(top), B = round(bot, 1), W = round(half), x0 = top[0][0], x1 = top.at(-1)[0];
  const xs = [...new Set([...T, ...W].map((p) => +p[0].toFixed(3)))].sort((a, b) => a - b).filter((x, i, l) => !i || i === l.length - 1 || x - l[i - 1] > 0.02);
  const section = (x) => {
    const t = between(T, x), b = Math.min(between(B, x), t - 0.05), w = between(W, x), e = Math.min(belt, t - 0.02), q = Math.min(soft, (t - b) * 0.3), up = Math.max(0, t - e), k = w - lean * clamp(up / 0.6, 0, 1.2);
    return [[0, b], [w * 0.8, b], [w - 0.03, b + 0.08], [w, b + (e - b) * 0.45], [w - 0.012, b + (e - b) * 0.8], [w - 0.03, e], [mix(w - 0.03, k, 0.5), mix(e, t - q, 0.5)], [k, t - q], [k - q * 0.35, t - q * 0.3], [k - q, t], [k * 0.5, t + 0.015], [0, t + 0.02]];
  };
  const p = [], tri = (a, b, c) => p.push(...a, ...c, ...b), S = xs.map((x) => section(x).map(([z, y]) => [x, y, z]));
  const flip = ([x, y, z]) => [x, y, -z];
  for (let i = 1; i < S.length; i++) for (let j = 1; j < S[0].length; j++) { const a = S[i - 1][j - 1], b = S[i][j - 1], c = S[i][j], d = S[i - 1][j]; tri(a, c, b); tri(a, d, c); tri(flip(a), flip(b), flip(c)); tri(flip(a), flip(c), flip(d)); }
  for (const [s, f] of [[S[0], 1], [S.at(-1), 0]]) for (let j = 1; j < s.length - 1; j++) { const o = s[0], a = s[j], b = s[j + 1]; if (f) { tri(o, b, a); tri(flip(o), flip(a), flip(b)); } else { tri(o, a, b); tri(flip(o), flip(b), flip(a)); } }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  // Triangles without area (where a section closes) would give a normal that is not a number.
  { const q = [], A = new THREE.Vector3(), B1 = new THREE.Vector3(), C = new THREE.Vector3(); for (let i = 0; i < p.length; i += 9) { A.fromArray(p, i); B1.fromArray(p, i + 3).sub(A); C.fromArray(p, i + 6).sub(A); if (B1.cross(C).length() > 1e-7) for (let j = 0; j < 9; j++) q.push(p[i + j]); } g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); }
  g = toCreasedNormals(g, crease);
  const P = g.attributes.position, uv = new Float32Array(P.count * 2), wm = Math.max(...half.map((q) => q[1])) + 0.02, hm = Math.max(...top.map((q) => q[1])) + 0.05, n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), L = x1 - x0;
  for (let i = 0; i < P.count; i += 3) {
    n.fromBufferAttribute(P, i); a.fromBufferAttribute(P, i + 1).sub(n); b.fromBufferAttribute(P, i + 2).sub(n); a.cross(b).normalize();
    const v = Math.abs(a.x) > 0.66 ? (a.x > 0 ? 'front' : 'back') : a.y > 0.6 ? 'top' : 'side';
    for (let j = i; j < i + 3; j++) { const x = (P.getX(j) - x0) / L, y = P.getY(j) / hm, z = (P.getZ(j) + wm) / (2 * wm);
      uv.set(v === 'side' ? [x, 0.5 + y * 0.5] : v === 'top' ? [x * 0.6, z * 0.5] : v === 'front' ? [0.6 + (1 - z) * 0.2, y * 0.5] : [0.8 + z * 0.2, y * 0.5], j * 2); }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.userData = { x0, L, wm, hm };
  return g;
}
// The picture that belongs to a body: draw(view) gets a pen in metres for 'side' (x, y), 'top' (x, z), 'front' and 'back' (z, y).
function coat(g, base, draw, size = 1024) {
  const { x0, L, wm, hm } = g.userData, [c, q] = canvas(size, size / 2), W = size, H = size / 2;
  q.fillStyle = base; q.fillRect(0, 0, W, H);
  const view = (X, Y, w, h, a, b, d, e, up) => { // the box X, Y, w, h (pixels) shows a..b by d..e (metres)
    q.save(); q.beginPath(); q.rect(X, Y, w, h); q.clip(); q.translate(X, up ? Y + h : Y); q.scale(w / (b - a), ((up ? -1 : 1) * h) / (e - d)); q.translate(-a, -d);
    return () => q.restore();
  };
  const pen = {
    g: q,
    fill: (c1, ...pts) => { q.fillStyle = c1; q.beginPath(); pts.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...p)); q.closePath(); q.fill(); },
    line: (c1, w, ...pts) => { q.strokeStyle = c1; q.lineWidth = w; q.lineJoin = 'round'; q.beginPath(); pts.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...p)); q.stroke(); },
    rect: (c1, a, b, d, e) => { q.fillStyle = c1; q.fillRect(Math.min(a, d), Math.min(b, e), Math.abs(d - a), Math.abs(e - b)); },
    disc: (c1, x, y, r) => { q.fillStyle = c1; q.beginPath(); q.arc(x, y, r, 0, TAU); q.fill(); },
    text: (t, x, y, h, c1, font = 700) => { q.save(); q.translate(x, y); q.scale(h / 100, -h / 100); q.font = `${font} 100px system-ui, sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = c1; q.fillText(t, 0, 0); q.restore(); },
  };
  let end = view(0, 0, W, H / 2, x0, x0 + L, 0, hm, true); draw.side?.(pen); end();
  end = view(0, H / 2, W * 0.6, H / 2, x0, x0 + L, -wm, wm, true); draw.top?.(pen); end();
  end = view(W * 0.6, H / 2, W * 0.2, H / 2, -wm, wm, 0, hm, true); draw.front?.(pen); end();
  end = view(W * 0.8, H / 2, W * 0.2, H / 2, -wm, wm, 0, hm, true); draw.back?.(pen); end();
  const t = picture(c); t.anisotropy = 4;
  return gloss(new THREE.MeshStandardMaterial({ map: t, roughness: 0.34, metalness: 0 }), 1);
}
// Small parts in plain colours, joined in one piece.
function bits(list) {
  const out = list.map(([kind, col, ...a]) => {
    let g;
    if (kind === 'box') { const [x0, y0, z0, x1, y1, z1] = a; g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); }
    if (kind === 'tube') { const [p, q, r, n = 8] = a, A = new THREE.Vector3(...p), B = new THREE.Vector3(...q), l = A.distanceTo(B); g = new THREE.CylinderGeometry(r, r, l, n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate(...A.add(B).multiplyScalar(0.5).toArray()); }
    if (kind === 'ball') { const [x, y, z, r, k = 1] = a; g = new THREE.SphereGeometry(r, 10, 8).scale(1, k, 1).translate(x, y, z); }
    if (kind === 'cone') { const [x, y0, y1, z, r0, r1, flat = 1] = a; g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 10).scale(flat, 1, 1).translate(x, (y0 + y1) / 2, z); }
    g = g.toNonIndexed(); g.deleteAttribute('uv');
    const c = new THREE.Color(col), n = g.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(k, 3)); return g;
  });
  return mergeGeometries(out);
}
const both = (f) => [-1, 1].flatMap(f);
const GLASS = '#11181d', SEAM = 'rgba(0,0,0,0.42)', BLACK = '#17191b', LAMP = '#f7f4e6', RED = '#c4101c', AMBER = '#e98a1c';

const plate = (p, y, z = 0) => { p.rect('#f3f1ea', z - 0.26, y - 0.065, z + 0.26, y + 0.065); p.rect('#1d3f7a', z - 0.26, y + 0.035, z + 0.26, y + 0.065); p.text('AA 0000', z, y - 0.015, 0.075, '#23262a'); };
const arch = (p, x, r) => { p.disc('rgba(0,0,0,0.3)', x, r, r + 0.115); p.disc(BLACK, x, r, r + 0.075); };
// Two family cars, a pickup and what is built on it.
const CARS = {
  suv: { r: 0.37, axles: [-1.38, 1.38], track: 0.79, len: 4.7, wide: 1.9,
    shape: { top: [[-2.35, 0.95], [-2.31, 1.14], [-2.1, 1.66], [-1.8, 1.76], [0.1, 1.77], [0.5, 1.7], [1.28, 1.14], [2.05, 1.03], [2.28, 0.92], [2.35, 0.74]], bot: [[-2.35, 0.42], [-2.0, 0.3], [2.0, 0.28], [2.35, 0.36]], half: [[-2.35, 0.8], [-2.2, 0.9], [-1.4, 0.93], [1.3, 0.93], [2.05, 0.88], [2.35, 0.72]], belt: 1.09, lean: 0.21 },
    parts: (c) => [...both((k) => [['box', c, 0.86, 1.08, k * 0.9 - 0.02 + (k < 0 ? -0.17 : 0), 0.96, 1.21, k * 0.9 + 0.02 + (k > 0 ? 0.17 : 0)], ['tube', '#26292b', [-1.7, 1.8, k * 0.58], [0.05, 1.81, k * 0.58], 0.02, 6]]), ['box', BLACK, 2.28, 0.34, -0.7, 2.4, 0.56, 0.7], ...both((k) => [['tube', '#b9bdbf', [-2.49, 0.375, k * 0.56], [-2.2, 0.375, k * 0.56], 0.04, 14], ['tube', '#0b0c0d', [-2.495, 0.375, k * 0.56], [-2.4, 0.375, k * 0.56], 0.03, 14]]), ['tube', '#15181a', [-1.5, 1.77, 0], [-1.62, 1.92, 0], 0.012, 5]],
    // The bumper: a rounded bar of its own, painted above, dark below, with reflectors; and a small spoiler over the window.
    more(c) { const b = body({ top: [[-2.5, 0.6], [-2.47, 0.69], [-2.4, 0.735], [-2.2, 0.75]], bot: [[-2.5, 0.46], [-2.42, 0.39], [-2.2, 0.37]], half: [[-2.5, 0.68], [-2.45, 0.83], [-2.34, 0.93], [-2.2, 0.945]], belt: 0.74, lean: 0, soft: 0.04, crease: 0.9 }), t = body({ top: [[-2.3, 1.7], [-2.24, 1.755], [-1.9, 1.785]], bot: [[-2.3, 1.67], [-1.9, 1.7]], half: [[-2.3, 0.6], [-1.9, 0.68]], belt: 1.8, lean: 0, soft: 0.02 });
      return [[b, coat(b, c, { back(p) { p.rect('#1b1e20', -1, 0, 1, 0.46); p.line('rgba(0,0,0,0.5)', 0.012, [-0.95, 0.47], [0.95, 0.47]); for (let i = 0; i < 5; i++) p.rect('#0c0d0e', -0.34, 0.39 + i * 0.014, 0.34, 0.396 + i * 0.014); for (const k of [-1, 1]) { p.rect('#7e0d15', k * 0.5, 0.49, k * 0.82, 0.535); p.rect('#d3212c', k * 0.52, 0.5, k * 0.8, 0.525); } p.line('rgba(255,255,255,0.25)', 0.012, [-0.8, 0.69], [0.8, 0.69]); }, side(p) { p.rect('#1b1e20', -3, 0, 3, 0.44); } }, 512)], [t, coat(t, c, { back(p) { p.rect('#d3212c', -0.17, 1.6, 0.17, 1.735); } }, 256)]]; },
    side(p) {
      p.rect(BLACK, -3, 0, 3, 0.42); p.line('rgba(255,255,255,0.22)', 0.02, [-2.2, 0.98], [2.1, 0.93]); p.line('rgba(0,0,0,0.12)', 0.05, [-2.1, 0.72], [2.0, 0.7]);
      p.fill('#101416', [-2.16, 1.11], [-1.98, 1.6], [-1.72, 1.68], [0.1, 1.69], [0.42, 1.62], [1.12, 1.12]);
      p.fill(GLASS, [-2.06, 1.14], [-1.92, 1.58], [-1.36, 1.63], [-1.36, 1.14]); p.fill(GLASS, [-1.26, 1.14], [-1.26, 1.64], [-0.28, 1.65], [-0.28, 1.14]); p.fill(GLASS, [-0.16, 1.14], [-0.16, 1.65], [0.1, 1.65], [0.38, 1.58], [0.96, 1.14]);
      p.line(SEAM, 0.014, [-1.31, 1.6], [-1.31, 1.05], [-1.02, 0.78], [-0.96, 0.44]); p.line(SEAM, 0.014, [-0.22, 1.64], [-0.22, 0.44]); p.line(SEAM, 0.014, [0.98, 1.14], [0.92, 0.9], [0.92, 0.44]);
      for (const x of [-1.12, -0.1]) p.rect('rgba(0,0,0,0.35)', x, 0.93, x + 0.2, 0.97);
      for (const x of [-1.38, 1.38]) arch(p, x, 0.37);
      p.fill(LAMP, [2.35, 0.8], [2.0, 0.88], [2.06, 0.98], [2.35, 0.94]); p.fill(RED, [-2.35, 0.86], [-2.12, 0.9], [-2.14, 1.16], [-2.35, 1.14]);
    },
    top(p) { p.fill(GLASS, [0.5, -0.63], [1.24, -0.76], [1.24, 0.76], [0.5, 0.63]); p.line(SEAM, 0.02, [1.3, -0.76], [2.2, -0.68]); p.line(SEAM, 0.02, [1.3, 0.76], [2.2, 0.68]); p.fill('#14191d', [-1.1, -0.42], [0.1, -0.42], [0.1, 0.42], [-1.1, 0.42]); },
    front(p) { p.rect(BLACK, -0.55, 0.58, 0.55, 0.84); for (let i = 0; i < 4; i++) p.rect('#4b5054', -0.53, 0.61 + i * 0.06, 0.53, 0.625 + i * 0.06); for (const k of [-1, 1]) p.fill(LAMP, [k * 0.58, 0.7], [k * 0.9, 0.74], [k * 0.9, 0.92], [k * 0.58, 0.86]); p.rect(BLACK, -1, 0, 1, 0.5); plate(p, 0.48); },
    back(p) { p.fill('#101416', [-0.72, 1.16], [-0.6, 1.66], [0.6, 1.66], [0.72, 1.16]); p.line('#3a4146', 0.012, [-0.7, 1.175], [-0.585, 1.64], [0.585, 1.64], [0.7, 1.175], [-0.7, 1.175]); p.fill('#2b373e', [-0.67, 1.19], [-0.57, 1.61], [0.57, 1.61], [0.67, 1.19]);
      p.fill('#5d6f78', [-0.5, 1.36], [-0.44, 1.56], [0.44, 1.56], [0.5, 1.36]); // daylight through the front window, seats before it
      for (const [z, y, w] of [[-0.3, 1.44, 0.1], [0.3, 1.44, 0.1], [-0.38, 1.34, 0.12], [0, 1.31, 0.1], [0.38, 1.34, 0.12]]) { p.g.fillStyle = '#12181c'; p.g.beginPath(); p.g.roundRect(z - w, y - 0.055, 2 * w, 0.12, 0.035); p.g.fill(); } p.fill('#0f1417', [-0.67, 1.19], [-0.64, 1.31], [0.64, 1.31], [0.67, 1.19]);
      for (let i = 0; i < 8; i++) p.line('rgba(0,0,0,0.28)', 0.005, [-0.6, 1.24 + i * 0.045], [0.6, 1.24 + i * 0.045]); p.line(SEAM, 0.016, [-0.76, 1.12], [-0.72, 0.62], [0.72, 0.62], [0.76, 1.12]); for (const k of [-1, 1]) { p.fill('#5d0a10', [k * 0.56, 0.86], [k * 0.95, 0.84], [k * 0.95, 1.18], [k * 0.72, 1.18]); p.fill('#e01722', [k * 0.6, 0.98], [k * 0.95, 0.98], [k * 0.95, 1.15], [k * 0.72, 1.15]); p.fill('#f3e3d2', [k * 0.6, 0.89], [k * 0.78, 0.89], [k * 0.78, 0.95], [k * 0.6, 0.95]); p.fill(AMBER, [k * 0.8, 0.89], [k * 0.95, 0.89], [k * 0.95, 0.95], [k * 0.8, 0.95]); } p.rect('rgba(0,0,0,0.18)', -0.36, 0.78, 0.36, 0.98); plate(p, 0.88); p.rect(BLACK, -1, 0, 1, 0.6);  p.rect('#c01824', -0.2, 1.675, 0.2, 1.705); p.disc('#060708', 0, 1.175, 0.03); p.line('#060708', 0.026, [0, 1.175], [0.3, 1.24]); p.line('#060708', 0.016, [0.02, 1.21], [0.52, 1.265]); p.rect('rgba(255,255,255,0.35)', -0.4, 1.0, 0.4, 1.02); p.rect('rgba(0,0,0,0.55)', -0.1, 1.03, 0.1, 1.07); } },
  sedan: { r: 0.32, axles: [-1.34, 1.36], track: 0.75, len: 4.5, wide: 1.8,
    shape: { top: [[-2.25, 0.8], [-2.2, 1.0], [-1.55, 1.05], [-0.95, 1.4], [-0.5, 1.45], [0.1, 1.44], [0.42, 1.37], [1.15, 0.97], [2.0, 0.83], [2.2, 0.72], [2.26, 0.58]], bot: [[-2.25, 0.36], [-1.9, 0.24], [1.95, 0.2], [2.26, 0.28]], half: [[-2.25, 0.72], [-2.05, 0.85], [-1.3, 0.89], [1.2, 0.89], [1.95, 0.82], [2.26, 0.62]], belt: 0.94, lean: 0.24 },
    parts: (c) => both((k) => [['box', c, 0.7, 0.93, k * 0.89 - 0.02 + (k < 0 ? -0.17 : 0), 0.83, 1.06, k * 0.89 + 0.02 + (k > 0 ? 0.17 : 0)]]),
    side(p) {
      p.rect('rgba(0,0,0,0.55)', -3, 0, 3, 0.3); p.line('rgba(255,255,255,0.22)', 0.02, [-2.1, 0.86], [2.0, 0.76]);
      p.fill('#101416', [-1.45, 1.0], [-0.92, 1.34], [-0.45, 1.385], [0.1, 1.38], [0.38, 1.31], [1.0, 0.96]); p.fill(GLASS, [-1.28, 1.02], [-0.88, 1.29], [-0.4, 1.34], [-0.4, 0.99]); p.fill(GLASS, [-0.3, 0.99], [-0.3, 1.345], [0.1, 1.34], [0.34, 1.28], [0.84, 0.98]);
      p.line(SEAM, 0.013, [-0.35, 1.36], [-0.35, 0.34]); p.line(SEAM, 0.013, [-1.12, 1.05], [-0.98, 0.72], [-0.94, 0.34]); p.line(SEAM, 0.013, [0.82, 0.96], [0.8, 0.34]);
      for (const x of [-0.6, 0.4]) p.rect('rgba(0,0,0,0.32)', x - 0.3, 0.82, x - 0.12, 0.85); for (const x of [-1.34, 1.36]) arch(p, x, 0.32);
      p.fill(LAMP, [2.26, 0.62], [1.86, 0.7], [1.95, 0.79], [2.26, 0.74]); p.fill(RED, [-2.25, 0.76], [-1.96, 0.8], [-1.96, 0.94], [-2.25, 0.94]);
    },
    top(p) { p.fill(GLASS, [0.42, -0.6], [1.12, -0.72], [1.12, 0.72], [0.42, 0.6]); p.fill(GLASS, [-1.52, -0.68], [-0.95, -0.58], [-0.95, 0.58], [-1.52, 0.68]); p.line(SEAM, 0.02, [1.2, -0.74], [2.1, -0.64]); p.line(SEAM, 0.02, [1.2, 0.74], [2.1, 0.64]); p.line(SEAM, 0.02, [-1.6, -0.7], [-1.6, 0.7]); },
    front(p) { p.rect(BLACK, -0.5, 0.36, 0.5, 0.56); p.rect(BLACK, -0.42, 0.62, 0.42, 0.7); for (const k of [-1, 1]) p.fill(LAMP, [k * 0.46, 0.6], [k * 0.85, 0.62], [k * 0.85, 0.76], [k * 0.46, 0.7]); plate(p, 0.45); },
    back(p) { for (const k of [-1, 1]) p.fill(RED, [k * 0.48, 0.76], [k * 0.88, 0.76], [k * 0.88, 0.94], [k * 0.48, 0.92]); p.rect('rgba(0,0,0,0.16)', -0.34, 0.68, 0.34, 0.86); plate(p, 0.77); p.rect(BLACK, -1, 0, 1, 0.4); } },
  pickup: { r: 0.38, axles: [-1.55, 1.6], track: 0.78, len: 5.2, wide: 1.86,
    shape: { top: [[-2.6, 1.04], [-0.62, 1.05], [-0.56, 1.1], [-0.42, 1.68], [-0.2, 1.74], [0.4, 1.74], [0.72, 1.66], [1.4, 1.13], [2.3, 1.02], [2.55, 0.9], [2.6, 0.72]], bot: [[-2.6, 0.55], [-2.0, 0.42], [2.2, 0.38], [2.6, 0.46]], half: [[-2.6, 0.86], [-2.4, 0.9], [1.5, 0.91], [2.3, 0.87], [2.6, 0.74]], belt: 1.08, lean: 0.17 },
    parts: (c) => [...both((k) => [['box', '#1b1d1f', 1.0, 1.08, k * 0.92 - 0.02 + (k < 0 ? -0.2 : 0), 1.13, 1.27, k * 0.92 + 0.02 + (k > 0 ? 0.2 : 0)]]), ['box', '#c9ccce', -2.74, 0.5, -0.8, -2.6, 0.64, 0.8], ['box', BLACK, 2.52, 0.44, -0.76, 2.68, 0.66, 0.76]],
    side(p) {
      p.rect(BLACK, -3, 0, 3, 0.5); p.fill('#101416', [-0.44, 1.12], [-0.34, 1.62], [0.38, 1.66], [0.66, 1.6], [1.26, 1.13]); p.fill(GLASS, [-0.32, 1.15], [-0.26, 1.6], [0.36, 1.62], [0.62, 1.56], [1.12, 1.15]);
      p.line(SEAM, 0.016, [-0.58, 1.05], [-0.58, 0.52]); p.line(SEAM, 0.014, [-0.4, 1.12], [-0.4, 0.52]); p.line(SEAM, 0.014, [1.12, 1.13], [1.02, 0.52]); p.rect('rgba(0,0,0,0.35)', -0.3, 0.95, -0.1, 0.99); p.line('rgba(255,255,255,0.18)', 0.02, [-2.5, 0.97], [2.3, 0.94]);
      for (const x of [-1.55, 1.6]) arch(p, x, 0.38); p.fill(LAMP, [2.6, 0.78], [2.24, 0.84], [2.3, 0.97], [2.6, 0.93]); p.rect(RED, -2.6, 0.74, -2.48, 1.02);
    },
    top(p) { p.fill(GLASS, [0.7, -0.68], [1.36, -0.76], [1.36, 0.76], [0.7, 0.68]); p.rect('#1c1e20', -2.5, -0.78, -0.66, 0.78); for (let i = 0; i < 9; i++) p.rect('#2b2e31', -2.48, -0.7 + i * 0.17, -0.7, -0.64 + i * 0.17); },
    front(p) { p.rect(BLACK, -0.54, 0.66, 0.54, 0.92); for (const k of [-1, 1]) p.rect(LAMP, k * 0.58, 0.72, k * 0.9, 0.94); p.rect(BLACK, -1, 0, 1, 0.62); plate(p, 0.55); },
    back(p) { p.line(SEAM, 0.02, [-0.7, 0.58], [-0.7, 1.02], [0.7, 1.02], [0.7, 0.58]); for (const k of [-1, 1]) p.rect(RED, k * 0.74, 0.68, k * 0.9, 1.02); p.rect('rgba(0,0,0,0.4)', -0.14, 0.86, 0.14, 0.92); p.rect(BLACK, -1, 0, 1, 0.58); plate(p, 0.68); } },
};
const box = (x0, x1, y0, y1, w, soft = 0.05) => body({ top: [[x0, y1], [x1, y1]], bot: [[x0, y0], [x1, y0]], half: [[x0, w], [x1, w]], belt: y1 - 0.3, lean: 0, soft, crease: 0.5 });
const Z0 = (z, k, d) => (k > 0 ? z : z - d); // the lower edge of a part of depth d standing on side k

// A lorry's cab: tall and flat-nosed, windscreen, doors, steps, mirrors.
function cab(x0, x1, c) {
  const h = 2.95, g = body({ top: [[x0, h - 0.08], [x0 + 0.3, h], [x1 - 0.75, h], [x1 - 0.3, h - 0.18], [x1 - 0.06, 1.75], [x1, 1.5]], bot: [[x0, 0.6], [x1, 0.5]], half: [[x0, 1.2], [x1 - 0.5, 1.22], [x1 - 0.12, 1.16], [x1, 1.06]], belt: 1.75, lean: 0.1, soft: 0.14 });
  const m = coat(g, c, {
    side(p) { p.rect(BLACK, x0, 0, x1, 0.72); p.fill('#101416', [x0 + 0.72, 1.72], [x0 + 0.72, 2.58], [x1 - 0.42, 2.58], [x1 - 0.16, 1.72]); p.fill(GLASS, [x0 + 0.8, 1.78], [x0 + 0.8, 2.52], [x1 - 0.5, 2.52], [x1 - 0.27, 1.78]); p.line(SEAM, 0.02, [x0 + 0.62, 2.66], [x0 + 0.62, 0.76], [x1 - 0.2, 0.76]); p.line(SEAM, 0.02, [x1 - 0.3, 2.64], [x1 - 0.12, 1.72], [x1 - 0.12, 0.8]); p.rect('rgba(0,0,0,0.5)', x0 + 0.72, 1.5, x0 + 0.95, 1.55); p.rect(AMBER, x1 - 0.1, 0.92, x1, 1.06); },
    top(p) { p.rect(GLASS, x1 - 0.34, -0.98, x1, 0.98); },
    front(p) { p.fill('#101416', [-1.08, 1.68], [-1.0, 2.68], [1.0, 2.68], [1.08, 1.68]); p.fill(GLASS, [-1.02, 1.74], [-0.95, 2.62], [0.95, 2.62], [1.02, 1.74]); p.line('#23282b', 0.03, [-0.7, 1.72], [0.1, 1.86]); p.line('#23282b', 0.03, [0.1, 1.72], [0.85, 1.86]); p.rect(BLACK, -0.8, 1.06, 0.8, 1.5); for (let i = 0; i < 4; i++) p.rect('#555b5f', -0.78, 1.12 + i * 0.1, 0.78, 1.145 + i * 0.1); p.rect('#33383b', -1.3, 0.4, 1.3, 0.96); for (const k of [-1, 1]) { p.rect(LAMP, k * 0.62, 0.72, k * 1.0, 0.9); p.rect(AMBER, k * 1.0, 0.72, k * 1.1, 0.9); } plate(p, 0.62); },
    back(p) { p.rect(BLACK, -1.3, 0, 1.3, 0.8); },
  }, 512);
  return [g, m];
}
const lorryBack = (p, y1, col) => { p.line('rgba(0,0,0,0.5)', 0.03, [0, 1.15], [0, y1]); for (const k of [-0.35, 0.35]) p.line('#8f9496', 0.035, [k, 1.2], [k, y1 - 0.05]); for (const k of [-1.1, 1.1]) for (const y of [1.5, 2.3, 3.1]) p.rect('#6e7376', k - 0.08, y, k + 0.08, y + 0.07); p.rect(col, -1.3, y1 - 0.1, 1.3, y1); for (let i = 0; i < 9; i++) p.rect(i % 2 ? '#f4f1ea' : RED, -1.2 + i * 0.267, 1.12, -0.94 + i * 0.267, 1.2); };
const under = (x0, x1, axles) => [['box', '#2b2e30', x0, 0.72, -0.45, x1, 1.0, 0.45], ...both((k) => [['box', '#3a3e41', x0 + 0.05, 0.62, Z0(k * 1.15, k, 0.05), x0 + 0.15, 0.95, Z0(k * 1.15, k, 0.05) + 0.05], ['box', RED, x0 - 0.02, 0.74, k * 0.92 - 0.2, x0 + 0.04, 0.88, k * 0.92 + 0.2], ['box', AMBER, x0 - 0.021, 0.74, k * 0.66 - 0.07, x0 + 0.041, 0.88, k * 0.66 + 0.07], ...axles.map((x) => ['box', BLACK, x - 0.03, 0.12, k * 0.98 - 0.26, x - 0.0, 0.7, k * 0.98 + 0.26].map((v, i) => (i === 2 || i === 5 ? v - 0.68 : v)))]), ['box', '#f3f1ea', x0 - 0.03, 0.72, -0.26, x0 + 0.03, 0.85, 0.26], ['box', '#3a3e41', x0 + 0.02, 0.45, -1.15, x0 + 0.12, 0.57, 1.15]];
const mirrors = (x) => both((k) => [['box', '#1b1d1f', x, 1.75, k * 1.42 - 0.1, x + 0.1, 2.35, k * 1.42 + 0.1], ['tube', '#1b1d1f', [x + 0.04, 2.3, k * 1.15], [x + 0.04, 2.3, k * 1.4], 0.02, 5]]);
const ribs = (p, x0, x1, y0, y1, step, a = 0.16) => { for (let x = x0; x < x1; x += step) { p.rect(`rgba(0,0,0,${a})`, x, y0, x + step * 0.3, y1); p.rect(`rgba(255,255,255,${a})`, x + step * 0.3, y0, x + step * 0.45, y1); } };
const VEHICLES = {
  ...Object.fromEntries(Object.entries(CARS).map(([k, d]) => [k, (c) => { const g = body(d.shape); return { ...d, meshes: [[g, coat(g, c, d)], ...(d.more?.(c) ?? [])], bits: d.parts(c) }; }])),
  // The country's own bus: a pickup with benches under a painted roof.
  taptap(c, c2) {
    const d = CARS.pickup, g = body(d.shape), s = box(-2.62, -0.62, 1.03, 2.28, 0.93, 0.08), sun = '#f2b632', pat = (p, a, b, y0, y1) => { const n = Math.round((b - a) / 0.34); for (let i = 0; i < n; i++) { const x = a + ((i + 0.5) * (b - a)) / n, y = (y0 + y1) / 2, h = (y1 - y0) / 2; p.fill(i % 2 ? sun : '#ffffff', [x - 0.15, y], [x, y + h * 0.85], [x + 0.15, y], [x, y - h * 0.85]); } };
    return { ...d, bits: [...d.parts(c), ['box', c2, -2.7, 2.24, -0.99, 0.75, 2.33, 0.99], ['box', sun, -2.72, 2.2, -1.0, 0.77, 2.25, 1.0], ['tube', '#d9dcdd', [0.6, 1.66, -0.7], [0.68, 2.24, -0.86], 0.02, 5], ['tube', '#d9dcdd', [0.6, 1.66, 0.7], [0.68, 2.24, 0.86], 0.02, 5], ['box', '#3a3e41', -2.98, 0.52, -0.55, -2.62, 0.57, 0.55]],
      meshes: [[g, coat(g, c, d)], [s, coat(s, c2, {
        side(p) { p.rect('#0f1315', -2.5, 1.5, -0.74, 2.06); for (let i = 1; i < 3; i++) p.rect(c2, -2.5 + i * 0.587 - 0.04, 1.5, -2.5 + i * 0.587 + 0.04, 2.06); for (const x of [-2.2, -1.62, -1.04]) { p.disc('#3a261b', x, 1.78, 0.11); p.fill(['#e8b83a', '#2f6fb0', '#e9a6b0'][Math.round((x + 2.2) / 0.58)], [x - 0.19, 1.5], [x - 0.13, 1.68], [x + 0.13, 1.68], [x + 0.19, 1.5]); } pat(p, -2.58, -0.66, 1.1, 1.42); p.rect(sun, -2.62, 1.43, -0.62, 1.48); p.rect(sun, -2.62, 2.08, -0.62, 2.12); },
        top(p) { p.rect(c2, -3, -1, 0, 1); },
        back(p) { p.rect('#0f1315', -0.72, 1.1, 0.72, 1.95); for (const k of [-0.5, 0.5]) { p.disc('#3a261b', k, 1.72, 0.12); p.fill(k < 0 ? '#ffffff' : '#c8102e', [k - 0.22, 1.12], [k - 0.16, 1.6], [k + 0.16, 1.6], [k + 0.22, 1.12]); } p.rect(sun, -0.93, 1.97, 0.93, 2.02); p.text('Bondye bon', 0, 2.12, 0.17, '#ffffff', 800); },
      }, 512)]] };
  },
  van(c) {
    const shape = { top: [[-2.7, 1.9], [-2.6, 2.18], [-2.3, 2.24], [1.1, 2.24], [1.5, 2.12], [2.25, 1.22], [2.6, 1.05], [2.7, 0.8]], bot: [[-2.7, 0.42], [2.7, 0.36]], half: [[-2.7, 0.9], [-2.5, 0.95], [1.9, 0.95], [2.5, 0.88], [2.7, 0.75]], belt: 1.2, lean: 0.08, soft: 0.16 }, g = body(shape);
    return { r: 0.34, axles: [-1.5, 1.65], track: 0.8, len: 5.4, wide: 1.95, bits: both((k) => [['box', '#1b1d1f', 1.62, 1.2, k * 0.96 - 0.02 + (k < 0 ? -0.2 : 0), 1.74, 1.46, k * 0.96 + 0.02 + (k > 0 ? 0.2 : 0)]]), meshes: [[g, coat(g, c, {
      side(p) { p.rect(BLACK, -3, 0, 3, 0.46); p.fill('#101416', [-2.5, 1.24], [-2.5, 1.96], [1.1, 1.96], [1.42, 1.86], [1.95, 1.24]); for (const [a, b] of [[-2.42, -1.5], [-1.4, -0.4], [-0.3, 0.62]]) p.rect(GLASS, a, 1.29, b, 1.91); p.fill(GLASS, [0.74, 1.29], [0.74, 1.91], [1.08, 1.91], [1.36, 1.82], [1.82, 1.29]); p.line(SEAM, 0.016, [-0.35, 2.0], [-0.35, 0.5]); p.line(SEAM, 0.016, [0.68, 2.0], [0.68, 0.5]); p.line(SEAM, 0.016, [-2.4, 1.14], [-0.35, 1.14]); p.line(SEAM, 0.016, [1.72, 1.2], [1.6, 0.5]); for (const x of [-1.5, 1.65]) arch(p, x, 0.34); p.fill(LAMP, [2.7, 0.8], [2.3, 0.86], [2.36, 1.02], [2.7, 0.98]); p.rect(RED, -2.7, 0.9, -2.6, 1.5); },
      top(p) { p.fill(GLASS, [1.48, -0.8], [2.2, -0.84], [2.2, 0.84], [1.48, 0.8]); },
      front(p) { p.fill('#101416', [-0.86, 1.22], [-0.78, 2.1], [0.78, 2.1], [0.86, 1.22]); p.fill(GLASS, [-0.8, 1.27], [-0.73, 2.05], [0.73, 2.05], [0.8, 1.27]); p.rect(BLACK, -0.5, 0.62, 0.5, 0.82); for (const k of [-1, 1]) p.rect(LAMP, k * 0.54, 0.76, k * 0.86, 0.98); p.rect(BLACK, -1, 0, 1, 0.5); plate(p, 0.55); },
      back(p) { p.rect(GLASS, -0.74, 1.28, 0.74, 1.92); p.line(SEAM, 0.02, [0, 0.5], [0, 2.1]); for (const k of [-1, 1]) p.rect(RED, k * 0.78, 0.9, k * 0.93, 1.5); plate(p, 0.78); p.rect(BLACK, -1, 0, 1, 0.5); } })]] };
  },
  bus(c, c2, to = 'Okap') {
    const shape = { top: [[-6, 3.2], [-5.9, 3.38], [-5.6, 3.42], [5.3, 3.42], [5.7, 3.3], [5.94, 2.4], [6, 1.2]], bot: [[-6, 0.45], [6, 0.38]], half: [[-6, 1.2], [-5.8, 1.26], [5.5, 1.26], [5.85, 1.18], [6, 1.06]], belt: 1.65, lean: 0.035, soft: 0.16 }, g = body(shape);
    return { r: 0.5, axles: [-3.6, 3.5], track: 1.08, len: 12, wide: 2.55, bits: [...both((k) => [['box', '#1b1d1f', 5.95, 2.1, k * 1.38 - 0.1, 6.1, 2.65, k * 1.38 + 0.1], ['tube', '#1b1d1f', [5.7, 2.9, k * 1.12], [6.02, 2.62, k * 1.38], 0.03, 6]]), ['box', '#d8dcdd', -3.2, 3.42, -0.8, -0.8, 3.6, 0.8], ['box', '#d8dcdd', 1.6, 3.42, -0.7, 3.2, 3.56, 0.7]], meshes: [[g, coat(g, c, {
      side(p) { p.rect('#33373a', -6, 0, 6, 0.52); p.fill(c2, [-6, 0.52], [-6, 1.5], [-3.4, 1.5], [1.0, 0.52]); p.fill('#f2b632', [-3.3, 1.5], [-3.0, 1.5], [1.4, 0.52], [1.1, 0.52]); p.fill('#0d1215', [-5.85, 1.62], [-5.85, 2.86], [5.55, 2.86], [5.78, 1.62]); for (let i = 0; i < 7; i++) p.rect('#18222a', -5.7 + i * 1.5, 1.7, -4.28 + i * 1.5, 2.78); p.rect('#18222a', 4.85, 0.7, 5.6, 2.78); p.rect(c, 4.78, 0.55, 4.84, 2.86); for (const x of [-2.2, -0.7, 0.8, 2.2]) p.line(SEAM, 0.02, [x, 0.56], [x, 1.5]); for (const x of [-3.6, 3.5]) arch(p, x, 0.5); p.rect(AMBER, 5.86, 0.9, 6, 1.0); p.rect(RED, -6, 0.9, -5.92, 1.4); },
      top(p) { p.rect(c, -7, -2, 7, 2); },
      front(p) { p.fill('#0d1215', [-1.12, 1.35], [-1.08, 3.05], [1.08, 3.05], [1.12, 1.35]); p.fill(GLASS, [-1.06, 1.42], [-1.02, 2.72], [1.02, 2.72], [1.06, 1.42]); p.text(to, 0, 2.88, 0.22, '#ffb52e', 700); for (const k of [-1, 1]) p.fill(LAMP, [k * 0.7, 0.84], [k * 1.14, 0.88], [k * 1.14, 1.12], [k * 0.7, 1.02]); p.rect('#33373a', -1.3, 0, 1.3, 0.62); plate(p, 0.72); },
      back(p) { p.fill('#0d1215', [-1.05, 1.9], [-1.0, 2.95], [1.0, 2.95], [1.05, 1.9]); p.rect(c2, -1.3, 0.5, 1.3, 1.5); p.rect('#f2b632', -1.3, 1.5, 1.3, 1.58); p.rect('rgba(0,0,0,0.45)', -0.85, 0.8, 0.85, 1.4); for (let i = 0; i < 6; i++) p.rect('#4a4f52', -0.8, 0.84 + i * 0.09, 0.8, 0.86 + i * 0.09); for (const k of [-1, 1]) { p.rect(RED, k * 1.0, 0.8, k * 1.22, 1.2); p.rect(AMBER, k * 1.0, 1.2, k * 1.22, 1.36); } p.text('AYITI', 0, 1.74, 0.24, c2, 800); p.rect('#33373a', -1.3, 0, 1.3, 0.56); plate(p, 0.66); } })]] };
  },
  boxtruck(c, c2) {
    const load = box(-4.1, 1.55, 1.05, 3.65, 1.22), [g, m] = cab(1.75, 4.0, c);
    return { r: 0.46, axles: [-2.5, 2.9], track: 0.98, dual: [0], len: 8.2, wide: 2.5, bits: [...under(-4.1, 3.4, [-2.5]), ...mirrors(3.75)], meshes: [[g, m], [load, coat(load, '#efede6', { side(p) { p.fill(c2, [-4.1, 1.5], [1.55, 2.3], [1.55, 1.7], [-4.1, 1.05]); ribs(p, -4.1, 1.55, 1.05, 3.65, 0.56, 0.05); p.rect('#c6c8c6', -4.1, 1.05, 1.55, 1.14); p.rect('#c6c8c6', -4.1, 3.55, 1.55, 3.65); }, back(p) { lorryBack(p, 3.65, '#c6c8c6'); } }, 512)]] };
  },
  container(c, c2) {
    const load = box(-7.0, 5.2, 1.3, 3.9, 1.22, 0.03), [g, m] = cab(5.6, 7.9, c);
    return { r: 0.5, axles: [-6.0, -4.75, 4.3, 7.0], track: 0.98, dual: [0, 1, 2], len: 15, wide: 2.5, bits: [...under(-7.0, 7.4, [-4.75, 4.3]), ...mirrors(7.65), ['box', '#3a3e41', -7.0, 1.0, -1.2, 5.2, 1.3, 1.2], ...both((k) => [['box', '#8d9396', -2.6, 0.5, Z0(k * 1.05, k, 0.06), 2.2, 0.95, Z0(k * 1.05, k, 0.06) + 0.06]]), ['tube', '#c9ccce', [5.45, 0.9, 1.0], [5.45, 3.2, 1.0], 0.06, 8]], meshes: [[g, m], [load, coat(load, c2, { side(p) { ribs(p, -6.85, 5.1, 1.42, 3.78, 0.28, 0.2); p.rect('rgba(0,0,0,0.2)', -7, 1.3, 5.2, 1.42); p.rect('rgba(255,255,255,0.12)', -7, 3.78, 5.2, 3.9); }, top(p) { ribs(p, -7, 5.2, -1.3, 1.3, 0.28, 0.12); }, back(p) { lorryBack(p, 3.9, c2); } }, 1024)]] };
  },
};

// ---------------------------------------------------------------------------
// The land: the map's height files, repaired, around a point
// ---------------------------------------------------------------------------
async function heightFiles(z, list) {
  const files = new Map();
  const one = async ([x, y]) => {
    const key = `${z}/${x}/${y}`;
    const r = await fetch(`${DEM_URL}${key}.png`); if (!r.ok) throw new Error(`${r.status} ${key}`);
    const img = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), [, g] = canvas(256, 256);
    g.drawImage(img, 0, 0); img.close();
    const px = g.getImageData(0, 0, 256, 256).data; repairPixels(key, px);
    const h = new Float32Array(65536); for (let i = 0; i < 65536; i++) h[i] = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768;
    files.set(`${x}/${y}`, h);
  };
  await Promise.race([Promise.allSettled(list.map(one)), new Promise((ok) => setTimeout(ok, 12000))]);
  return files;
}
const merc = (lng, lat) => [(lng + 180) / 360, (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2];
async function land(z, toLL, area) { // area: list of [s, x] that must be covered
  const N = 2 ** z, want = new Set(), at = (s, x) => merc(...toLL(s, x)).map((v) => v * N);
  for (const [s, x] of area) want.add(at(s, x).map(Math.floor).join('/'));
  const files = await heightFiles(z, [...want].map((k) => k.split('/').map(Number)));
  const px = (i, j) => files.get(`${i >> 8}/${j >> 8}`)?.[(j & 255) * 256 + (i & 255)];
  return (s, x) => { const [a, b] = at(s, x).map((v) => v * 256 - 0.5), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, p = px(i, j), q = px(i + 1, j), r = px(i, j + 1), t = px(i + 1, j + 1); return p === undefined || q === undefined || r === undefined || t === undefined ? null : (p * (1 - u) + q * u) * (1 - v) + (r * (1 - u) + t * u) * v; };
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// A model as one piece per material, feet at y = 0, turned so that its length runs along X.
async function model(name, middle = true) {
  const root = tame((await loader.loadAsync(`assets/models/${name}.glb`)).scene); root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(root), mid = bb.getCenter(new THREE.Vector3()), move = new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(middle ? -mid.x : 0, -bb.min.y, middle ? -mid.z : 0)), by = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) { const a = o.geometry.attributes[k], out = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); g.setAttribute(k, new THREE.BufferAttribute(out, 3)); }
    g.setIndex(o.geometry.index ? Array.from(o.geometry.index.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(move, o.matrixWorld));
    if (!by.has(o.material.name)) by.set(o.material.name, { m: o.material, list: [] }); by.get(o.material.name).list.push(g);
  });
  return { length: bb.max.z - bb.min.z, parts: [...by.values()].map(({ m, list }) => [mergeGeometries(list), m]) };
}
const image = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };

function palmShape() {
  const p = [], c = [], n = [], r = GROW.dice(21), V = (x, y, z) => new THREE.Vector3(x, y, z), col = (h, t) => { const k = new THREE.Color(h); return [k.r * t, k.g * t, k.b * t]; }, put = (v, m, k) => { p.push(v.x, v.y, v.z); n.push(m.x, m.y, m.z); c.push(...k); };
  const H = 7.6, mid = (t) => V(0.9 * t * t, H * t - 0.4 * (1 - t), 0.2 * Math.sin(t * 3)), N = 7, ring = (t, i) => { const a = (i / N) * TAU, m = V(Math.cos(a), 0, Math.sin(a)); return [mid(t).addScaledVector(m, 0.13 + 0.14 * Math.exp(-t * 14)), m]; };
  for (let j = 0; j < 8; j++) for (let i = 0; i < N; i++) { const a = ring(j / 8, i), b = ring(j / 8, i + 1), d = ring((j + 1) / 8, i + 1), e = ring((j + 1) / 8, i), k = col('#9c8b74', j % 2 ? 0.85 : 1); for (const [v, m] of [a, d, b, a, e, d]) put(v, m, k); }
  const top = mid(1);
  for (let i = 0; i < 16; i++) { const age = (i + 0.5) / 16, a = i * 2.4 + r.in(-0.1, 0.1), out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x), len = r.in(3.2, 4.0); let o = top.clone(), prev = null;
    for (let j = 0; j <= 13; j++) { const u = j / 13, e = 1.25 - 1.35 * age - u * u * (1.0 + 0.6 * age), d = out.clone().multiplyScalar(Math.cos(e)).add(V(0, Math.sin(e), 0)), l = 0.95 * Math.sin(Math.min(1, u * 1.15 + 0.18) * 2.6), tone = (0.62 + 0.45 * u) * (1.08 - 0.25 * age) * r.in(0.9, 1.1), k = col(age > 0.85 ? '#8f8a45' : '#5f8a38', tone), m = V(o.x - top.x, 1.4 + (o.y - top.y) * 0.6, o.z - top.z).normalize();
      if (prev && u < 0.99) for (const q of [-1, 1]) { const tip = o.clone().addScaledVector(side, q * l * 0.8).addScaledVector(d, 0.45 * l + 0.12).add(V(0, -0.38 * l - 0.12 * age, 0)); put(o.clone().addScaledVector(d, -0.13), m, k); put(o.clone().addScaledVector(d, 0.1), m, k); put(tip, m, k.map((x) => x * 1.15)); }
      if (prev) { const w = side.clone().multiplyScalar(0.04 * (1.2 - u)), k1 = col('#a2a35c', 0.9); for (const v of [prev.clone().sub(w), o.clone().sub(w), o.clone().add(w), prev.clone().sub(w), o.clone().add(w), prev.clone().add(w)]) put(v, m, k1); }
      prev = o.clone(); o.addScaledVector(d, len / 13); } }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return g;
}

// ---------------------------------------------------------------------------
// One stretch: where it lies, its ground, its line of heights
// ---------------------------------------------------------------------------
async function site(def, line, rivers) {
  const o = line[0], kx = 111320 * Math.cos((19.2 * Math.PI) / 180), ky = 110600, en = ([a, b]) => [(a - o[0]) * kx, (b - o[1]) * ky];
  const P = line.map(en), at = [0]; for (let i = 1; i < P.length; i++) at.push(at[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const free = def.free ? path(def, P, at) : null;
  let i = 1; while (i < P.length - 1 && at[i] < (def.from + def.to) / 2) i++;
  const l = at[i] - at[i - 1], ux = free?.ux ?? (P[i][0] - P[i - 1][0]) / l, uy = free?.uy ?? (P[i][1] - P[i - 1][1]) / l, a0 = at[i - 1], ref = def.from; // X = s - ref
  const toLL = free ? (X, z) => [o[0] + (free.x0 + ux * X + uy * z) / kx, o[1] + (free.y0 + uy * X - ux * z) / ky] : (X, z) => { const d = X + ref - a0; return [o[0] + (P[i - 1][0] + ux * d + uy * z) / kx, o[1] + (P[i - 1][1] + uy * d - ux * z) / ky]; };
  const local = (ll) => { const [e, n] = en(ll), a = e - P[i - 1][0], b = n - P[i - 1][1]; return [a * ux + b * uy + a0 - ref, a * uy - b * ux]; };
  const L = def.to - def.from, FAR = 21000, near = [], wide = [];
  for (let s = -1100; s <= L + 2100; s += 300) for (let z = -1500; z <= 1500; z += 300) near.push([s, z]);
  for (let s = -FAR; s <= FAR + L; s += 5000) for (let z = -FAR; z <= FAR; z += 5000) wide.push([s, z]);
  const [fine, coarse] = await Promise.all([land(13, toLL, near), land(def.lush ? 11 : 10, toLL, wide)]);
  // The files are bumpy by a few metres where the land is flat (radar noise): a mean over about 200 m takes that away.
  const G = def.free ? 25 : 50, nx = Math.round((L + 3000) / G) + 1, nz = 2800 / G + 1, S0 = -1000, Z0 = -1400, raw = new Float32Array(nx * nz);
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) raw[a * nz + b] = fine(S0 + a * G, Z0 + b * G) ?? coarse(S0 + a * G, Z0 + b * G) ?? 0;
  const blur = (src, da, db) => { const out = new Float32Array(src.length); for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { let t = 0, w = 0; for (let k = -3; k <= 3; k++) { const q = Math.exp(-k * k / 5), i = clamp(a + k * da, 0, nx - 1), j = clamp(b + k * db, 0, nz - 1); t += src[i * nz + j] * q; w += q; } out[a * nz + b] = t / w; } return out; };
  const calm = blur(blur(raw, 1, 0), 0, 1);
  const grid = (s, z) => { const a = clamp((s - S0) / G, 0, nx - 1.001), b = clamp((z - Z0) / G, 0, nz - 1.001), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return (calm[i * nz + j] * (1 - v) + calm[i * nz + j + 1] * v) * (1 - u) + (calm[(i + 1) * nz + j] * (1 - v) + calm[(i + 1) * nz + j + 1] * v) * u; };
  const h0 = (s, z) => { const e = Math.max(-s - 500, s - L - 1500, Math.abs(z) - 900) / 450, t = smooth(e); return t >= 1 ? coarse(s, z) ?? grid(s, z) : t <= 0 ? grid(s, z) : mix(grid(s, z), coarse(s, z) ?? grid(s, z), t); };
  // The river, in this frame, with a point every 12 m.
  let river = null, cross = null;
  if (def.river) {
    const f = rivers.features.find((q) => q.properties.id === def.river), all = f.geometry.coordinates.flat().map(local).filter(([s, z]) => s > -1900 && s < L + 1900 && Math.abs(z) < 2100), curve = new THREE.CatmullRomCurve3(all.map(([s, z]) => new THREE.Vector3(s, 0, z)), false, 'centripetal');
    river = curve.getSpacedPoints(Math.round(curve.getLength() / 12)).map((p) => [p.x, p.z]);
    cross = river.filter(([, z]) => Math.abs(z) < 25).reduce((b, p) => (!b || Math.abs(p[1]) < Math.abs(b[1]) ? p : b), null)?.[0];
  }
  return { L, ref, brg: Math.atan2(ux, uy), h0, river, cross, toLL, free };
}

// The way of a `free` stretch: the plan's line with its corners rounded (a mean over about 300 m), our own curves on top, measured along
// itself. Its frame: X from the start straight to the end, Z to the right. Beyond the piece we need it goes straight on.
function path(def, P, at) {
  const D = 10, a = -900, b = def.to - def.from + (def.tail ?? 400) + 500, raw = [], on = (d) => { let i = 1; while (i < P.length - 1 && at[i] < d) i++; const t = (d - at[i - 1]) / (at[i] - at[i - 1]); return [mix(P[i - 1][0], P[i][0], t), mix(P[i - 1][1], P[i][1], t)]; };
  for (let d = a; d <= b; d += D) { let x = 0, y = 0, w = 0; for (let k = -40; k <= 40; k++) { const q = Math.exp(-((k * D) ** 2) / (2 * 150 ** 2)), p = on(def.from + d + k * D); x += p[0] * q; y += p[1] * q; w += q; } raw.push([x / w, y / w]); }
  const p0 = raw[-a / D], p1 = raw[Math.round((def.to - def.from - a) / D)], l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / l, uy = (p1[1] - p0[1]) / l;
  const wave = (d) => (def.sway ?? []).reduce((t, [m, w, q, q0 = q]) => t + m * (Math.sin((d / w) * TAU + q) - Math.sin(q0)), 0);
  const pts = raw.map(([x, y], i) => { const e = x - p0[0], n = y - p0[1]; return [e * ux + n * uy, e * uy - n * ux + wave(a + i * D)]; });
  // Measured again along the finished curve, a point every 5 m, 0 at the start.
  const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const off = len[-a / D], S0 = -800, S1 = def.to - def.from + (def.tail ?? 400) + 350, C = []; for (let s = S0, i = 1; s <= S1; s += 5) { while (i < len.length - 1 && len[i] < s + off) i++; const t = (s + off - len[i - 1]) / (len[i] - len[i - 1]); C.push([mix(pts[i - 1][0], pts[i][0], t), mix(pts[i - 1][1], pts[i][1], t)]); }
  const T = C.map((_, i) => { const p = C[Math.max(0, i - 2)], q = C[Math.min(C.length - 1, i + 2)], m = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / m, (q[1] - p[1]) / m]; });
  const go = (s) => { const k = clamp((s - S0) / 5, 0, C.length - 1.001), i = Math.floor(k), u = k - i, over = s < S0 ? s - S0 : s > S1 ? s - S1 : 0; let tx = mix(T[i][0], T[i + 1][0], u), tz = mix(T[i][1], T[i + 1][1], u); const m = Math.hypot(tx, tz); tx /= m; tz /= m; return [mix(C[i][0], C[i + 1][0], u) + tx * over, mix(C[i][1], C[i + 1][1], u) + tz * over, tx, tz]; };
  const place = (s, r) => { const [x, z, tx, tz] = go(s); return [x - tz * r, z + tx * r]; };
  const lie = (x, z) => { let s = x, q; for (let k = 0; k < 7; k++) { q = go(s); const d = (x - q[0]) * q[2] + (z - q[1]) * q[3]; if (Math.abs(d) < 0.01) break; s += d * (Math.abs(z - q[1]) > 260 ? 0.6 : 0.95); } return [s, (z - q[1]) * q[2] - (x - q[0]) * q[3]]; };
  return { ux, uy, x0: p0[0], y0: p0[1], at: place, lie, yaw: (s) => { const q = go(s); return Math.atan2(-q[3], q[2]); }, mid: (s) => go(s) };
}

const WATER = ['varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', `varying vec3 w; uniform float t; uniform vec3 sun, haze;
        float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float nn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
        float wave(vec2 p){ return nn(p * .35 + vec2(t * .5, t * .2)) * .5 + nn(p * 1.1 + vec2(-t * .4, t * .7)) * .25; }
        void main(){ vec3 e = cameraPosition - w; float d = length(e); e /= d; float far = 1. / (1. + d * .005), h = wave(w.xz);
          vec3 n = normalize(vec3((h - wave(w.xz + vec2(.3, 0.))) * 1.25 * far, 1., (h - wave(w.xz + vec2(0., .3))) * 1.25 * far)), r = reflect(-e, n);
          float fr = .03 + .97 * pow(1. - max(dot(n, e), 0.), 5.); vec3 sky = mix(haze * .96, vec3(.20,.42,.74), pow(clamp(r.y, 0., 1.), .55)), deep = mix(vec3(.070,.090,.055), vec3(.175,.155,.085), nn(w.xz * .045 + 3. * nn(w.xz * .02 + t * .01))) * (.82 + .45 * h);
          vec3 c = mix(deep, sky, clamp(fr * 1.6 + .07, 0., 1.) * .9) + vec3(1.,.93,.78) * pow(max(dot(r, sun), 0.), 260.) * far; c = mix(c, haze, 1. - exp(-pow(d * .00011, 2.))); gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`];
const WIDE = 62, DECK = 1.5; // the river's width (a guess, not in the data) and the thickness of a bridge
async function build(def, S, renderer, phone, M) {
  const { L, h0, river, cross } = S, bend = (s) => BEND(s + S.ref) - BEND(S.ref + (cross ?? 0)), free = S.free, tail = def.tail ?? 400, scene = new THREE.Scene(), done = [], R = GROW.dice(def.seed);
  // Where metre s of the way and r to its right lie on the ground, and back; which way the way points there (a turn about Y).
  const at = free?.at ?? ((s, r) => [s, bend(s) + r]), lie = free?.lie ?? ((x, z) => [x, z - bend(x)]), yaw = free?.yaw ?? ((s) => -Math.atan((bend(s + 1) - bend(s - 1)) / 2)), turned = free ? yaw : () => 0;
  const hole = def.hole === undefined ? -1e9 : def.hole - S.ref, spans = def.spans?.map(([a, b]) => [a - S.ref, b - S.ref]) ?? (cross === null || cross === undefined ? [] : [[cross - 100, cross + 100]]), onSpan = (s, m) => spans.some(([a, b]) => s > a - m && s < b + m);
  const own = (x) => (done.push(x), x), span = cross === null || cross === undefined ? null : spans[0], water = span ? h0(cross, 0) - 4.2 : null;
  // Height of the road and rails along the way: the calm ground, a bank under it, and up to the bridge.
  const drawn = (d) => { const w = def.way; let i = 1; while (i < w.length - 1 && w[i][0] < d) i++; return mix(w[i - 1][1], w[i][1], clamp((d - w[i - 1][0]) / (w[i][0] - w[i - 1][0]), 0, 1)); };
  const track = []; for (let s = -1600; s <= L + 2600; s += 20) { let t = 0, n = 0; if (def.way) { for (let k = -8; k <= 8; k++) (t += drawn(S.ref + s + k * 15)), n++; track.push(t / n); continue; } for (let k = -8; k <= 8; k++) (t += h0(...(free ? at(s + k * 25, 0) : [s + k * 25, 0]))), n++; track.push(t / n + 1.7 + (span ? 3.6 * Math.exp(-(((s - cross) / 260) ** 2)) : 0)); }
  const level = (s) => { const a = clamp((s + 1600) / 20, 0, track.length - 1.001), i = Math.floor(a); return mix(track[i], track[i + 1], a - i); };
  const toRiver = (s, z) => { if (!river) return 1e4; let b = 1e9; for (let i = 0; i < river.length; i++) { const d = (river[i][0] - s) ** 2 + (river[i][1] - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
  const cut = def.cut ?? 0.5;
  const ground = (x, z, dr = toRiver(x, z)) => {
    const [s, r] = lie(x, z), out = Math.max(EDGE[0] - r, r - EDGE[1], 0), along = spans.reduce((m, [a, b]) => Math.max(m, Math.min(s - a - 6, b - 6 - s)), 0), d = Math.hypot(out, along), l = level(s) - 0.12;
    let g = (free ? h0(x, z) : mix(h0(s, 0), h0(s, z), smooth((out - 30) / 200))) + 0.35 * Math.sin(s * 0.021 + z * 0.034) * smooth((out - 20) / 60);
    if (def.sea && g < 1.4) g -= (1.4 - g) * (2.2 + Math.hypot(x, z) / 90); // the bed of the sea, deeper far away so that the water always lies clear of it
    if (free && s > L + tail + 25) return g;
    if (s < hole - 0.6) return Math.min(g, l + Math.max(out * cut, 12.2 * (1 - smooth(out / 5)) + (hole - s) * cut)); // over the tunnel
    if (dr < 75) g = Math.min(g, dr < WIDE / 2 - 4 ? water - 1.8 : mix(water - 1.8, g, smooth((dr - WIDE / 2 + 4) / 26)));
    return d <= 0 ? l : l > g ? Math.max(g, l - d / 2.3) : Math.min(g, l + d * cut);
  };
  S.at = at; S.lie = lie; S.yaw = free?.yaw ?? ((s) => -Math.atan((bend(s + 2) - bend(s - 2)) / 4)); S.near = (s, d, r) => (free ? at(s + d, r) : [s + d, bend(s) + r]); S.hole = hole; S.end = L + tail; S.level = level; S.bend = bend; S.ground = ground; S.span = span; S.water = water;
  const place = (s, r, y = 0) => { const [x, z] = at(s, r); return new THREE.Vector3(x, level(s) + y, z); };

  // --- the land -------------------------------------------------------------------------------------------------------
  {
    const xs = []; for (let s = -220; s <= L + 420; s += span && Math.abs(s - cross) < 150 ? 4 : free && phone ? 15 : 10) xs.push(s);
    if (free) { for (let s = xs.at(-1) + 10; s <= L + tail + 60; s += 15) xs.push(s); if (hole > 0) { xs.push(hole - 1, hole - 0.3); xs.sort((a, b) => a - b); } }
    for (let k = 14, a = -220, b = xs.at(-1); a > -21000; k *= free ? 1.1 : 1.16) { a -= k; b += k; xs.unshift(a); xs.push(b); }
    const zs = [0, 9, EDGE[1]], put = (a, sign) => { let z = a; for (const d of [1.2, 2, 3, 4, 5, 7, 8, 9, 10]) zs.push((z += d * sign)); for (let k = 11; Math.abs(z) < 21000; k *= Math.abs(z) < (free ? 700 : 460) ? 1.02 : free ? 1.11 : 1.17) zs.push((z += k * sign)); };
    zs.push(EDGE[0], -11); put(EDGE[1], 1); put(EDGE[0], -1); zs.sort((a, b) => a - b);
    const n = xs.length, m = zs.length, P = new Float32Array(n * m * 3), Q = new Float32Array(n * m * 2), ix = [];
    for (let a = 0; a < n; a++) { for (let b = 0; b < m; b++) { let s = xs[a], z = zs[b] + bend(s) * (1 - smooth((Math.abs(zs[b]) - 300) / 1500)); const w = xs[a]; if (free) { const f = smooth((Math.abs(zs[b]) - 250) / 700), p = at(w, zs[b]), q = free.mid(w); s = mix(p[0], q[0], f); z = mix(p[1], q[1] + zs[b], f); } const k = a * m + b, dr = Math.abs(z) < 1600 && s > -900 && s < L + 1500 ? toRiver(s, z) : 1e4; const y = ground(s, z, dr); P.set([s, y, z], k * 3); Q.set([zs[b], free && level(w) - y > 5 && onSpan(w, 0) || w < hole - 0.6 ? 1000 : Math.min(dr, 400)], k * 2); // 1000: under a viaduct or over the tunnel, no gravel
      if (a && b && !(w > hole - 0.6 && xs[a - 1] < hole - 0.6 && zs[b] <= EDGE[1] && zs[b - 1] >= EDGE[0])) ix.push(k - m - 1, k - m, k, k - m - 1, k, k - 1); } if (a % 60 === 59) await breathe(); }
    const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('lie', new THREE.BufferAttribute(Q, 2)); g.setIndex(ix); g.computeVertexNormals();
    if (g.attributes.normal.getY(Math.floor(n * m / 2)) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); }
    const mat = own(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }));
    mat.onBeforeCompile = (q) => {
      q.uniforms.dry = { value: def.dry }; q.uniforms.lush = { value: def.lush ?? 0 }; q.uniforms.stop = { value: free ? free.at(L + tail + 25, 0)[0] : 1e9 };
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 lie; varying vec2 vL; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = lie; vW = position;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vL; varying vec3 vW; uniform float dry, lush, stop;
        float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float nn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `
        float D = length(vViewPosition), n1 = nn(vW.xz * .011), n2 = nn(vW.xz * .09), n3 = nn(vW.xz * .9), n4 = nn(vW.xz * 6.);
        vec3 grass = mix(vec3(.105,.155,.035), vec3(.215,.225,.070), n2 * .7 + n3 * .3);
        vec3 arid = mix(vec3(.300,.245,.140), vec3(.190,.185,.080), smoothstep(.35, .75, n2 * .55 + n1 * .45)); arid = mix(arid, vec3(.36,.30,.20), smoothstep(.62, .85, n3 * .5 + nn(vW.xz * .03) * .5) * .6); grass = mix(grass, arid, dry);
        // Fields of the plain: long plots with low banks between them; rice in several stages, some ploughed, some resting.
        mat2 T = mat2(.914, .407, -.407, .914); vec2 f = T * vW.xz; f += 9. * vec2(nn(f * .012), nn(f * .012 + 7.)); vec2 size = vec2(74., 38.);
        float row = floor(f.y / size.y); vec2 c = vec2(f.x / size.x + hh(vec2(row, 3.)), f.y / size.y), id = floor(c), e = (.5 - abs(fract(c) - .5)) * size; float k = hh(id + 11.), k2 = hh(id + 47.);
        vec3 rice = k < .34 ? vec3(.125,.215,.030) : k < .58 ? vec3(.175,.245,.045) : k < .74 ? vec3(.290,.275,.075) : k < .86 ? vec3(.190,.145,.085) : vec3(.100,.150,.045);
        rice *= .86 + .28 * k2; float rows = sin(f.y * 5.2) * (1. - smoothstep(25., 90., D)); rice *= 1. + .10 * rows + .22 * (n3 - .5) + .25 * (n2 - .5);
        float bank = 1. - smoothstep(.7, 2.2, min(e.x, e.y)); vec3 field = mix(rice, grass * .8, bank * .85);
        float open = smoothstep(26., 44., abs(vL.x)) * smoothstep(44., 90., vL.y + 14. * n2) * (1. - step(.5, dry));
        vec3 face = normalize(cross(dFdx(vW), dFdy(vW))); float steep = 1. - abs(face.y); open *= 1. - lush * smoothstep(.004, .02, steep);
        vec3 col = mix(grass, field, open);
        // Hills and the far land: dry grass and bush.
        float hill = smoothstep(.04, .22, 1. - normalize(cross(dFdx(vW), dFdy(vW))).y * sign(normalize(cross(dFdx(vW), dFdy(vW))).y)) * smoothstep(1500., 3000., D); vec3 bush = mix(vec3(.105,.130,.050), vec3(.215,.190,.105), nn(vW.xz * .0045) * .65 + n1 * .35);
        col = mix(col, bush, max(hill, smoothstep(2500., 7000., D) * .7));
        // Green mountains: woods in many greens, lighter clearings; earth and rock where the road is cut into the slope.
        if (lush > 0.) { float n5 = nn(vW.xz * .028); vec3 wood = mix(vec3(.030,.066,.014), vec3(.105,.165,.036), n2 * .45 + n3 * .30 + n5 * .25); wood = mix(wood, vec3(.165,.200,.058), smoothstep(.60, .80, n1 * .5 + n5 * .5) * .7);
          col = mix(col, wood, lush * max(smoothstep(.006, .03, steep), smoothstep(700., 2500., D) * .8));
          float lean = max(steep, 1. - abs(inverseTransformDirection(normalize(vNormal), viewMatrix).y)), bare = smoothstep(.14, .28, lean) * (1. - smoothstep(60., 110., abs(vL.x))) * (1. - smoothstep(900., 1500., D)); vec3 rock = mix(vec3(.250,.185,.115), vec3(.360,.330,.275), smoothstep(.35, .65, nn(vec2(vW.x * .05 + vW.z * .05, vW.y * .5)) * .6 + n3 * .4)) * (.72 + .5 * nn(vec2((vW.x + vW.z) * .8, vW.y * 1.7)));
          col = mix(col, mix(rock, wood, smoothstep(.55, .75, n2 * .6 + n3 * .4) * .75), bare * step(.5, lush)); }
        // The foot of the road and railway: gravel, then grass; the river's edge: mud, then reeds.
        float bed = 1. - smoothstep(-1.2, 4.6, max(-21.4 - vL.x, vL.x - 20.6) + 5. * (n2 - .5) + 2.2 * (n3 - .5)); bed *= step(vW.x, stop) * (1. - smoothstep(500., 700., vL.y)); col = mix(col, mix(vec3(.235,.215,.175), vec3(.33,.305,.25), n4), bed * .92);
        float shore = vL.y + 13. * (n2 - .5) + 4. * (n3 - .5); col = mix(col, vec3(.085,.120,.030) * (.7 + .6 * n4), (1. - smoothstep(44., 60., shore)) * .75); float mud = 1. - smoothstep(29., 46., shore); col = mix(col, vec3(.200,.160,.095) * (.7 + .5 * n3), mud);
        float close = 1. - smoothstep(8., 46., D); col *= 1. + close * ((n4 - .5) * .5 + (nn(vW.xz * 23.) - .5) * .45);
        diffuseColor.rgb *= col;`);
    };
    const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.frustumCulled = false; scene.add(o); S.landTris = ix.length / 3;
  }
  await breathe();

  // --- the river -----------------------------------------------------------------------------------------------------
  const clock = { value: 0 };
  if (river) {
    const P = [], ix = []; river.forEach(([s, z], i) => { const a = river[Math.max(0, i - 1)], b = river[Math.min(river.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = 48; P.push(s - ((b[1] - a[1]) / l) * w, water, z + ((b[0] - a[0]) / l) * w, s + ((b[1] - a[1]) / l) * w, water, z - ((b[0] - a[0]) / l) * w); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
    const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix);
    const m = own(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: clock, sun: { value: S.sun }, haze: { value: HAZE } },
      vertexShader: WATER[0], fragmentShader: WATER[1] }));
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; scene.add(o);
  }

  if (def.sea) { // The bay: the same water, bluer, at the height of the sea.
    const g = own(new THREE.PlaneGeometry(42000, 42000).rotateX(-Math.PI / 2).translate(0, 0.35, 0)), m = own(new THREE.ShaderMaterial({ polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 4, uniforms: { t: clock, sun: { value: S.sun }, haze: { value: HAZE } }, vertexShader: WATER[0], fragmentShader: WATER[1].replace('mix(vec3(.070,.090,.055), vec3(.175,.155,.085),', 'mix(vec3(.012,.120,.150), vec3(.030,.215,.225),') })), o = new THREE.Mesh(g, m);
    o.frustumCulled = false; scene.add(o);
    // A few fishing boats under sail.
    const boat = own(bits([['cone', '#f3efe4', 0, 0, 0.55, 0, 0.35, 0.75, 3.4], ['cone', '#1c5fa8', 0, 0.5, 0.66, 0, 0.76, 0.78, 3.4], ['tube', '#6d4f34', [0.5, 0.4, 0], [0.5, 6.2, 0], 0.06, 6], ['tube', '#6d4f34', [0.45, 1.2, 0], [-2.6, 1.3, 0.5], 0.045, 6]])), sail = own(new THREE.BufferGeometry()); sail.setAttribute('position', new THREE.Float32BufferAttribute([0.45, 1.3, 0, -2.5, 1.4, 0.5, 0.48, 6.1, 0], 3)); sail.setAttribute('color', new THREE.Float32BufferAttribute([1, 0.98, 0.92, 1, 0.98, 0.92, 1, 0.98, 0.92], 3)); sail.computeVertexNormals();
    let n = 0; for (let i = 0; i < 400 && n < 7; i++) { const s = R.in(400, L + 900), r = -R.in(180, 900), [x, z] = at(s, r); if (ground(x, z) > -2.5 || ground(x, z + 25) > -2 || ground(x, z - 25) > -2) continue; n++; const a = R() * TAU; for (const q of [boat, sail]) { const o = new THREE.Mesh(q, M.bits); o.position.set(x, 0.3, z); o.rotation.y = a; o.scale.setScalar(1.25); scene.add(o); } }
  }

  // --- long things that follow the way: a cross-section [r, y] drawn along it ------------------------------------------
  const A = -200, Z = L + tail, sweep = (prof, mat, { from = A, to = Z, step = 8, across = null, along = 1, lift = 0, cast = false, hold = false } = {}) => {
    const P = [], U = [], ix = [], n = Math.max(1, Math.ceil((to - from) / step)), len = [0]; for (let j = 1; j < prof.length; j++) len.push(len[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]));
    for (let j = 1; j < prof.length; j++) for (let i = 0; i <= n; i++) { const s = from + ((to - from) * i) / n; for (const q of [j - 1, j]) { const [r, y] = prof[q], [x, z] = at(s, r); P.push(x, level(s) + y + lift, z); U.push(across ? (r - across[0]) / (across[1] - across[0]) : len[q] * 0.25, s / along); } if (i) { const k = P.length / 3; ix.push(k - 4, k - 3, k - 2, k - 3, k - 1, k - 2); } }
    const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(ix); g.computeVertexNormals();
    const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.castShadow = cast; o.frustumCulled = false; scene.add(o); return o;
  };
  const shut = (r0, y0, r1, y1) => [[r0, y0], [r0, y1], [r1, y1], [r1, y0], [r0, y0]];
  sweep([[ROAD - HALF, 0], [ROAD + HALF, 0]], M.road, { across: [ROAD - HALF, ROAD + HALF], along: 12 });
  sweep([[-0.34, 0], [-0.3, 0.09], [-0.13, 0.33], [-0.09, 0.9], [0.09, 0.9], [0.13, 0.33], [0.3, 0.09], [0.34, 0]].map(([r, y]) => [ROAD + r, y]), M.concrete, { along: 4, cast: true });
  const land = []; { let a = A; for (const [b, c] of spans) { land.push([a, b - 4]); a = c + 4; } if (a < Z) land.push([a, Z]); } // where the way lies on the ground
  const cuts = land.map(([a, b]) => [Math.max(a, hole), b]), beam = [[0, 0.44], [0.05, 0.49], [0.05, 0.54], [0, 0.6], [0.05, 0.66], [0.05, 0.71], [0, 0.76]];
  for (const [a, b] of cuts) {
    for (const k of [-1, 1]) sweep(beam.map(([r, y]) => [ROAD + k * (HALF + 0.12 - r), y]), M.steel, { from: a, to: b, cast: true });
  }
  for (const [a, b] of land) sweep([[RAIL - 6.4, -0.1], [RAIL - 4.9, 0.42], [RAIL + 4.9, 0.42], [RAIL + 6.4, -0.1]], M.ballast, { from: a, to: b, across: [RAIL - 4.8, RAIL + 4.8], along: 6 });
  for (const t of [-TRACK, TRACK]) for (const g of [-0.75, 0.75]) sweep(shut(RAIL + t + g - 0.036, 0.42, RAIL + t + g + 0.036, 0.6).slice(0, 4), M.rail, { lift: 0 });
  // Things repeated along the way.
  const X = new THREE.Matrix4(), many = (parts, list, cast = true, chunk = 220) => { const sets = new Map(); for (const q of list) { const k = Math.floor(q[0] / chunk); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(q); }
    for (const some of sets.values()) for (const [g, m] of parts) { const im = own(new THREE.InstancedMesh(g, m, some.length)); some.forEach(([s, r, y, a = 0, k = 1], i) => im.setMatrixAt(i, X.makeRotationY(a + yaw(s)).scale(new THREE.Vector3(k, k, k)).setPosition(place(s, r, y)))); im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); } };
  const every = (a, b, d, f) => { const o = []; for (let s = Math.ceil(a / d) * d; s <= b; s += d) o.push(f(s)); return o; };
  const post = own(bits([['box', '#8b9194', -0.05, -0.9, -0.03, 0.05, 0.74, 0.03]])), mark = own(bits([['box', '#f1efe8', -0.02, 0.78, -0.05, 0.02, 0.92, 0.05], ['box', '#e98a1c', -0.03, 0.81, -0.04, -0.02, 0.89, 0.04]]));
  for (const [a, b] of cuts) { many([[post, M.bits]], every(a, b, 4, (s) => s).flatMap((s) => [[s, ROAD - HALF - 0.2], [s, ROAD + HALF + 0.2]])); many([[mark, M.bits]], every(a, b, 24, (s) => s).flatMap((s) => [[s, ROAD - HALF - 0.12], [s, ROAD + HALF + 0.12]]), false); }
  { // Masts and wires of the railway, both sides, every 54 m.
    const list = every(A, Z, 54, (s) => s); many(M.mast.parts, list.filter((s) => s > hole).flatMap((s) => [[s, RAIL + 6.0, 0.1, 0], [s, RAIL - 6.0, 0.1, Math.PI]]));
    const P = []; for (const t of [-TRACK, TRACK]) for (let i = 1; i < list.length; i++) for (let k = 0; k < 6; k++) { const f = [k / 6, (k + 1) / 6], q = f.map((u) => list[i - 1] + 54 * u), hi = f.map((u) => 7.3 - 0.9 * 4 * u * (1 - u)); P.push(...place(q[0], RAIL + t, 6.05), ...place(q[1], RAIL + t, 6.05), ...place(q[0], RAIL + t, hi[0]), ...place(q[1], RAIL + t, hi[1]), ...place(q[0], RAIL + t, 6.05), ...place(q[0], RAIL + t, hi[0])); }
    const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const o = new THREE.LineSegments(g, own(new THREE.LineBasicMaterial({ color: 0x2b2f33, transparent: true, opacity: 0.6 }))); o.frustumCulled = false; scene.add(o);
  }
  for (const it of spans) { // Two bridges side by side: a wide deck for the road, a narrow one for the railway, on round-ended piers.
    const [a, b] = [it[0] - 5, Math.min(it[1] + 5, Z)], deep = def.deep ?? 0, deck = (r, w, drop) => [[r - w, 0.0], [r - w, -0.35], [r - w * 0.62, -0.6], [r - w * 0.46, -DECK - drop], [r + w * 0.46, -DECK - drop], [r + w * 0.62, -0.6], [r + w, -0.35], [r + w, 0.0]];
    sweep(deck(ROAD, HALF + 0.75, 0.5 + deep), M.concrete, { from: a, to: b, along: 4, cast: true, lift: -0.03 }); sweep(deck(RAIL, 6.3, 0.9 + deep), M.concrete, { from: a, to: b, along: 4, cast: true, lift: -0.03 });
    for (const k of [-1, 1]) { const w = (r) => ROAD + k * (HALF + r); sweep([[w(0.05), 0], [w(0.16), 0.62], [w(0.62), 0.62], [w(0.72), -0.4]], M.concrete, { from: a, to: b, along: 4, cast: true }); for (const y of [0.82, 1.06]) sweep(shut(w(0.34) - 0.035, y, w(0.34) + 0.035, y + 0.07), M.steel, { from: a, to: b, cast: true }); }
    sweep([[RAIL - 6.3, 0], [RAIL - 6.3, 0.55], [RAIL - 6.0, 0.55], [RAIL - 6.0, 0.16], [RAIL - 4.9, 0.16], [RAIL - 4.8, 0.42], [RAIL + 4.8, 0.42], [RAIL + 4.9, 0.16], [RAIL + 6.0, 0.16], [RAIL + 6.0, 0.55], [RAIL + 6.3, 0.55], [RAIL + 6.3, 0]], M.concrete, { from: a, to: b, along: 4 });
    sweep([[RAIL - 4.8, 0.43], [RAIL + 4.8, 0.43]], M.ballast, { from: a, to: b, across: [RAIL - 4.8, RAIL + 4.8], along: 6 });
    for (const k of [-1, 1]) for (const y of [0.85, 1.15]) sweep(shut(RAIL + k * 6.15 - 0.025, y, RAIL + k * 6.15 + 0.025, y + 0.05), M.steel, { from: a, to: b });
    many([[own(bits([['box', '#9aa0a3', -0.05, 0.6, -0.05, 0.05, 1.12, 0.05]])), M.bits]], every(a, b, 2.5, (s) => s).flatMap((s) => [[s, ROAD - HALF - 0.34], [s, ROAD + HALF + 0.34], [s, RAIL - 6.15], [s, RAIL + 6.15]]));
    const piers = free ? Array.from({ length: Math.floor((b - a - 14) / def.pier) }, (_, i) => a + (i + 0.6) * def.pier) : [-60, -20, 20, 60].map((d) => cross + d);
    for (const s of piers) for (const [r, w, d] of [[ROAD, deep > 2 ? 3.4 : 6.2, 2.0 + deep], [RAIL, deep > 2 ? 2 : 3.2, 2.4 + deep]]) { const top = level(s) - d, foot = free ? ground(...at(s, r)) - 3 : Math.min(ground(s, bend(s) + r), water) - 3, h = top - foot, sh = new THREE.Shape(); sh.absarc(w, 0, 1.0, -Math.PI / 2, Math.PI / 2); sh.absarc(-w, 0, 1.0, Math.PI / 2, (Math.PI * 3) / 2); const g = own(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2).rotateY(Math.PI / 2)); { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25); } if (h > 25) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = (1 - p.getY(i) / h) * h; p.setX(i, p.getX(i) * (1.5 + k * 0.011)); p.setZ(i, p.getZ(i) * (1 + k * 0.004)); } g.computeVertexNormals(); } // tall ones stand wider at the foot
      const o = new THREE.Mesh(g, M.concrete), q = at(s, r); o.position.set(q[0], foot, q[1]); o.rotation.y = turned(s); o.castShadow = o.receiveShadow = true; scene.add(o); }
    for (const e of it.filter((e) => e < Z)) for (const [r, w] of [[ROAD, HALF + 1], [RAIL, 6.6]]) { const o = new THREE.Mesh(own(new THREE.BoxGeometry(2.4, 5, w * 2)), M.concrete); const q = at(e, r); o.position.set(q[0], level(e) - 2.7, q[1]); o.rotation.y = turned(e); o.receiveShadow = true; scene.add(o); }
  }
  if (hole > 0) { // The end of the tunnel: two arches for the road with a wall between them, one for the railway; pale panels below, lamps above.
    const arch = (c, w, y0, y1) => Array.from({ length: 17 }, (_, i) => { const a = Math.PI * (1 - i / 16); return [c + w * Math.cos(a), y0 + (y1 - y0) * Math.sin(a)]; }), O = 0.4, W = HALF + 0.9, c = (O + W) / 2, w = (W - O) / 2;
    const bores = [[ROAD - c, w, 3.3, 7.5], [ROAD + c, w, 3.3, 7.5], [RAIL, 5.9, 3.6, 8.9]];
    for (const [c, w, y0, y1] of bores) { const o = { from: A, to: hole - 0.5, step: 6, along: 4 }; sweep(arch(c, w, y0, y1), M.concrete, o); for (const k of [-1, 1]) sweep([[c + k * w, y0], [c + k * w, -0.2]], M.panel, o); }
    for (const k of [-1, 1]) sweep([[ROAD + k * (HALF - 0.02), 0], [ROAD + k * (HALF - 0.02), 0.24], [ROAD + k * W, 0.24]], M.concrete, { from: A, to: hole, along: 4 });
    sweep([[RAIL - 5.9, 0.05], [RAIL + 5.9, 0.05]], M.concrete, { from: A, to: hole, along: 4 });
    many([[own(new THREE.BoxGeometry(2.6, 0.1, 0.34)), M.lamp]], every(A + 6, hole - 8, 12, (s) => s).flatMap((s) => [[s, ROAD - c, 7.36], [s, ROAD + c, 7.36], [s, RAIL + 4.6, 5.4]]), false);
    many([[own(bits([...both((k) => [['tube', '#8d9396', [-1.6, 6.35, k * 0.75], [1.6, 6.35, k * 0.75], 0.42, 12], ['tube', '#5b6165', [0, 6.6, k * 0.75], [0, 7.4, k * 0.75], 0.05, 6]])])), M.bits]], [[hole - 74, ROAD + c], [hole - 74, ROAD - c]], false);
    const front = new THREE.Shape(); { const a = EDGE[0] - 5, b = EDGE[1] + 5; front.moveTo(a, -2); front.lineTo(a, 10.4); front.lineTo(a + 5, 13.2); front.lineTo(b - 5, 13.2); front.lineTo(b, 10.4); front.lineTo(b, -2); front.closePath(); }
    for (const [c, w, y0, y1] of bores) { const h = new THREE.Path(); h.moveTo(c - w, -0.3); for (const p of arch(c, w, y0, y1)) h.lineTo(...p); h.lineTo(c + w, -0.3); h.closePath(); front.holes.push(h); }
    const g = own(new THREE.ExtrudeGeometry(front, { depth: 1.4, bevelEnabled: false }).rotateY(-Math.PI / 2)); { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25); }
    const dark = own(new THREE.PlaneGeometry(49, 24).rotateY(Math.PI / 2)), night = own(new THREE.MeshBasicMaterial({ color: 0x0b0c0d, side: THREE.DoubleSide }));
    for (const s of def.next ? [hole, Z] : [hole]) { const o = new THREE.Mesh(g, M.concrete); o.position.copy(place(s, 0)); o.rotation.y = yaw(s); o.castShadow = o.receiveShadow = true; scene.add(o); }
    for (const s of def.next ? [A + 1, Z + 3] : [A + 1]) { const o = new THREE.Mesh(dark, night); o.position.copy(place(s, 0)); o.rotation.y = yaw(s); scene.add(o); }
  }
  // --- signs ---------------------------------------------------------------------------------------------------------
  const board = (w, h, bg, draw) => { const k = 1024 / Math.max(w, h), [c, g] = canvas(Math.round(w * k), Math.round(h * k)); g.scale(k, k); g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(0, 0, w, h, 0.18); g.fill(); g.fillStyle = bg; g.beginPath(); g.roundRect(0.07, 0.07, w - 0.14, h - 0.14, 0.13); g.fill(); g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; draw((t, x, y, s, al = 'left', f = 700) => { g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.font = `${f} 100px Archivo, 'Helvetica Neue', Arial, sans-serif`; g.textAlign = al; g.fillText(t, 0, 0); g.restore(); }, g);
    const t = own(picture(c)); return own(new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 })); };
  const stand = (s, r, y, w, h, mat) => { const o = new THREE.Mesh(own(new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2)), mat), b = new THREE.Mesh(own(new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2).translate(0.05, 0, 0)), M.back); for (const q of [o, b]) { q.position.copy(place(s, r, y)); q.rotation.y = turned(s); q.castShadow = q.receiveShadow = true; scene.add(q); } };
  const towns = (s) => def.signs.map(([n, m]) => [n, Math.round((m - S.ref - s) / 1000)]).filter(([, km]) => km > 0).slice(0, 3); // km to the stations
  {
    const s = def.gantry ?? 190, T = towns(s), T2 = T.length > 2 ? [T[0], T.at(-1)] : T, g = own(bits([...[-HALF - 0.9, HALF + 0.9].flatMap((r) => [['tube', '#9aa1a5', [0, -1.2, r], [0, 7.2, r], 0.16, 12], ['box', '#a9aca9', -0.45, -1.4, r - 0.45, 0.45, 0.12, r + 0.45]]), ...[6.35, 7.15].map((y) => ['tube', '#a5acaf', [0, y, -HALF - 0.9], [0, y, HALF + 0.9], 0.09, 8]), ...Array.from({ length: 14 }, (_, i) => { const a = -HALF - 0.9 + (i * (2 * HALF + 1.8)) / 14, b = a + (2 * HALF + 1.8) / 14; return ['tube', '#a5acaf', [0, i % 2 ? 7.15 : 6.35, a], [0, i % 2 ? 6.35 : 7.15, b], 0.045, 6]; })])), o = new THREE.Mesh(g, M.bits); o.position.copy(place(s, ROAD)); o.rotation.y = turned(s); o.castShadow = true; scene.add(o);
    stand(s - 0.35, ROAD + 5.3, 6.95, 7.6, 2.5, board(7.6, 2.5, '#0d6b46', (t) => { const y = T2.length > 1 ? 0.82 : 1.28; t(T2[0][0], 0.5, y, 0.85); t(`${T2[0][1]} km`, 7.1, y, 0.8, 'right', 600); if (T2[1]) { t(T2[1][0], 0.5, 1.78, 0.7); t(`${T2[1][1]} km`, 7.1, 1.78, 0.66, 'right', 600); } }));
  }
  const posts = (s, r, w, h) => { const o = new THREE.Mesh(own(bits([-w * 0.32, w * 0.32].map((z) => ['tube', '#9aa1a5', [0.08, -2, z], [0.08, h, z], 0.055, 8]))), M.bits); o.position.copy(place(s, r)); o.castShadow = true; scene.add(o); };
  if (span) { const s = span[0] - 62; posts(s, 2.9, 3.6, 3.5); stand(s, 2.9, 2.75, 3.6, 1.5, board(3.6, 1.5, '#7a4a1e', (t, g) => { t('Latibonit', 1.8, 0.56, 0.6, 'center'); g.strokeStyle = '#ffffff'; g.lineWidth = 0.07; for (const y of [1.0, 1.2]) { g.beginPath(); for (let x = 0.7; x <= 2.9; x += 0.05) g.lineTo(x, y + Math.sin(x * 6) * 0.05); g.stroke(); } })); }
  if (def.stand) { // A fruit stand well behind the barrier, on the far side of the road, with a few people.
    const s = def.stand, [x0, z] = at(s, EDGE[0] - 12), y = ground(x0, z), skin = '#4a2f20', who = (x, d, top, low, woman) => [...both((k) => [['cone', woman ? skin : low, x, 0, 0.8, d + k * 0.085, 0.055, 0.08], ['cone', skin, x + 0.05, 0.85, 1.4, d + k * 0.24, 0.035, 0.05]]), ...(woman ? [['cone', low, x, 0.45, 1.0, d, 0.25, 0.14]] : []), ['cone', top, x, 0.85, 1.45, d, 0.17, 0.2, 0.62], ['tube', skin, [x, 1.42, d], [x, 1.56, d], 0.05, 8], ['ball', skin, x, 1.66, d, 0.1, 1.2], ['ball', woman ? top : '#15110f', x - 0.015, 1.7, d, 0.108, 1.05]], fruit = [];
    const r = GROW.dice(4); for (let i = 0; i < 46; i++) fruit.push(['ball', r.pick(['#e8a51e', '#d9641c', '#7da43a', '#c23a22', '#f0c93a']), r.in(-1.5, 1.5), 0.93 + r() * 0.12, r.in(-0.4, 0.4), 0.075]);
    const list = [...[-1.8, 1.8].flatMap((x) => [-0.8, 0.8].map((d) => ['tube', '#7a5c3e', [x, -0.4, d], [x, 2.35, d], 0.04, 7])), ['box', '#a9814f', -1.7, 0.78, -0.55, 1.7, 0.86, 0.55], ...[-1.5, 1.5].map((x) => ['box', '#8a673f', x - 0.04, 0, -0.45, x + 0.04, 0.78, 0.45]), ...Array.from({ length: 8 }, (_, i) => ['box', i % 2 ? '#f3ede0' : '#c8102e', -2.1 + i * 0.525, 2.32, -1.15, -1.575 + i * 0.525, 2.37, 1.15]), ...Array.from({ length: 8 }, (_, i) => ['box', i % 2 ? '#f3ede0' : '#c8102e', -2.1 + i * 0.525, 2.1, 1.13, -1.575 + i * 0.525, 2.34, 1.16]), ...fruit, ...who(0.5, -1.0, '#e8b83a', '#7a5aa6', true), ...who(-1.2, 1.5, '#2f6fb0', '#2c3442', false), ...who(-0.6, 1.7, '#e07b4a', '#3f8a5c', true)];
    const o = new THREE.Mesh(own(bits(list)), M.bits); o.position.set(x0, y, z); o.rotation.y = turned(s); o.castShadow = o.receiveShadow = true; scene.add(o);
  }
  await breathe();

  // --- what grows ----------------------------------------------------------------------------------------------------
  const clear = (x, z, m) => { const [s, r] = lie(x, z); if (s < hole + 3 && Math.abs(r) < 70) return false; if (def.stand && Math.abs(s - def.stand) < 16 && r < 0 && r > EDGE[0] - 26) return false; return r < EDGE[0] - m || r > EDGE[1] + m; }, wet = (s, z) => (river ? toRiver(s, z) < 40 : false);
  {
    const trees = [], add = (s, z, k) => { if (free) [s, z] = at(s, z); if (def.sea && ground(s, z) < 1) return; if (clear(s, z, 13) && !wet(s, z)) trees.push([s, -z, k]); };
    for (let i = 0; i < (phone ? 150 : 230) * (1 - def.dry * 0.45); i++) { const s = R.in(-60, L + 380), side = R() < 0.5 ? -1 : 1; if (R() < 0.75) { const z = side * R.in(36, 120); for (let k = 0; k < 1 + Math.floor(R() * 3); k++) add(s + R.in(-9, 9), z + R.in(-7, 7), R.in(0.75, 1.35) * (1 - def.dry * 0.35)); } }
    if (river) for (const [s, z] of river) if (R() < 0.5 && Math.abs(z) < 260 && s > -100 && s < L + 380) for (const k of [-1, 1]) if (R() < 0.45) add(s + R.in(-6, 6), z + k * R.in(44, 60), R.in(0.7, 1.2));
    // Coconut palms, light ones: a bent trunk and arching leaves of single leaflets.
    const palms = []; for (let i = 0; i < (def.palms ?? 80) * (1 - def.dry * 0.8); i++) { const s = R.in(-40, L + 330), z = (R() < 0.5 ? -1 : 1) * R.in(37, 95); for (let k = 0; k < 1 + R() * 3; k++) { let a = s + R.in(-10, 10), b = z + R.in(-6, 6); if (free) [a, b] = at(a, b); if (clear(a, b, 12) && !wet(a, b) && !(def.sea && ground(a, b) < 1)) palms.push([a, b, R.in(0.8, 1.25), R() * TAU]); } }
    const palm = own(palmShape()), sets = new Map(), Q0 = new THREE.Quaternion(), Y0 = new THREE.Vector3(0, 1, 0); for (const q of palms) { const k = Math.floor(q[0] / 200); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(q); }
    for (const l of sets.values()) { const im = own(new THREE.InstancedMesh(palm, M.grass, l.length)); l.forEach(([s, z, k, a], i) => im.setMatrixAt(i, X.compose(new THREE.Vector3(s, ground(s, z) - 0.1, z), Q0.setFromAxisAngle(Y0, a), new THREE.Vector3(k, k, k)))); im.computeBoundingSphere(); im.castShadow = true; scene.add(im); }
    GROW.forest(trees, scene, GROW.materials(), true)((u, v) => ground(u, -v) - 0.15); S.trees = trees.length;
    // Far trees: round crowns of a few faces, many at once.
    const crown = own((() => { const parts = [[0, 0, 0, 1], [0.7, -0.15, 0.3, 0.7], [-0.55, -0.1, -0.5, 0.75]].map(([x, y, z, k], j) => { const g = new THREE.IcosahedronGeometry(k, j || free ? 0 : 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const w = 1 + 0.16 * Math.sin(p.getX(i) * 9 + p.getY(i) * 7 + p.getZ(i) * 11); p.setXYZ(i, p.getX(i) * w + x, p.getY(i) * w * 0.78 + y + 1.15, p.getZ(i) * w + z); } g.deleteAttribute('uv'); return g; }); const g = mergeGeometries(parts); g.computeVertexNormals(); const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const t = clamp(p.getY(i) / 2, 0.3, 1); c.set([0.42 * t, 0.6 * t, 0.24 * t], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; })());
    const list = []; for (let i = 0; i < (phone ? 1500 : 2600) * (def.lush === 1 ? 1.35 : 1); i++) { const s = R.in(-300, L + 1500), z = (R() < 0.5 ? -1 : 1) * ((def.lush ? 46 : 140) + 1250 * R() ** (def.lush ? 1.9 : 1.5)), n = R() < (def.lush ? 0.6 : 0.4) ? 4 : 1; for (let k = 0; k < n; k++) { let a = s + R.in(-16, 16) * (n > 1), b = z + R.in(-9, 9) * (n > 1); if (free) { [a, b] = at(a, b); if (!clear(a, b, 14) || (def.sea && ground(a, b) < 1)) continue; } if (!wet(a, b)) list.push([a, b, R.in(1.9, 4.2) * (1 - def.dry * 0.45)]); } }
    if (free) { // Route 31 is closer to its woods: fuller crowns near the road, darker greens that sit in the hills.
      const full = own((() => { const r = GROW.dice(77), parts = []; for (let j = 0; j < 6; j++) { const a = j * 2.4, d = j ? 0.62 : 0, y = j ? 0.8 + 0.75 * ((j * 0.37) % 1) : 1.35, g = new THREE.IcosahedronGeometry(j ? 0.56 + r() * 0.16 : 0.78, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), Y1 = p.getY(i), z = p.getZ(i), w = 1 + 0.2 * Math.sin(x * 17 + j) * Math.sin(z * 15 + Y1 * 13); p.setXYZ(i, x * w + Math.cos(a) * d, Y1 * w * 0.86 + y, z * w + Math.sin(a) * d); } g.deleteAttribute('uv'); parts.push(g); }
        const trunk = new THREE.CylinderGeometry(0.05, 0.09, 1.1, 5).toNonIndexed(); trunk.translate(0, 0.45, 0); trunk.deleteAttribute('uv'); const n = parts.reduce((s, g) => s + g.attributes.position.count, 0); parts.push(trunk);
        const g = mergeGeometries(parts), p = g.attributes.position, c = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3); g.computeVertexNormals(); const F = g.attributes.normal, v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) { if (i >= n) { c.set([0.2, 0.14, 0.09], i * 3); N.set([F.getX(i), F.getY(i), F.getZ(i)], i * 3); continue; } const leaf = 0.55 + 0.75 * Math.abs(Math.sin(p.getX(i) * 41 + p.getZ(i) * 37 + p.getY(i) * 29)), t = clamp((p.getY(i) - 0.2) / 1.7, 0.18, 1) * leaf; c.set([0.17 * t, 0.29 * t, 0.075 * t], i * 3); v.set(p.getX(i), p.getY(i) - 0.7, p.getZ(i)).normalize().multiplyScalar(0.8).add(new THREE.Vector3(F.getX(i), F.getY(i), F.getZ(i)).multiplyScalar(0.5)).normalize(); N.set([v.x, v.y, v.z], i * 3); }
        g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; })());
      const near = [], far = []; for (const q of list) { const [s, r] = lie(q[0], q[1]); (Math.abs(r) < 150 && s > -40 && s < L + 330 && near.length < (phone ? 240 : 460) ? near : far).push(q); }
      const sets = new Map(), Q1 = new THREE.Quaternion(), tint = new THREE.Color(); for (const q of near) { const k = Math.floor(q[0] / 240); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(q); }
      for (const l of sets.values()) { const im = own(new THREE.InstancedMesh(full, M.bush, l.length)); l.forEach(([s, z, k], i) => { const q = k * 1.25; im.setMatrixAt(i, X.compose(new THREE.Vector3(s, ground(s, z) - 0.2, z), Q1.setFromAxisAngle(Y, i * 1.7), new THREE.Vector3(q, q * (0.9 + (i % 4) * 0.12), q))); const t = 0.8 + (i % 7) * 0.08; im.setColorAt(i, tint.setRGB(t * (1 + (i % 3) * 0.12), t, t * 0.9)); }); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; scene.add(im); }
      list.length = 0; list.push(...far);
    }
    // One piece on route 30; on route 31 in pieces of 500 m, so that what lies behind the camera costs nothing.
    const groups = new Map(); for (const q of list) { const k = free ? Math.floor(q[0] / 500) : 0; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); }
    for (const list of groups.values()) { const im = own(new THREE.InstancedMesh(crown, M.bush, list.length)), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(); list.forEach(([s, z, k], i) => { im.setMatrixAt(i, X.compose(new THREE.Vector3(s, ground(s, z, 1e4) - 0.3, z), Q.setFromAxisAngle(up, i), new THREE.Vector3(k, k * (0.8 + (i % 5) * 0.09), k))); const t = (0.75 + (i % 7) * 0.07) * (free ? 0.42 : 1); im.setColorAt(i, col.setRGB(t, t, t * 0.92)); }); if (free) im.computeBoundingSphere(); else im.frustumCulled = false; scene.add(im); }
  }
  await breathe();
  { // Grass on the slopes beside the way, tufts of a few blades.
    const P = [], C = [], N = [], r = GROW.dice(9); for (let i = 0; i < 11; i++) { const a = r() * TAU, d = r() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d, h = r.in(0.28, 0.72), l = r.in(0.08, 0.32), w = 0.035, b = r() * TAU, dx = Math.cos(b), dz = Math.sin(b), t = r.in(0.8, 1.15); P.push(x - dz * w, -0.05, z + dx * w, x + dz * w, -0.05, z - dx * w, x + dx * l, h, z + dz * l); C.push(0.10 * t, 0.135 * t, 0.03 * t, 0.10 * t, 0.135 * t, 0.03 * t, 0.30 * t, 0.32 * t, 0.11 * t); for (let k = 0; k < 3; k++) N.push(0, 1, 0); }
    const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const sets = new Map(), n = phone ? 7000 : 13000, Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) { const s = R.in(-40, L + 160), u = R() ** 1.6, side = R(), q = side < 0.42 ? EDGE[1] + 0.9 + 17 * u : side < 0.84 ? EDGE[0] - 0.9 - 17 * u : R.in(2.0, 6.0); if (onSpan(s, 8) || s < hole + 2) continue; const [x, z] = at(s, q), k = Math.floor(s / 80); if (wet(x, z)) continue; if (!sets.has(k)) sets.set(k, []); sets.get(k).push([x, z, R.in(0.7, 1.5), R() * TAU]); }
    for (const l of sets.values()) { const im = own(new THREE.InstancedMesh(g, M.grass, l.length)); l.forEach(([s, z, k, a], i) => im.setMatrixAt(i, X.compose(new THREE.Vector3(s, ground(s, z), z), Q.setFromAxisAngle(up, a), new THREE.Vector3(k, k, k)))); im.computeBoundingSphere(); im.receiveShadow = true; im.userData.near = 130; scene.add(im); }
  }
  return { scene, clock, place, free() { for (const x of done) x.dispose?.(); scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); scene.clear(); } };
}

// ---------------------------------------------------------------------------
// The traffic. Everyone keeps a steady speed; places are worked out from the time alone, so a ride is the same every time.
//   [kind, colour, second colour, lane, metres ahead of us at the start, m/s]
// ---------------------------------------------------------------------------
const FLOW = [
  ['container', '#f1efe9', '#1f5f8b', OUT, 62, 21.5], ['taptap', '#c8102e', '#1c5fa8', OUT, 118, 21.5], ['bus', '#f4f2ec', '#0f7a78', OUT, 172, 21.5], ['sedan', '#8d1b24', '', OUT, 232, 21.5], ['boxtruck', '#e3b23c', '#c8102e', OUT, 330, 21.5],
  ['sedan', '#c9ced2', '', IN, 48, 28.6], ['suv', '#24282c', '', IN, 150, 28.2], ['pickup', '#f4f2ec', '', OUT, -46, 21.9], ['van', '#f4f2ec', '', IN, -44, 26],
];
const COMING = [
  [IN, 27.5, [['suv', '#f4f2ec'], 120, ['sedan', '#2f5d8a'], 95, ['pickup', '#6d7f73'], 160, ['suv', '#a3202c'], 110, ['van', '#c9ced2'], 175]],
  [OUT, 22.5, [['boxtruck', '#f1efe9', '#2c7a55'], 85, ['taptap', '#1c5fa8', '#c8102e'], 70, ['taptap', '#f2b632', '#2c7a55'], 105, ['bus', '#e9e6dc', '#c8102e'], 120, ['container', '#a3202c', '#e0a526'], 95, ['pickup', '#33383d'], 80, ['taptap', '#2c7a55', '#d9713a'], 105]],
];
const TRAIN = { v: 48, coaches: 5 };

// How far along a stretch we are after t seconds. The car keeps its speed; the train is slow in the tunnel and picks up speed once it is out.
function pace(def) {
  const L = def.to - def.from; if (!def.at) return { time: L / SPEED, s: (t) => 20 + SPEED * t, t: (s) => (s - 20) / SPEED };
  const v = (s) => (def.hole ? mix(def.slow, def.at, smooth((s - (def.hole - def.from) - 10) / 260)) : def.at), T = [0]; for (let i = 1; i <= L + 200; i++) T.push(T[i - 1] + 1 / v(19.5 + i));
  return { time: T[L], t: (s) => T[clamp(Math.round(s - 20), 0, L)], s(t) { if (t <= 0) return 20 + t * v(20); let a = 0, b = T.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] > t) b = m; else a = m; } return 20 + a + (t - T[a]) / (T[b] - T[a]); } };
}

// ---------------------------------------------------------------------------
// The ride
// ---------------------------------------------------------------------------
export async function openRoad(host, { route = 30, train = false, phone = matchMedia('(max-width: 760px)').matches, calm = false, onTime = () => {}, onWay = () => {}, onPlace = () => {}, onEnd = () => {}, onLost = () => {}, onFar = () => {}, km: first = null } = {}) {
  // `kind(true)` changes from car to train while we ride, `kind(false)` back. `km`: start there on the line, or at the nearest place we have.
  // `onWay(km)`: where we are; `onFar({ km, train })`: somebody zoomed out as far as it goes.
  const LISTS = [RIDES[route].stretches, RIDES[route].train].map((l) => l?.map((d) => ({ ...d, signs: RIDES[route].signs }))); train &&= !!LISTS[1];
  let RIDE = LISTS[+train]; const mouth = { value: -1e9 }, tunnel = RIDE.some((d) => d.hole);
  const cv = document.createElement('canvas'); cv.className = 'road-canvas';
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio || 1, phone ? 2 : 1.75), dead = false;
  renderer.setPixelRatio(ratio); renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.prepend(cv);
  const kept = [], keep = (x) => (kept.push(x), x), off = [], on = (t, k, f, o) => { t.addEventListener(k, f, o); off.push(() => t.removeEventListener(k, f, o)); };
  const [saved, plan, rivers, stone, gravel, power, coach, mast] = await Promise.all([RIDES[route].saved ? fetch(`data/${RIDES[route].saved}?v=20261231a`).then((r) => r.json()) : null, fetch('data/plan.geojson?v=20261231a').then((r) => r.json()), fetch('data/rivers.geojson?v=20261231a').then((r) => r.json()), image('assets/textures/concrete-diff.jpg'), image('assets/textures/ballast-diff.jpg'), model('train-power-car'), model('train-trailer-car'), model('catenary-mast', false)]);
  // Where the first station moved along its line (source/station-moves.json), the stretch the route gave up goes back in front here:
  // the metres of RIDES stay where they were made. `skip`: its length, taken off again for everything the page hears about km.
  // `saved`: the line as it was when the metres of the ride were chosen (docs/low-tunnel-31.md); the route itself has moved since.
  const own = saved?.line ?? plan.features.find((f) => f.properties.id === route && f.properties.kind === 'route').geometry.coordinates, lead = saved ? saved.lead : plan.features.find((f) => f.properties.lead?.includes(route))?.geometry.coordinates;
  const line = lead ? [...lead, ...own.slice(1)] : own, skip = lead ? lead.slice(1).reduce((s, p, i) => s + Math.hypot((p[0] - lead[i][0]) * 111320 * Math.cos((p[1] * Math.PI) / 180), (p[1] - lead[i][1]) * 110574), 0) : 0;
  const std = (o) => keep(new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.9, side: THREE.DoubleSide, ...o })), tex = (t) => keep(t);
  const M = { road: std({ map: tex(roadPicture()), roughness: 0.86 }), concrete: std({ map: tex(concretePicture(stone)) }), ballast: std({ map: tex(trackPicture(gravel)), roughness: 1 }), steel: std({ color: 0xa9b0b3, roughness: 0.42 }), rail: std({ color: 0x8b8a88, roughness: 0.35 }), bits: std({ vertexColors: true, roughness: 0.6 }), back: std({ color: 0x8b9194 }), grass: std({ vertexColors: true, roughness: 1 }), bush: std({ vertexColors: true, roughness: 1 }), mast };
  if (tunnel) { M.panel = std({ color: 0xe6e4dc, roughness: 0.45 }); M.lamp = keep(new THREE.MeshBasicMaterial({ color: 0xfff1d6 })); for (const m of [M.road, M.concrete, M.ballast, M.steel, M.rail, M.bits, M.panel]) lampLight(m, mouth); }
  for (const q of [power, coach, mast]) for (const [g, m] of q.parts) kept.push(g, m);
  for (const q of [power, coach]) for (const [, m] of q.parts) if (/shell|accent|glass/.test(m.name)) { gloss(m, 0.9); m.roughness = 0.35; }
  if (tunnel) for (const m of new Set([power, coach].flatMap((q) => q.parts.map((p) => p[1])))) lampLight(m, mouth);
  if (dead) return null;

  // --- vehicles ---
  const wheel = keep((() => { // tyre, rim and five spokes; radius 1, width 1
    const L = (pts, col) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 22).toNonIndexed(); g.deleteAttribute('uv'); const c = new THREE.Color(col), k = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < k.length; i += 3) k.set([c.r, c.g, c.b], i); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); return g.rotateX(Math.PI / 2); };
    const spoke = (z) => Array.from({ length: 5 }, (_, i) => { const g = new THREE.BoxGeometry(0.17, 0.56, 0.05).translate(0, 0.33, z).rotateZ((i / 5) * TAU).toNonIndexed(); g.deleteAttribute('uv'); const k = new Float32Array(g.attributes.position.count * 3).fill(0.55); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); return g; });
    return mergeGeometries([L([[0.62, -0.5], [0.9, -0.5], [1, -0.4], [1, 0.4], [0.9, 0.5], [0.62, 0.5]], '#2a2c2f'), L([[0.66, -0.505], [0.6, -0.5], [0.57, -0.3], [0.02, -0.3]], '#3a3d40'), L([[0.02, 0.3], [0.57, 0.3], [0.6, 0.5], [0.66, 0.505]], '#3a3d40'), ...spoke(0.42), ...spoke(-0.42)]);
  })());
  const cast = [], shapes = new Map();
  const make = (kind, c, c2, to) => {
    const id = `${kind}|${c}|${c2 ?? ''}|${to ?? ''}`; if (!shapes.has(id)) { const v = VEHICLES[kind](c, c2 || c, to); v.small = bits(v.bits); kept.push(v.small); for (const [g, m] of v.meshes) { if (tunnel) lampLight(m, mouth); kept.push(g, m, m.map); } shapes.set(id, v); }
    const v = shapes.get(id), g = new THREE.Group(); for (const [a, m] of [...v.meshes, [v.small, M.bits]]) { const o = new THREE.Mesh(a, m); o.castShadow = o.receiveShadow = true; g.add(o); }
    const dark = new THREE.Mesh(BLOB, blobMat); dark.scale.set(v.len * 1.12, 1, v.wide * 1.35); dark.position.y = 0.025; g.add(dark);
    cast.push({ g, v }); return g;
  };
  const BLOB = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), blobMat = keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  { const [c, g] = canvas(64, 64), px = g.createImageData(64, 64); for (let i = 0; i < 4096; i++) { const x = Math.abs((i % 64) / 31.5 - 1), y = Math.abs((i >> 6) / 31.5 - 1), d = Math.hypot(Math.max(0, x - 0.72), Math.max(0, y - 0.6)) / 0.3; px.data[i * 4 + 3] = 165 * (1 - smooth(d)); } g.putImageData(px, 0, 0); blobMat.map = keep(picture(c)); }
  const me = make('suv', '#1d4f86'), flow = []; for (const [k, c, c2, lane, d, v] of FLOW) { flow.push({ g: make(k, c, c2), lane, d, v }); await breathe(); }
  const coming = []; for (const [lane, v, list] of COMING) { let d = 0; const row = []; for (const q of list) { if (typeof q === 'number') d += q; else { row.push({ g: make(q[0], q[1], q[2], q[0] === 'bus' ? RIDES[route].back : undefined), lane: -lane, d, v }); await breathe(); } } for (const o of row) coming.push({ ...o, loop: d }); }
  let count = 0; for (const { v } of cast) count += v.axles.length * 2 * (v.dual ? 1 : 1);
  const wheels = keep(new THREE.InstancedMesh(wheel, M.bits, count)); wheels.castShadow = true; wheels.frustumCulled = false;
  const cars = [], trainG = new THREE.Group(); let trainLen = 0;
  for (let i = 0; i < TRAIN.coaches + 2; i++) { const end = i === 0 || i === TRAIN.coaches + 1, src = end ? power : coach, g = new THREE.Group(); for (const [a, m] of src.parts) { const o = new THREE.Mesh(a, m); o.castShadow = true; g.add(o); } g.userData = { at: trainLen + src.length / 2, turn: i === TRAIN.coaches + 1 }; trainLen += src.length + 0.5; trainG.add(g); cars.push(g); }

  // The cab: a desk, the frame of the windscreen; metres from the driver's eye, X ahead.
  const cab = new THREE.Group(); cab.visible = false; if (LISTS[1]) {
    const o = new THREE.Mesh(keep(bits([['box', '#23282c', 0.55, -1.5, -1.6, 1.5, -0.62, 1.6], ['box', '#30373c', 0.5, -0.62, -1.6, 1.0, -0.57, 1.6], ...[-0.3, 0, 0.3].flatMap((z) => [['box', '#14181b', 0.9, -0.6, z - 0.12, 0.98, -0.47, z + 0.12], ['box', '#7f9aa6', 0.89, -0.58, z - 0.1, 0.9, -0.49, z + 0.1]]), ['ball', '#c8102e', 0.7, -0.53, 0.5, 0.035], ['box', '#e6e8e9', -0.6, 1.0, -1.6, 1.5, 1.3, 1.6], ...both((k) => [['tube', '#dfe2e4', [1.35, -0.7, k * 1.3], [0.95, 1.1, k * 1.2], 0.07, 8], ['box', '#dfe2e4', -0.8, -1.5, k > 0 ? 1.55 : -1.6, 1.5, -0.45, k > 0 ? 1.6 : -1.55]])])), M.bits); cab.add(o); }
  // --- sky, light, and the stretch we are in ---
  const dome = skyDome(renderer), sun = new THREE.DirectionalLight(0xfff1da, 3.0), BOX = 34; dome.scale.setScalar(1.5);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -BOX, right: BOX, top: BOX, bottom: -BOX, near: 1, far: 190 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2;
  const cast3 = [dome, me, wheels, trainG, cab, ...flow.map((o) => o.g), ...coming.map((o) => o.g), sun, sun.target, new THREE.HemisphereLight(0xeaf4ff, 0x8f8468, 1.2), skyLight()];
  const camera = new THREE.PerspectiveCamera(50, 1, 0.12, 24000); let ways, lasts, begins, time;
  const reckon = () => { ways = RIDE.map(pace); lasts = ways.map((w) => w.time); begins = lasts.map((_, i) => lasts.slice(0, i).reduce((x, y) => x + y, 0)); time = lasts.reduce((x, y) => x + y, 0); }; reckon();
  const sites = new Map(), siteOf = (i) => { const k = `${RIDE[i].from}/${RIDE[i].to}`; if (!sites.has(k)) { const job = site(RIDE[i], line, rivers); job.catch(() => sites.delete(k)); sites.set(k, job); } return sites.get(k); };
  let S = null, world = null, scene = null, def = null, now3 = -1;
  // Frees the stretch we leave before the next one is built, so only one is ever in memory.
  async function enter(i) {
    const next = await siteOf(i); if (dead) return;
    if (world) { scene.remove(...cast3); world.free(); world = null; }
    const turn = Math.PI / 2 - next.brg; next.sun = SUN.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -turn); dome.rotation.y = -turn;
    const w = await build(RIDE[i], next, renderer, phone, M); if (dead) { w.free(); return; }
    S = next; world = w; scene = w.scene; def = RIDE[i]; now3 = i; scene.add(...cast3); scene.fog = new THREE.FogExp2(HAZE, 0.00012); mouth.value = S.hole > 0 ? S.at(S.hole, 0)[0] : -1e9;
    flow.forEach((o, k) => { if (k < 5) { const q = FLOW[(k + def.shift) % 5]; o.at = q[4] + def.ahead; } else o.at = o.d; });
  }
  const NOSE = trainLen; // our train: its tail is at s, its nose this far ahead
  // The moment of this ride at a km of the line; `i`: stay in that stretch, else the nearest one.
  const momentAt = (km, i) => { const s = (k) => km * 1000 + skip - RIDE[k].from - (train ? NOSE : 0); i ??= RIDE.map((d, k) => [Math.max(20 - s(k), s(k) - (d.to - d.from) - 20, 0), k]).sort((a, b) => a[0] - b[0])[0][1]; return [i, begins[i] + clamp(ways[i].t(s(i)), 0, Math.max(0, lasts[i] - 5))]; };
  let clock = 0, i0 = 0; if (first !== null) [i0, clock] = momentAt(first);
  await enter(i0); if (dead) return null;

  // --- one moment of the ride ---
  const mat = new THREE.Matrix4(), rot = new THREE.Matrix4(), eul = new THREE.Euler(), v3 = new THREE.Vector3();
  const heading = (s, extra = 0) => S.yaw(s) + extra, pitch = (s) => Math.atan((S.level(s + 3) - S.level(s - 3)) / 6);
  const set = (g, s, r, back = false, y = 0, yaw = 0) => { const [x, z] = S.at(s, r); g.position.set(x, S.level(s) + y, z); g.userData.s = s; g.userData.r = r; g.rotation.set(0, heading(s, yaw) + (back ? Math.PI : 0), (back ? -1 : 1) * pitch(s), 'YXZ'); };
  const lane = (t) => (def.out === undefined ? (def.start === IN0 ? IN : OUT) : IN + (OUT - IN) * (1 - smooth((t - def.out) / 3.6) + smooth((t - def.back) / 4)));
  const look = { yaw: 0, up: 0, held: false };
  // Zoom: 1 = as built, more = further away. In the cab and on the seat only the lens changes, and mildly.
  const FAR = 3.5, NEAR = 0.55, zoom = { out: 1, seat: 1, outTo: 1, seatTo: 1, far: false };
  function zoomBy(f) {
    if (inside) zoom.seatTo = clamp(zoom.seatTo * f, 0.65, 1.12); else { zoom.outTo = clamp(zoom.outTo * f, NEAR, FAR); const far = zoom.outTo >= FAR - 0.001; if (far && !zoom.far) onFar({ km: km(), train }); zoom.far = far; }
    if (calm) { zoom.out = zoom.outTo; zoom.seat = zoom.seatTo; } wake(); return { nearest: inside ? zoom.seatTo <= 0.651 : zoom.outTo <= NEAR + 0.001, farthest: inside ? zoom.seatTo >= 1.119 : zoom.far };
  }
  const lens = (fov, z) => (z === 1 ? fov : (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * z) * 360) / TAU);
  // Zoomed or turned, the eye may come over other lanes or the railway: there it stays above what drives. In the tunnel it stays under the lining.
  const over = (r, own) => { const p = (a, b) => smooth((r - a) / 1.4) * (1 - smooth((r - b + 1.4) / 1.4)); return Math.max(4.9 * p(ROAD - HALF - 2.4, ROAD + HALF + 2.4) * (own === null ? 1 : smooth((Math.abs(r - own) - 0.7) / 0.9)), 5.4 * p(RAIL - 5.6, RAIL + 5.6)); };
  const lining = (r, c, w, y0, y1) => y0 + (y1 - y0) * Math.sqrt(Math.max(0, 1 - ((r - c) / w) ** 2)) - 0.45; let inside = false, ease = 0, size = '', busy = false;
  const built = (x) => !def.free || (x > -190 && x < S.end - 12); // a `free` stretch: nothing drives where no road is drawn
  function light(base, wide, ahead, f = new THREE.Vector3(1, 0, 0)) { // the shadows follow, `wide` metres to each side
    if (sun.shadow.camera.right !== wide) { Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide }); sun.shadow.camera.updateProjectionMatrix(); }
    const c = v3.copy(base).addScaledVector(f, ahead), grid = (2 * wide) / sun.shadow.mapSize.x; sun.target.position.set(Math.round(c.x / grid) * grid, base.y, Math.round(c.z / grid) * grid); sun.position.copy(sun.target.position).addScaledVector(S.sun, 95); sun.target.updateMatrixWorld();
    for (const o of scene.children) if (o.userData.near) o.visible = o.boundingSphere.center.distanceTo(camera.position) < o.userData.near;
  }
  function roll() {
    let i = 0; for (const { g, v } of cast) { g.updateMatrixWorld(); const spin = -((def.free ? g.userData.s : g.position.x) * (Math.abs(g.rotation.y) > 1.5 ? -1 : 1)) / v.r; for (const x of v.axles) for (const k of [-1, 1]) { rot.makeRotationZ(spin).scale(v3.set(v.r, v.r, v.dual?.includes(v.axles.indexOf(x)) ? 0.52 : 0.24)).setPosition(x, v.r, k * (v.track - (v.dual?.includes(v.axles.indexOf(x)) ? 0.12 : 0))); wheels.setMatrixAt(i++, g.visible ? mat.multiplyMatrices(g.matrixWorld, rot) : mat.makeScale(0, 0, 0)); } } wheels.instanceMatrix.needsUpdate = true;
  }
  // The eye must not end up inside the hill, outside the tunnel or in its wall.
  function ownTrain(t, s) {
    // The cars on the road beside us keep their own speed; they are around us in the middle of the open part.
    const T = lasts[now3], t1 = def.hole ? T * 0.72 : T * 0.5, s1 = ways[now3].s(t1) + 60;
    const drive = (g, at, v, r) => { const x = s1 + at + v * (t - t1); g.visible = Math.abs(x - s) < 900 && built(x); set(g, x, ROAD + r); };
    drive(me, 0, SPEED, IN); for (const o of flow) drive(o.g, o.at, o.lane === IN ? SPEED : 21.5, o.lane); // one speed per lane: nobody runs into the next
    for (const o of coming) { const x = ((((o.d - o.v * t - (s - 20)) % o.loop) + o.loop) % o.loop), p = s + x - 60; o.g.visible = built(p); set(o.g, p, ROAD + o.lane, true); }
    roll();
    const k = ease > 0.5 ? 1 : 0, R0 = RAIL - TRACK, nose = s + NOSE; cars.forEach((g, i) => { const x = nose - g.userData.at; g.visible = built(x) && !(k && i === 0); set(g, x, R0, g.userData.turn, 0.6); });
    const tall = clamp((1.1 - camera.aspect) / 0.6, 0, 1), P = (q, d, r, y) => { const [x, z] = S.near(q, d, r); return new THREE.Vector3(x, S.level(q + d) + y, z); }, shake = calm ? 0 : 0.004; let base, wide = BOX;
    cab.visible = !!k;
    if (k) { // The driver's eye, just behind the windscreen.
      const q = nose - 2.6, a = S.yaw(q) + clamp(look.yaw, -1.1, 1.1); base = P(q, 0, R0, 0.6); camera.position.copy(base); camera.position.y += 2.75 + Math.sin(t * 9) * shake;
      cab.position.copy(camera.position); cab.rotation.set(0, S.yaw(q), pitch(q), 'YXZ'); v3.set(Math.cos(a), pitch(q) - 0.04 - look.up * 0.5, -Math.sin(a)).multiplyScalar(40).add(camera.position); camera.fov = lens(mix(56, 72, tall), zoom.seat);
      if (S.hole > 0) renderer.toneMappingExposure = 1 + 0.45 * smooth((S.hole - 4 - q) / 45); else renderer.toneMappingExposure = 1;
    } else { // Behind the last coach and a little to one side: over the strip between the railway and the road, in the tunnel over the other track.
      const back = mix(16, 24, tall), cs = s - back, out = S.hole > 0 ? smooth((cs - S.hole - 14) / 90) : 1, r = mix(RAIL + TRACK + 0.4, 2.8, out), h = mix(4.3, mix(5.6, 6.6, tall), out), e = P(s, -back, r, h), to = P(s, mix(40, 46, out), mix(R0 + 1, mix(9, 11.6, tall), out), mix(2.4, 1.6, out)); base = P(s, 14, R0, 0);
      const z = zoom.out; if (z !== 1) { const c = P(s, 12, r, 1.4); e.sub(c).multiplyScalar(z).add(c); if (z > 1.9) wide = 78; }
      const Q = def.side, G = (i) => mix(Q[i], Q[i + 1], tall), u = s + S.ref; let fov = mix(46, 60, tall), up = 0;
      if (Q) { up = smooth((u - Q[0]) / Q[1]) * (1 - smooth((u - Q[2]) / Q[3])); if (up) { const far = P(s, -G(4), G(8), G(6)); far.y = S.level(s) + G(6); if (z !== 1) { const c = P(s, 20, RAIL, 1); far.sub(c).multiplyScalar(z > 1 ? 1 + (z - 1) * 0.5 : z).add(c); } e.lerp(far, up); to.lerp(P(s, G(10), RAIL + G(14), G(12)), up); fov = mix(fov, G(16), up); base.lerp(P(s, 50, R0, 0), up); if (up > 0.05) wide = 78; } }
      const a = look.yaw * (up > 0.5 ? 0.6 : 1); if (a) { e.sub(base).applyAxisAngle(Y, a).add(base); to.lerp(base, Math.min(1, Math.abs(a) * 0.8)); } e.y += look.up * 6 + Math.sin(t * 6.3) * shake;
      const [es, er] = S.lie(e.x, e.z); if (z !== 1 || a) e.y = Math.max(e.y, S.level(es) + over(er, null)); if (es > S.hole) { if (out > 0 || z !== 1 || a) e.y = Math.max(e.y, S.ground(e.x, e.z) + 2.2); }
      if (S.hole > 0) { const q = 1 - smooth((es - S.hole) / 14); if (q) { const cr = clamp(er, RAIL - 4.9, RAIL + 4.9), [x, zz] = S.at(es, cr); e.x = mix(e.x, x, q); e.z = mix(e.z, zz, q); e.y = mix(e.y, clamp(e.y, S.level(es) + 1.6, S.level(es) + Math.min(5.6, lining(cr, RAIL, 5.9, 3.6, 8.9))), q); } renderer.toneMappingExposure = 1 + 0.45 * smooth((S.hole - 4 - es) / 45); } else renderer.toneMappingExposure = 1;
      camera.position.copy(e); v3.copy(to); camera.fov = fov;
    }
    camera.lookAt(v3); dome.position.set(camera.position.x, -40, camera.position.z); light(base, wide, 14);
  }
  function pose() {
    const t = clock - begins[now3], s = ways[now3].s(t); world.clock.value = t; if (train) return ownTrain(t, s); cab.visible = false; me.visible = true;
    const r = ROAD + lane(t), sway = Math.atan((lane(t + 0.1) - lane(t - 0.1)) / 0.2 / SPEED); set(me, s, r, false, 0, -sway);
    for (const o of flow) { const x = s - SPEED * t + o.at + o.v * t; o.g.visible = Math.abs(x - s) < 900 && built(x); set(o.g, x, ROAD + o.lane); }
    for (const o of coming) { const x = ((((o.d - (o.v + SPEED) * t) % o.loop) + o.loop) % o.loop); const p = s + x - 60; o.g.visible = built(p); set(o.g, p, ROAD + o.lane, true); }
    const w = def.train.to, nose = s + 4 + (w * (def.train.v ?? TRAIN.v) - SPEED) * (t - def.train.meet); for (const g of cars) { const x = nose - w * g.userData.at; g.visible = x > s - 260 && x < s + 1300 && built(x); set(g, x, RAIL - w * TRACK, g.userData.turn !== (w < 0), 0.6); }
    roll();
    // The eye: behind and above the car, or at the windscreen over the bonnet. Looking around turns it about the car.
    const tall = clamp((1.1 - camera.aspect) / 0.6, 0, 1), k = smooth(ease), yaw = heading(s) + look.yaw, base = me.position, f = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), z = zoom.out, d = mix(mix(9.6, 13.2, tall) * z, -0.5, k), h = mix((mix(3.2, 4.5, tall) + look.up * 5) * Math.max(z, 0.72), 1.62, k), shake = calm ? 0 : 0.006;
    camera.position.set(base.x, base.y, base.z).addScaledVector(f, -d); camera.position.y += h + Math.sin(t * 11) * shake + Math.sin(t * 6.3) * shake;
    const [cs, cr] = S.lie(camera.position.x, camera.position.z); camera.position.y = Math.max(camera.position.y, S.level(cs) + 0.7);
    if (z !== 1 || look.yaw) { camera.position.y = Math.max(camera.position.y, S.level(cs) + over(cr, ROAD + lane(t)) * (1 - k)); if (cs > S.hole) camera.position.y = Math.max(camera.position.y, S.ground(camera.position.x, camera.position.z) + 1.6 * (1 - k)); }
    // In the tunnel the eye stays between its walls; it gets used to the dark, so daylight outside looks brighter.
    if (S.hole > 0) { const q = 1 - smooth((cs - S.hole) / 14); if (q) { const [x, z] = S.at(cs, clamp(cr, ROAD + 1.1, ROAD + HALF - 0.1)); const er = clamp(cr, ROAD + 1.1, ROAD + HALF - 0.1), top = S.level(cs) + Math.min(5.6, lining(er, ROAD + (HALF + 1.3) / 2, (HALF + 0.5) / 2, 3.3, 7.5)); camera.position.set(mix(camera.position.x, x, q), mix(camera.position.y, Math.min(camera.position.y, top), q), mix(camera.position.z, z, q)); } }
    renderer.toneMappingExposure = S.hole > 0 ? 1 + 0.45 * smooth((S.hole - 4 - cs) / 45) : 1;
    v3.copy(base).addScaledVector(f, mix(22, 40, k)); v3.y = base.y + pitch(s) * mix(18, 40, k) * Math.cos(look.yaw) + mix(mix(1.5, 1.9, tall), 1.45 - look.up * 20, k); camera.fov = mix(mix(46, 60, tall), lens(mix(52, 64, tall), zoom.seat), k); camera.lookAt(v3);
    // At the bridge the camera behind the car rises to one side, over the water, and comes back.
    const R = def.rise, T = (i) => mix(R[i], R[i + 1], tall), u = s + S.ref; let rise = 0, eye = null, to = null, fov = 0;
    if (S.span) { rise = smooth((s - S.span[0] + 150) / 130) * (1 - smooth((s - S.span[1] - 5) / 120)); eye = [-mix(36, 40, tall), mix(9.5, 10, tall), ROAD - HALF - mix(19, 17, tall)]; to = [mix(14, 9, tall), mix(-0.5, 0.5, tall), ROAD + mix(0, 3, tall)]; fov = mix(46, 54, tall); }
    if (R) { rise = smooth((u - R[0]) / R[1]) * (1 - smooth((u - R[2]) / R[3])); eye = [-T(4), T(6), T(8)]; to = [T(10), T(12), ROAD + T(14)]; fov = T(16); }
    rise *= 1 - k; if (rise) { const [ex, ez] = S.near(s, eye[0], eye[2]), [tx, tz] = S.near(s, to[0], to[2]); const e = new THREE.Vector3(ex, S.level(s) + eye[1], ez); const a = look.yaw * 0.6, c = base; e.sub(c).multiplyScalar(z > 1 ? 1 + (z - 1) * 0.5 : z).applyAxisAngle(Y, a).add(c); if (z !== 1 || a) { const [es, er] = S.lie(e.x, e.z); e.y = Math.max(e.y, S.level(es) + over(er, null)); } if (def.free) e.y = Math.max(e.y, S.ground(e.x, e.z) + 2.5); camera.position.lerp(e, rise); v3.lerp(new THREE.Vector3(tx, S.level(s) + to[1], tz), rise); camera.fov = mix(camera.fov, fov, rise); camera.lookAt(v3); }
    dome.position.set(camera.position.x, -40, camera.position.z);
    light(base, rise > 0.05 || z > 1.9 ? 78 : BOX, rise > 0.05 ? 30 : 18, f);
  }
  function paint() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1, k = `${w}/${h}/${ratio}`; if (k !== size) { size = k; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    if (!world) return; pose(); camera.updateProjectionMatrix(); renderer.render(scene, camera);
  }
  // A soft cut: the picture fades into the haze, the next stretch is built behind it, and the picture comes back.
  const veil = document.createElement('div'); veil.className = 'road-veil'; veil.style.cssText = `position:absolute;inset:0;background:#c9dbe6;opacity:0;pointer-events:none;transition:opacity ${calm ? 0 : 0.6}s`; cv.after(veil);
  async function cut(i) {
    if (busy) return; busy = true; veil.style.opacity = 1; onPlace(RIDE[i].key); onWay((RIDE[i].from + 20 - skip) / 1000);
    try { await new Promise((ok) => setTimeout(ok, calm ? 0 : 620)); await enter(i); if (dead) return; look.yaw = look.up = 0; if (i) clock = Math.max(clock, begins[i]); paint(); await new Promise((ok) => setTimeout(ok, 250)); } catch (e) { if (!dead) { console.error('Road ride:', e); onLost(); } return; } finally { busy = false; }
    veil.style.opacity = 0; last = performance.now(); slow = []; wake();
  }
  const km = () => (def.from + ways[now3].s(clock - begins[now3]) + (train ? NOSE : 0) - skip) / 1000; // where we are on the plan's line
  // Car or train: the picture fades, and the other one goes on at the same place of the line.
  async function kind(to) {
    if (!LISTS[+to]) return train; while (busy && !dead) await new Promise((ok) => setTimeout(ok, 80)); if (dead || to === train) return train;
    busy = true; veil.style.opacity = 1; try { await new Promise((ok) => setTimeout(ok, calm ? 0 : 620)); if (dead) return train; const at = km(), old = RIDE[now3].from; train = to; RIDE = LISTS[+to]; reckon(); clock = momentAt(at, now3)[1]; if (RIDE[now3].from !== old) await enter(now3); else def = RIDE[now3]; if (dead) return train; look.yaw = look.up = 0; ease = inside ? 1 : 0; paint(); onWay(km()); onTime(clock, time); } catch (e) { if (!dead) { console.error('Road ride:', e); onLost(); } return train; } finally { busy = false; }
    veil.style.opacity = 0; last = performance.now(); slow = []; wake(); return train;
  }
  // The train is long: from behind it to the cab the picture fades instead of flying past all coaches.
  const blink = () => { const o = veil.animate?.([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 720 }); return o; };
  let going = false, last = 0, raf = 0, slow = [], tries = 0; const stats = { frames: [] };
  function frame(now) {
    raf = 0; if (dead) return; const real = now - last, dt = clamp(real, 0, 100) / 1000; last = now;
    if (going && !busy) { clock = Math.min(time, clock + dt); if (now3 < RIDE.length - 1 && clock >= begins[now3 + 1] - 0.7) cut(now3 + 1); else if (now3 < RIDE.length - 1 && clock > begins[now3 + 1] - 12) siteOf(now3 + 1).catch(() => {}); } const goal = inside ? 1 : 0; ease = calm ? goal : clamp(ease + Math.sign(goal - ease) * dt * 1.4, 0, 1); if (Math.abs(goal - ease) < 0.02) ease = goal;
    let moving = false; for (const k of ['out', 'seat']) { const d = zoom[`${k}To`] - zoom[k]; if (Math.abs(d) < 0.002) zoom[k] = zoom[`${k}To`]; else { zoom[k] += d * (1 - Math.exp(-dt * 9)); moving = true; } }
    if (!look.held && going) { const q = Math.exp(-dt * 1.1); look.yaw *= q; look.up *= q; }
    if (!busy) paint(); if (real < 400 && !busy) stats.frames.push(real); if (stats.frames.length > 4000) stats.frames.splice(0, 2000);
    // Too slow: a little less sharp, then simpler shadows.
    if (going && !busy && real < 400) { slow.push(real); if (slow.length === 50) { const m = slow.sort((a, b) => a - b)[25]; slow = []; if (m > 27 && tries < 3) { tries++; if (ratio > 1.1) ratio = Math.max(1, ratio * 0.78); else { renderer.shadowMap.enabled = false; sun.castShadow = false; } } } }
    onTime(clock, time); onWay(km()); if (going && clock >= time) { going = false; onEnd(); }
    if (going || look.held || moving || ease !== goal) run();
  }
  const run = () => { if (!raf && !dead) { raf = requestAnimationFrame(frame); } };
  const wake = () => { if (!raf) { last = performance.now(); run(); } };
  // One finger looks around, two fingers zoom; the wheel zooms too.
  let hold = null, wide2 = 0; const fingers = new Map(), spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  on(cv, 'pointerdown', (e) => { if (fingers.size > 1) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture?.(e.pointerId); if (fingers.size === 2) { hold = null; wide2 = spread(); } else hold = { id: e.pointerId, x: e.clientX, y: e.clientY }; look.held = true; wake(); });
  on(cv, 'pointermove', (e) => { const q = fingers.get(e.pointerId); if (!q) return; q.x = e.clientX; q.y = e.clientY; if (fingers.size === 2) { const d = Math.max(20, spread()); zoomBy(wide2 / d); wide2 = d; return; } if (!hold || e.pointerId !== hold.id) return; look.yaw += ((e.clientX - hold.x) / host.clientWidth) * (inside ? 2 : 3.2); look.up = clamp(look.up + ((e.clientY - hold.y) / host.clientHeight) * 1.2, -0.3, 1); hold.x = e.clientX; hold.y = e.clientY; wake(); });
  for (const k of ['pointerup', 'pointercancel']) on(cv, k, (e) => { if (!fingers.delete(e.pointerId)) return; const [rest] = fingers; if (rest) hold = { id: rest[0], ...rest[1] }; else { hold = null; look.held = false; look.yaw = Math.atan2(Math.sin(look.yaw), Math.cos(look.yaw)); } });
  on(cv, 'wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0022))); }, { passive: false });
  on(window, 'resize', wake); on(document, 'visibilitychange', () => { if (!document.hidden) wake(); });
  on(cv, 'webglcontextlost', (e) => { e.preventDefault(); going = false; if (!dead) onLost(); });
  onPlace(RIDE[now3].key); onWay(km()); onTime(clock, time); paint();
  return {
    get time() { return time; }, renderer, stats, get begins() { return begins; }, route, kind, get train() { return train; }, get km() { return km(); }, zoom: zoomBy, get zoomed() { return { ...zoom }; }, get inside() { return inside; }, get scene() { return scene; }, get S() { return S; }, cars: () => cast.filter(({ g }) => g.visible).map(({ g, v }) => ({ s: g.userData.s, r: g.userData.r, len: v.len, wide: v.wide })), coaches: () => (trainG.children.filter((g) => g.visible).map((g) => ({ s: g.userData.s, r: g.userData.r, len: 25, wide: 3, tall: 4.7 }))), get camera() { return camera; }, get t() { return clock; }, get going() { return going; }, get ratio() { return ratio; },
    play() { if (clock >= time) { clock = 0; going = true; cut(0); } else { going = true; wake(); } }, pause() { going = false; },
    async seek(x, o = {}) { clock = clamp(x, 0, time - 0.01); const i = begins.findLastIndex((b) => clock >= b); if (i !== now3) { await enter(i); onPlace(RIDE[i].key); } Object.assign(look, { yaw: 0, up: 0 }, o); paint(); onTime(clock, time); onWay(km()); }, view(x) { inside = x ?? !inside; if (train && !calm) blink(); wake(); return inside; }, snap(x) { inside = x; ease = x ? 1 : 0; paint(); },
    dispose() { if (dead) return; dead = true; cancelAnimationFrame(raf); off.forEach((f) => f()); world?.free(); veil.remove(); for (const x of new Set(kept)) x.dispose?.(); dome.userData.rt.dispose(); dome.geometry.dispose(); dome.material.dispose(); sun.shadow.dispose?.(); wheels.dispose(); renderer.dispose(); renderer.forceContextLoss(); cv.remove(); },
  };
}
