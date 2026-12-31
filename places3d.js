// Places of the plan built entirely in the browser (own work, no model files except the palm and the bus):
//   town   a new town beside its station: streets, homes, shops, a school, a park
//   farm   a farm hub: packing hall, cold store, silos, greenhouses, trucks and fields
//   water  a wastewater treatment plant: basins, turning clarifiers, digesters, reed beds
//   dam    a small hydropower dam with its lake, spillway and powerhouse
//   clinic a small hospital: wards round a garden, emergency entrance, maternity, helicopter pad
//   campus a research and training campus: lecture blocks round a green, library, labs, trial fields
//   drink  a drinking water plant: settling basins, filters, covered reservoirs
//   port   the port at Port-au-Prince: quay and cranes, container yard, sheds, gate, port building
// walk3d.js builds the same places a second time, on its own canvas, to walk through at eye level (`ctx.walk`).
// Typical examples of what the plan proposes at that spot, not designs. models3d.js imports this file the first
// time the map is near one of them and draws the scene.
//
// Each place has its own frame in metres: u along `brg` (compass degrees), v to the left of it, h up.
// The ground (streets, gardens, painted lines, shadows) is one picture laid on the terrain; what stands on it is
// joined into one mesh per material. Every building stands at the ground height under it, read again while the
// terrain tiles arrive.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// The same "random" town every time.
function dice(seed) {
  let a = seed;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.seed = (n) => (a = n);
  r.pick = (l) => l[Math.floor(r() * l.length)];
  r.in = (lo, hi) => lo + (hi - lo) * r();
  return r;
}
const lin = new Map(); // colour → linear rgb
const rgb = (c) => { if (!lin.has(c)) { const k = new THREE.Color(c); lin.set(c, [k.r, k.g, k.b]); } return lin.get(c); };

// ---------------------------------------------------------------------------
// Pictures: facades, roofs, leaves
// ---------------------------------------------------------------------------
function picture(w, h, draw, { repeat = true, sharp = 2 } = {}) {
  const c = document.createElement('canvas');
  c.width = w * sharp; c.height = h * sharp;
  const g = c.getContext('2d');
  g.scale(sharp, sharp);
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const grain = (g, w, h, n, a, r) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${a * r()})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); } };
const TILE = 128; // one bay (3.6 m) by one floor (3.2 m)
function glass(g, x, y, w, h, r) {
  const q = g.createLinearGradient(x, y, x + w * 0.4, y + h);
  q.addColorStop(0, '#7f9cab'); q.addColorStop(0.45, '#40525e'); q.addColorStop(1, '#26333c');
  g.fillStyle = q; g.fillRect(x, y, w, h);
  if (r() < 0.45) { g.fillStyle = 'rgba(244,238,222,0.75)'; g.fillRect(x, y, w * r.in(0.15, 0.45), h); }
}
// 4 bays x 4 floors of windows, so neighbours differ. The wall is white here; each building brings its own colour.
const homes = () => picture(TILE * 4, TILE * 4, (g, W, H) => {
  const r = dice(7);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * TILE, y = j * TILE, door = (i + j) % 2 === 0;
    const ww = door ? 46 : 40, wx = x + (TILE - ww) / 2, wy = y + (door ? 26 : 32), wh = door ? 92 : 52;
    g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x, y + TILE - 5, TILE, 5); // floor line
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(wx - 4, wy - 6, ww + 8, 6); // shade under the lintel
    g.fillStyle = '#f6f3ea'; g.fillRect(wx - 5, wy - 3, ww + 10, wh + 6);
    glass(g, wx, wy, ww, wh, r);
    g.fillStyle = '#f6f3ea'; g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
    if (r() < 0.7) for (const k of [-1, 1]) { // louvred shutters
      const sx = k < 0 ? wx - 23 : wx + ww + 6;
      g.fillStyle = '#7d9a94'; g.fillRect(sx, wy - 2, 17, wh + 4);
      g.fillStyle = 'rgba(0,0,0,0.22)'; for (let s = wy; s < wy + wh; s += 5) g.fillRect(sx + 2, s, 13, 2);
    }
    if (!door) { g.fillStyle = '#e4dfd2'; g.fillRect(wx - 8, wy + wh + 2, ww + 16, 5); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(wx - 8, wy + wh + 7, ww + 16, 4); }
  }
  grain(g, W, H, 1500, 0.05, r);
});
// Shop fronts behind an arcade: glass, awnings, signs.
const shops = () => picture(TILE * 4, TILE, (g, W, H) => {
  const r = dice(11), awn = ['#c8102e', '#1f6f8b', '#e0a526', '#2c7a55'];
  g.fillStyle = '#efe9dc'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) {
    const x = i * TILE;
    glass(g, x + 12, 44, 104, 78, r);
    g.fillStyle = '#e9e4d6'; g.fillRect(x + 60, 44, 4, 78); g.fillRect(x + 12, 40, 104, 5);
    g.fillStyle = ['#23405a', '#7a2230', '#2b4b3a', '#5a4520'][i]; g.fillRect(x + 12, 12, 104, 18);
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(x + 26, 18, 48 + r() * 22, 6);
    for (let k = 0; k < 13; k++) { g.fillStyle = k % 2 ? '#fbf7ee' : awn[i]; g.fillRect(x + 12 + k * 8, 32, 8, 16); }
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + 12, 48, 104, 8);
  }
});
// One storey of rooms on an open gallery: a door and a louvred window in each bay (white wall, coloured by the building).
const rooms = () => picture(TILE * 4, TILE, (g, W, H) => {
  const r = dice(19); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) {
    const x = i * TILE; g.fillStyle = '#f6f3ea'; g.fillRect(x + 12, 26, 42, 102); g.fillStyle = ['#3f7f86', '#3f7f86', '#b0643c', '#3f7f86'][i]; g.fillRect(x + 16, 30, 34, 98);
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 21, 38, 24, 34); g.fillRect(x + 21, 80, 24, 38); g.fillStyle = '#e8d9a0'; g.fillRect(x + 45, 78, 3, 7);
    g.fillStyle = '#f6f3ea'; g.fillRect(x + 64, 34, 54, 56); glass(g, x + 68, 38, 46, 48, r); for (let s = 40; s < 86; s += 6) { g.fillStyle = 'rgba(244,240,226,0.75)'; g.fillRect(x + 68, s, 46, 2.4); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 62, 91, 58, 3); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, 121, 12, 7); g.fillRect(x + 54, 121, 74, 7);
  }
  grain(g, W, H, 500, 0.05, r);
});
// Ribbon windows of a modern block, 4 bays by one floor.
const ribbon = () => picture(TILE * 4, TILE, (g, W, H) => {
  const r = dice(23); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, H - 6, W, 6);
  for (let i = 0; i < 8; i++) { const x = i * 64; g.fillStyle = '#e8ebea'; g.fillRect(x, 30, 64, 62); glass(g, x + 3, 33, 58, 56, r); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(x + 3, 50, 58, 2.5); if (r() < 0.55) { g.fillStyle = 'rgba(238,234,220,0.85)'; g.fillRect(x + 3, 33, 58, 8 + r() * 24); } }
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 26, W, 4); g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(0, 93, W, 3); grain(g, W, H, 500, 0.05, r);
});
// A glass wall in a thin frame, 4 bays by one floor.
const curtain = () => picture(TILE * 4, TILE, (g, W, H) => {
  const r = dice(29); for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { glass(g, i * 64, j * 64, 64, 64, r); g.fillStyle = `rgba(190,220,232,${0.12 + r() * 0.22})`; g.fillRect(i * 64, j * 64, 64, 64); }
  g.fillStyle = '#eef1f0'; for (let i = 0; i <= 8; i++) g.fillRect(i * 64 - 2, 0, 4, H); for (const y of [0, 62, 124]) g.fillRect(0, y, W, 4);
});
// Ribbed metal: roofs, halls, silos (white; the colour comes from the building).
const ribs = () => picture(64, 64, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,0.24)'; g.fillRect(i * 16, 0, 3, 64); g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(i * 16 + 3, 0, 5, 64); }
});
const panels = () => picture(128, 64, (g) => {
  g.fillStyle = '#c9d0d6'; g.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 2; i++) { const q = g.createLinearGradient(i * 64, 0, i * 64 + 64, 64); q.addColorStop(0, '#29497c'); q.addColorStop(1, '#142646'); g.fillStyle = q; g.fillRect(i * 64 + 2, 2, 60, 60); }
  g.strokeStyle = 'rgba(180,205,235,0.35)'; for (let i = 0; i < 128; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.moveTo(0, i / 2); g.lineTo(128, i / 2); g.stroke(); }
});
const leaves = () => picture(128, 128, (g) => {
  const r = dice(5);
  for (let i = 0; i < 120; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 50, l = 150 + r() * 95;
    g.save(); g.translate(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); g.rotate(r() * TAU);
    g.fillStyle = `rgb(${l},${l},${l})`; g.beginPath(); g.ellipse(0, 0, 11, 5, 0, 0, TAU); g.fill(); g.restore();
  }
}, { repeat: false });
// Falling water: long streaks.
const falls = () => picture(128, 256, (g) => {
  const r = dice(3);
  g.fillStyle = '#d5e6ea'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 420; i++) { const w = 1 + r() * 3, y = r() * 256, l = 30 + r() * 90; g.fillStyle = `rgba(${r() < 0.4 ? '110,160,172' : '255,255,255'},${0.12 + r() * 0.35})`; const x = r() * 128; g.fillRect(x, y, w, l); g.fillRect(x, y - 256, w, l); }
});

let MATS = null;
function materials() {
  if (MATS) return MATS;
  const leaf = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; return m; }; // leaves are lit as one round crown, whichever side we see
  const L = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, vertexColors: true, side: THREE.DoubleSide, ...o });
  return (MATS = {
    plain: L({}), homes: L({ map: homes() }), shops: L({ map: shops() }), rooms: L({ map: rooms() }), ribbon: L({ map: ribbon(), roughness: 0.55 }), curtain: L({ map: curtain(), roughness: 0.25 }), ribs: L({ map: ribs(), roughness: 0.6 }),
    panel: L({ map: panels(), roughness: 0.3 }), falls: L({ map: falls(), roughness: 0.5 }),
    glass: L({ roughness: 0.18 }), water: L({ roughness: 0.14 }),
    leaf: leaf(L({ map: leaves(), alphaTest: 0.45 })), palm: leaf(L({})),
  });
}

// ---------------------------------------------------------------------------
// One place: joined geometry, its trees, its painted ground
// ---------------------------------------------------------------------------
class Place {
  constructor(ctx, K, brg) {
    Object.assign(this, { ctx, K });
    const b = (brg * Math.PI) / 180;
    this.U = [Math.sin(b), Math.cos(b)]; this.V = [-Math.cos(b), Math.sin(b)];
    this.scene = new THREE.Scene();
    K.lights(this.scene);
    this.root = new THREE.Group();
    this.root.rotation.y = Math.PI / 2 - b; // scene x = u, y = up, z = -v
    this.scene.add(this.root);
    this.bins = new Map(); this.owners = []; this.floors = []; this.feet = []; this.trees = []; this.palms = []; this.cars = [];
    this.sh = [K.SHADOW_DIR[0] * this.U[0] + K.SHADOW_DIR[1] * this.U[1], K.SHADOW_DIR[0] * this.V[0] + K.SHADOW_DIR[1] * this.V[1]];
    this.walk = !!ctx.walk; this.solid = []; this.skins = []; this.fleet = []; this.models = new Map(); this.props = new Map(); this.crowd = [];
    this.stand(0, 0);
  }
  en(u, v) { return [u * this.U[0] + v * this.V[0], u * this.U[1] + v * this.V[1]]; }
  ground(u, v) { return this.ctx.ground(this.en(u, v)); }
  // Everything added next stands at (u, v), turned by `rot` (radians, anticlockwise seen from above).
  // `half`: half its size, so it stands on the highest ground under it.
  // `pool`: [half length, half width, round?] of open water (not turned), so that no ground shows through the water:
  // on the map it stands above every bit of ground inside it; on foot and in the tour the ground is cut out (holes).
  stand(u, v, rot = 0, half = 0, pool = null) { this.at = [u, v, Math.cos(rot), Math.sin(rot)]; this.cell = this.walk ? `|${Math.round(u / 90)}/${Math.round(v / 90)}` : ''; this.owners.push([u, v, half, 0, pool]); return this; }
  // Like stand(), for a long building: x half its length, y half its depth. The floor clears the ground at every corner.
  seat(u, v, rot, x, y) { const c = Math.cos(rot), k = Math.sin(rot); return this.stand(u, v, rot, [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([a, b]) => [a * x * c - b * y * k, a * x * k + b * y * c])); }
  // For the ground drawn by walk3d.js and film3d.js: leaves it out inside the pools, up to the middle of their walls.
  holes() {
    const l = [...new Map(this.owners.filter((o) => o[4]).map(([u, v, , , [a, b, round]]) => [`${u}/${v}`, new THREE.Vector4(u, v, a - 0.25, (b - 0.25) * (round ? -1 : 1))])).values()];
    if (!l.length) return { head: '', body: '', uniforms: {} };
    return { uniforms: { uHole: { value: l } }, head: `uniform vec4 uHole[${l.length}];`, body: `for (int i = 0; i < ${l.length}; i++) { vec2 q = (vG - uHole[i].xy) / abs(uHole[i].zw); if (uHole[i].w < 0. ? dot(q, q) < 1. : max(abs(q.x), abs(q.y)) < 1.) discard; }` };
  }
  // The height of the ground something stands on.
  base(u, v, d = 0, pool = null) {
    let h = this.ground(u, v);
    if (Array.isArray(d)) for (const [a, b] of d) h = Math.max(h, this.ground(u + a, v + b)); // d = the corners of the building (see seat())
    else if (d) for (const [a, b] of [[-d, -d], [d, -d], [d, d], [-d, d]]) h = Math.max(h, this.ground(u + a * 0.7, v + b * 0.7));
    if (pool && !this.walk) for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) if (!pool[2] || i * i + j * j <= 64) h = Math.max(h, this.ground(u + (i / 8) * pool[0], v + (j / 8) * pool[1]));
    return h;
  }
  // Lets the page draw a picture between two steps, so building a place never freezes the screen.
  async breathe() {
    const now = performance.now();
    if (now - (this.tick ??= now) < 9) return;
    await new Promise((ok) => setTimeout(ok));
    this.tick = performance.now();
  }
  uv([x, y]) { const [u, v, c, s] = this.at; return [u + x * c - y * s, v + x * s + y * c]; }
  quad(mat, pts, color, uvs, shade) {
    mat += this.cell;
    let b = this.bins.get(mat);
    if (!b) this.bins.set(mat, (b = { p: [], n: [], t: [], c: [], ix: [], o: [] }));
    const w = pts.map(([x, y, h]) => { const q = this.uv([x, y]); return [q[0], h + this.dz, -q[1]]; });
    const [a, e, , d] = w, l = w.at(-1), A = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], B = [l[0] - a[0], l[1] - a[1], l[2] - a[2]];
    let N = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]];
    const m = Math.hypot(...N) || 1; N = N.map((k) => k / m);
    const base = b.p.length / 3, col = rgb(color), own = this.owners.length - 1;
    w.forEach((q, i) => { b.p.push(...q); b.n.push(...N); b.t.push(...(uvs?.[i] ?? [0, 0])); const k = shade?.[i] ?? 1; b.c.push(col[0] * k, col[1] * k, col[2] * k); b.o.push(own); });
    b.ix.push(base, base + 1, base + 2); if (d) b.ix.push(base, base + 2, base + 3);
  }
  // A box. `side`: material of the walls; windows get one picture tile per 3.6 m bay and 3.2 m floor.
  box(x0, y0, x1, y1, h0, h1, color, { side = 'plain', top = color, topMat = 'plain', bay = 3.6, floor = 3.2, tiles = 4, sides = 'NESW', dark = 0.8, foot = true } = {}) {
    const wall = (ax, ay, bx, by) => {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / bay)) / tiles, f = (h1 - h0) / floor / (side === 'homes' ? 4 : 1), k = side === 'homes' ? Math.floor(Math.abs(ax * 7 + ay * 3)) / 4 : 0;
      this.quad(side, [[ax, ay, h0], [bx, by, h0], [bx, by, h1], [ax, ay, h1]], color, [[k, 0], [k + n, 0], [k + n, f], [k, f]], [dark, dark, 1, 1]);
    };
    if (sides.includes('S')) wall(x0, y0, x1, y0);
    if (sides.includes('E')) wall(x1, y0, x1, y1);
    if (sides.includes('N')) wall(x1, y1, x0, y1);
    if (sides.includes('W')) wall(x0, y1, x0, y0);
    if (top) this.quad(topMat, [[x0, y0, h1], [x1, y0, h1], [x1, y1, h1], [x0, y1, h1]], top, [[0, 0], [(x1 - x0) / 4, 0], [(x1 - x0) / 4, (y1 - y0) / 4], [0, (y1 - y0) / 4]]);
    if (foot && h1 > 0.6) this.foot([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], h1);
    this.block([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], h0, h1);
    return this;
  }
  // Something a walker cannot pass through.
  // Floors, steps and landings: whoever walks here stands on them instead of sinking in (see floorAt, set by raise()).
  floor(x0, y0, x1, y1, z) { this.floors.push([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => this.uv(p)), this.owners.length - 1, z + (this.dz ?? 0)]); return this; }
  // Once the buildings stand at their height: how high each floor is above the ground, and an edge where it is too high to step up.
  raise() {
    const G = 8, cells = new Map(), inside = (P, u, v) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > v) !== (P[j][1] > v) && u < ((P[j][0] - P[i][0]) * (v - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    for (const [P, o, z] of this.floors) {
      const f = [P, this.owners[o][3] + z], U = P.map((p) => Math.floor(p[0] / G)), V = P.map((p) => Math.floor(p[1] / G));
      for (let i = Math.min(...U); i <= Math.max(...U); i++) for (let j = Math.min(...V); j <= Math.max(...V); j++) { const k = `${i}/${j}`; if (cells.has(k)) cells.get(k).push(f); else cells.set(k, [f]); }
    }
    this.floorAt = (u, v) => { const l = cells.get(`${Math.floor(u / G)}/${Math.floor(v / G)}`); if (!l) return 0; let top = -1e9; for (const [P, h] of l) if (h > top && inside(P, u, v)) top = h; return top < -1e8 ? 0 : Math.max(0, top - this.ground(u, v)); };
    if (!this.walk || this.edged) return; this.edged = true;
    for (const [P, o, z] of this.floors) {
      const top = this.owners[o][3] + z, cu = P.reduce((s, p) => s + p[0], 0) / P.length, cv = P.reduce((s, p) => s + p[1], 0) / P.length;
      P.forEach((a, i) => {
        const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.2)); if (L < 0.2) return;
        let q = [(b[1] - a[1]) / L, (a[0] - b[0]) / L]; if ((cu - a[0]) * q[0] + (cv - a[1]) * q[1] > 0) q = [-q[0], -q[1]];
        const at = (t, d) => [a[0] + (b[0] - a[0]) * t + q[0] * d, a[1] + (b[1] - a[1]) * t + q[1] * d];
        for (let k = 0; k < n; k++) { const m = at((k + 0.5) / n, 0.2); if (top - this.ground(...m) - this.floorAt(...m) > 0.6) this.solid.push([at(k / n, 0), at((k + 1) / n, 0), at((k + 1) / n, -0.06), at(k / n, -0.06)]); }
      });
    }
  }
  block(pts, h0, h1) { if (this.walk && h0 < 1 && h1 > 1.15) this.solid.push(pts.map((p) => this.uv(p))); }
  foot(pts, h) { this.feet.push([pts.map((p) => this.uv(p)), h]); }
  // Plinth: walls that run down into the ground on a slope.
  plinth(x0, y0, x1, y1, h = 0.5, color = '#b8b2a4') { if (h > 0.1 && h < 1.15) this.floor(x0, y0, x1, y1, h); return this.box(x0, y0, x1, y1, -5, h, color, { foot: false, dark: 1 }); }
  // Pitched roof, ridge along x (or y), with eaves.
  gable(x0, y0, x1, y1, h, rise, color, { over = 0.5, wall = '#fff', along = 'x', mat = 'ribs' } = {}) {
    const f = along === 'x' ? (x, y, z) => [x, y, z] : (x, y, z) => [y, x, z];
    const [a0, b0, a1, b1] = along === 'x' ? [x0, y0, x1, y1] : [y0, x0, y1, x1];
    const m = (b0 + b1) / 2, t = (a1 - a0) / 2.4, e = (over * rise) / ((b1 - b0) / 2), l = 1.5;
    this.quad(mat, [f(a0 - over, b0 - over, h - e), f(a1 + over, b0 - over, h - e), f(a1 + over, m, h + rise), f(a0 - over, m, h + rise)], color, [[0, 0], [t, 0], [t, l], [0, l]]);
    this.quad(mat, [f(a1 + over, b1 + over, h - e), f(a0 - over, b1 + over, h - e), f(a0 - over, m, h + rise), f(a1 + over, m, h + rise)], color, [[0, 0], [t, 0], [t, l], [0, l]]);
    for (const x of [a0, a1]) this.quad('plain', [f(x, b0, h), f(x, b1, h), f(x, m, h + rise)], wall);
    this.foot([f(a0, m - 1, 0), f(a1, m - 1, 0), f(a1, m + 1, 0), f(a0, m + 1, 0)].map((p) => p.slice(0, 2)), h + rise);
    return this;
  }
  hip(x0, y0, x1, y1, h, rise, color, over = 0.6) {
    const X0 = x0 - over, X1 = x1 + over, Y0 = y0 - over, Y1 = y1 + over, m = (y0 + y1) / 2, r = (Y1 - Y0) / 2;
    const A = [X0 + r, m, h + rise], B = [X1 - r, m, h + rise], t = (X1 - X0) / 2.4;
    this.quad('ribs', [[X0, Y0, h], [X1, Y0, h], B, A], color, [[0, 0], [t, 0], [t - 1, 1], [1, 1]]);
    this.quad('ribs', [[X1, Y1, h], [X0, Y1, h], A, B], color, [[0, 0], [t, 0], [t - 1, 1], [1, 1]]);
    this.quad('ribs', [[X1, Y0, h], [X1, Y1, h], B], color, [[0, 0], [3, 0], [1.5, 1]]);
    this.quad('ribs', [[X0, Y1, h], [X0, Y0, h], A], color, [[0, 0], [3, 0], [1.5, 1]]);
    return this;
  }
  // Upright round thing: walls between two radii (a cylinder, a cone or a slope), optional lid.
  round(x, y, r0, r1, h0, h1, color, { n = 28, mat = 'plain', lid = null, lidMat = 'plain', turns = 12, foot = true, dark = 0.8 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, p = (t, r, h) => [x + Math.cos(t) * r, y + Math.sin(t) * r, h];
      this.quad(mat, [p(a, r0, h0), p(b, r0, h0), p(b, r1, h1), p(a, r1, h1)], color, [[(i / n) * turns, 0], [((i + 1) / n) * turns, 0], [((i + 1) / n) * turns, 1], [(i / n) * turns, 1]], [dark, dark, 1, 1]);
      if (lid) this.quad(lidMat, [[x, y, h1], p(a, r1, h1), p(b, r1, h1)], lid);
    }
    { const k = r0 > 5 ? 24 : 10, R = r0 / Math.cos(Math.PI / k), rim = Array.from({ length: k }, (_, i) => [x + Math.cos((i / k) * TAU) * R, y + Math.sin((i / k) * TAU) * R]);
      if (h1 - h0 > 0.8) this.block(rim, h0, h1);
      if (lid && r0 > 2 && h1 > 0 && h1 < 1.15) this.floors.push([rim.map((p) => this.uv(p)), this.owners.length - 1, h1]); }
    if (foot && h1 > 0.6) this.foot(Array.from({ length: 14 }, (_, i) => [x + Math.cos((i / 14) * TAU) * r0, y + Math.sin((i / 14) * TAU) * r0]), h1);
    return this;
  }
  dome(x, y, r, h0, rise, color, n = 24) {
    for (let j = 0; j < 5; j++) { const a = (j / 5) * (Math.PI / 2), b = ((j + 1) / 5) * (Math.PI / 2); this.round(x, y, r * Math.cos(a), Math.max(0.01, r * Math.cos(b)), h0 + rise * Math.sin(a), h0 + rise * Math.sin(b), color, { n, foot: false, dark: 1 }); }
    return this;
  }
  // A pipe between two points.
  pipe(a, b, r, color, n = 10) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(-d.y, d.x, 0); if (s.length() < 0.01) s.set(1, 0, 0); s.normalize();
    const t = new THREE.Vector3().crossVectors(d, s), p = (q, i) => { const w = (i / n) * TAU, c = Math.cos(w) * r, e = Math.sin(w) * r; return [q[0] + s.x * c + t.x * e, q[1] + s.y * c + t.y * e, q[2] + s.z * c + t.z * e]; };
    for (let i = 0; i < n; i++) this.quad('plain', [p(a, i), p(a, i + 1), p(b, i + 1), p(b, i)], color);
    return this;
  }
  // A pipe that follows the ground: each joint stands at its own height.
  hose(pts, r, h, color, n = 10) {
    let last = null;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      if (h - r < 1.7 && h + r > 0.5) { const e = r + 0.1, q = (p, k) => [p[0] + s[0] * k * e, p[1] + s[1] * k * e]; this.at = [0, 0, 1, 0]; this.block([q(a, -1), q(b, -1), q(b, 1), q(a, 1)], 0, 2); }
      this.stand(...a); const A = last ?? this.owners.length - 1; this.stand(...b); const B = (last = this.owners.length - 1); this.at = [0, 0, 1, 0];
      const p = (q, k) => { const w = (k / n) * TAU, c = Math.cos(w) * r; return [q[0] + s[0] * c, q[1] + s[1] * c, h + Math.sin(w) * r]; };
      for (let k = 0; k < n; k++) { this.quad('plain', [p(a, k), p(a, k + 1), p(b, k + 1), p(b, k)], color, null, [k, k + 1, k + 1, k].map((j) => 0.8 + 0.2 * Math.sin((j / n) * TAU))); this.bins.get('plain' + this.cell).o.splice(-4, 4, A, A, B, B); }
    }
    return this;
  }
  // A smooth body: ovals [x, y, h, half width, half height] joined along x.
  loft(rings, color, { n = 12, mat = 'plain', y = 0 } = {}) {
    for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) {
      const p = ([x, , h, w, t], k) => [x, y + rings[j][1] + Math.cos((k / n) * TAU) * w, h + Math.sin((k / n) * TAU) * t], A = rings[j - 1], B = rings[j];
      this.quad(mat, [p(A, i), p(A, i + 1), p(B, i + 1), p(B, i)], typeof color === 'function' ? color(j, i / n) : color);
    }
    return this;
  }
  dz = 0; // lifts or sinks what is drawn next
  // Solar panels in rows on a flat roof or the ground, tilted to the south.
  solar(x0, y0, x1, y1, h, row = 2.4) {
    if (h < 1.2) this.block([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0, 2);
    for (let y = y0 + 0.4; y + 1.5 < y1; y += row) this.quad('panel', [[x0, y, h + 0.25], [x1, y, h + 0.25], [x1, y + 1.6, h + 0.85], [x0, y + 1.6, h + 0.85]], '#ffffff', [[0, 0], [(x1 - x0) / 3.4, 0], [(x1 - x0) / 3.4, 1], [0, 1]]);
    return this;
  }
  tree(u, v, s = 1) { this.trees.push([u, v, s]); }
  car(u, v, a, color) { this.fleet.push([u, v, a, color]); if (this.walk) { const c = Math.cos(a), k = Math.sin(a); this.solid.push([[-2.1, -0.9], [2.1, -0.9], [2.1, 0.9], [-2.1, 0.9]].map(([x, y]) => [u + x * c - y * k, v + x * k + y * c])); } }
  // A model file, many times: `a` turns it like everything else here.
  model(name, u, v, a = 0, s = 1) { if (!this.models.has(name)) this.models.set(name, []); this.models.get(name).push([u, v, a, s]); }
  // Street furniture and other small things, built once and repeated (see PROPS).
  prop(name, u, v, a = 0, s = 1) {
    if (!this.props.has(name)) this.props.set(name, []); this.props.get(name).push([u, v, a, s]);
    const q = PROPS[name].solid; if (this.walk && q) { const c = Math.cos(a) * s, k = Math.sin(a) * s; this.solid.push([[-q[0], -q[1]], [q[0], -q[1]], [q[0], q[1]], [-q[0], q[1]]].map(([x, y]) => [u + x * c - y * k, v + x * k + y * c])); }
  }
  // A sign with words: from (x0, y0) to (x1, y1) seen from its front, between two heights.
  sign(text, x0, y0, x1, y1, h0, h1, { bg = '#23405a', ink = '#ffffff', font = 700 } = {}) {
    const N = 16, k = `${text}|${bg}|${ink}`;
    if (!this.words) { const c = document.createElement('canvas'); c.width = c.height = 1024; this.words = { c, g: c.getContext('2d'), at: new Map() }; }
    const { c, g, at } = this.words;
    if (!at.has(k)) {
      const i = at.size % (N * 2), x = (i % 2) * 512, y = (i >> 1) * 64; at.set(k, [x, y]);
      g.fillStyle = bg; g.fillRect(x, y, 512, 64); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      const wide = Math.hypot(x1 - x0, y1 - y0) / (h1 - h0) / 8; // how much the picture is stretched on this board
      let z = 46; do { g.font = `${font} ${z}px Archivo, Helvetica, Arial, sans-serif`; z -= 2; } while (g.measureText(text).width * 1 > 480 * Math.max(wide, 0.3) && z > 12);
      g.save(); g.translate(x + 256, y + 34); g.scale(1 / Math.max(wide, 0.3), 1); g.fillText(text, 0, 0); g.restore();
    }
    const [x, y] = at.get(k), e = 1.5 / 1024, a = x / 1024 + e, b = (x + 512) / 1024 - e, t = 1 - y / 1024 - e, d = 1 - (y + 64) / 1024 + e;
    this.quad('words', [[x0, y0, h0], [x1, y1, h0], [x1, y1, h1], [x0, y0, h1]], '#ffffff', [[a, d], [b, d], [b, t], [a, t]]);
  }
  // Someone standing (one point) or walking up and down a path.
  person(...path) { this.crowd.push(path); return path; }
  staff(color, ...path) { path.c = color; this.crowd.push(path); }

  // The painted ground: `draw(g)` works in u, v metres. Shadows of everything that stands here are added on top.
  async paint(id, [u0, v0, u1, v1], ppm, fade, draw) {
    // Shadows of everything that stands here, solid black (the caller lays them over once, so they never add up).
    const shadows = (k) => {
      k.fillStyle = '#000';
      for (const [pts, h] of this.feet) {
        const l = h * this.K.SHADOW_LEN, all = [...pts, ...pts.map((p) => [p[0] + this.sh[0] * l, p[1] + this.sh[1] * l])];
        const o = hull(all); k.beginPath(); o.forEach((p, i) => k[i ? 'lineTo' : 'moveTo'](...p)); k.fill();
      }
      for (const [u, v, z] of [...this.trees, ...this.palms.map(([a, b, q]) => [a, b, q * 0.6])]) { const l = 4.5 * z * this.K.SHADOW_LEN; k.beginPath(); k.ellipse(u + this.sh[0] * l, v + this.sh[1] * l, 3.6 * z, 3 * z, Math.atan2(this.sh[1], this.sh[0]), 0, TAU); k.fill(); }
    };
    this.ground0 = { bounds: [u0, v0, u1, v1], shadows, draw: (g, view) => { this.r?.seed(4711); VIEW = view; draw(g); VIEW = null; } };
    if (this.walk) return;
    const W = Math.round((u1 - u0) * ppm), H = Math.round((v1 - v0) * ppm);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const frame = (k, z) => k.setTransform(ppm * z, 0, 0, -ppm * z, -u0 * ppm * z, v1 * ppm * z);
    frame(g, 1);
    this.ground0.draw(g, null);
    // Shadows: drawn solid at half size (soft edges when enlarged), then laid over once, so they never add up.
    const s = document.createElement('canvas'); s.width = W >> 1; s.height = H >> 1;
    const k = s.getContext('2d'); frame(k, 0.5); shadows(k);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.46; g.globalCompositeOperation = 'source-atop'; g.drawImage(s, 0, 0, W, H); g.globalAlpha = 1;
    // Outside the painted parts the shadows still fall on the photo.
    g.globalCompositeOperation = 'destination-over'; g.globalAlpha = 0.4; g.drawImage(s, 0, 0, W, H); g.globalAlpha = 1;
    // The edges melt into the photo.
    if (fade) {
      g.globalCompositeOperation = 'destination-out'; const open = this.skin ? 3 : 4; // a skin's lower side joins another one: no melting there
      const f = fade * ppm;
      for (const [x, y, w, h, gx0, gy0, gx1, gy1] of [[0, 0, f, H, 0, 0, f, 0], [W - f, 0, f, H, W, 0, W - f, 0], [0, 0, W, f, 0, 0, 0, f], [0, H - f, W, f, 0, H, 0, H - f]].slice(0, open)) { const q = g.createLinearGradient(gx0, gy0, gx1, gy1); q.addColorStop(0, '#000'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(x, y, w, h); }
    }
    if (this.skin) return this.skin(c);
    const { map } = this.ctx, corner = (u, v) => this.ctx.toLngLat(this.en(u, v)).toArray();
    // As a picture file in memory, not a live canvas: the map can put a picture back by itself after a phone has
    // taken the graphics memory away; a canvas it cannot.
    const file = await new Promise((ok) => c.toBlob(ok));
    c.width = s.width = 1;
    if (map.getSource(id)) return;
    this.painted = { id, url: URL.createObjectURL(file) };
    map.addSource(id, { type: 'image', url: this.painted.url, coordinates: [corner(u0, v1), corner(u1, v1), corner(u1, v0), corner(u0, v0)] });
    map.addLayer({ id, type: 'raster', source: id, minzoom: 13, paint: { 'raster-fade-duration': 0, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 13.8, 1] } }, map.getLayer('models-3d') ? 'models-3d' : undefined);
  }

  // Joins everything up. `move(time)`: what turns or drives.
  async finish({ move, t0 = 0 } = {}) {
    const M = { ...materials() }, meshes = [];
    if (this.words) { const t = new THREE.CanvasTexture(this.words.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.board = M.words = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, vertexColors: true, side: THREE.DoubleSide }); }
    const things = [...this.props].map(([name, list]) => copies(list, propParts(this, name), this.root, this.walk));
    for (const [name, b] of this.bins) {
      const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
      g.setAttribute('position', F(b.p, 3)); g.setAttribute('normal', F(b.n, 3)); g.setAttribute('uv', F(b.t, 2)); g.setAttribute('color', F(b.c, 3));
      g.setIndex(b.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.ix), 1) : b.ix);
      const m = new THREE.Mesh(g, M[name.split('|')[0]]); m.frustumCulled = m.castShadow = m.receiveShadow = this.walk; this.root.add(m);
      meshes.push({ g, y0: g.attributes.position.array.filter((_, i) => i % 3 === 1), o: Uint32Array.from(b.o) });
      await this.breathe();
    }
    this.bins.clear();
    const leafy = this.trees.length ? forest(this.trees, this.root, M, this.walk) : null;
    const palmy = this.palms.length ? palmGrove(this.palms, this.root, M, this.walk, this.litePalms) : null;
    const kit = [];
    for (const [name, list] of this.models) {
      const model = await this.K.loadModel(name); model.updateMatrixWorld(true);
      model.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); im.frustumCulled = false; im.castShadow = im.receiveShadow = this.walk; im.userData = { m: o.matrixWorld.clone(), list }; this.root.add(im); kit.push(im); });
    }
    const cars = this.fleet.length ? parkedCars(this.fleet, this.root, this.walk) : null, walkers = this.crowd.length ? people(this) : null;
    const X = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), P = new THREE.Vector3();
    const settle = () => {
      for (const w of this.owners) w[3] = this.base(w[0], w[1], w[2], w[4]);
      this.raise();
      for (const { g, y0, o } of meshes) { const a = g.attributes.position; for (let i = 0; i < o.length; i++) a.array[i * 3 + 1] = y0[i] + this.owners[o[i]][3]; a.needsUpdate = true; if (this.walk) g.computeBoundingSphere(); }
      cars?.((u, v) => this.ground(u, v)); for (const t of things) t((u, v) => this.ground(u, v));
      leafy?.((u, v) => this.ground(u, v)); palmy?.((u, v) => this.ground(u, v)); for (const f of this.skins) f();
      for (const im of kit) { im.userData.list.forEach(([u, v, a, s], i) => im.setMatrixAt(i, X.compose(P.set(u, this.ground(u, v), -v), Q.setFromAxisAngle(Y, a), S.setScalar(s)).multiply(im.userData.m))); im.instanceMatrix.needsUpdate = true; }
    };
    await this.ctx.heights?.(700);
    let last = null;
    return {
      scene: this.scene, t0,
      update: (time) => {
        // Heights are exact from the start: only a change of the map's height scale (or flat map) moves things.
        const k = this.ctx.scale();
        if (k !== last) { last = k; settle(); }
        const t = this.ctx.reducedMotion ? 0 : time;
        move?.(t);
        walkers?.(t);
      },
      still: !move && !walkers,
      place: this, forest: leafy,
      free: () => {
        this.root.traverse((o) => { if (![...this.models.keys(), ''].includes(o.userData.keep)) o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); });
        const { map } = this.ctx;
        if (this.painted && map.getLayer(this.painted.id)) map.removeLayer(this.painted.id);
        if (this.painted && map.getSource(this.painted.id)) map.removeSource(this.painted.id);
        if (this.painted) URL.revokeObjectURL(this.painted.url);
        this.board?.map.dispose(); this.board?.dispose(); this.drop?.();
      },
    };
  }
  // A loop of streets that vehicles follow, keeping right. `pts` in u, v; returns a function (metres) → [u, v, angle].
  route(pts) {
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cum.at(-1), raw = (s) => { s = ((s % L) + L) % L; let i = 1; while (cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1]); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; };
    return (s) => { const a = raw(s - 3.5), b = raw(s + 3.5), an = Math.atan2(b[1] - a[1], b[0] - a[0]); return [(a[0] + b[0]) / 2 + Math.sin(an) * 2, (a[1] + b[1]) / 2 - Math.cos(an) * 2, an]; };
  }
}
function hull(p) {
  p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (l) => { const r = []; for (const q of l) { while (r.length > 1 && x(r.at(-2), r.at(-1), q) <= 0) r.pop(); r.push(q); } r.pop(); return r; };
  return [...half(p), ...half(p.reverse())];
}

// Broad-leaved trees: a trunk, a dark heart and leaf cards round it, lit as one round crown. Three shapes, many copies.
const shapes = new Map();
function treeShape(k, cards) {
  const id = `${k}/${cards}`;
  if (shapes.has(id)) return shapes.get(id);
  const r = dice(40 + k), p = [], n = [], t = [], c = [], ix = [], q = { p: [], n: [], c: [], ix: [] };
  const H = [4.3, 5.2, 3.9][k], RX = [3.6, 3.0, 4.4][k], RY = [2.5, 3.3, 2.0][k];
  // A crown of several round masses, so its outline is uneven like a mango or an almond tree's.
  const lobes = [[0, 0.25, 0, 0.72], ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU + r(), d = r.in(0.45, 0.62); return [Math.cos(a) * d, r.in(-0.35, 0.3), Math.sin(a) * d, r.in(0.4, 0.56)]; })];
  const put = (b, v, m, col) => { b.p.push(...v); b.n.push(...m); b.c.push(...col); return b.p.length / 3 - 1; };
  const bark = rgb('#6d5842');
  for (let i = 0; i < 6; i++) { const f = (j, rad, h) => { const a = (j / 6) * TAU; return put(q, [Math.cos(a) * rad, h, Math.sin(a) * rad], [Math.cos(a), 0, Math.sin(a)], bark); }; const a = f(i, 0.26, -0.6), b = f(i + 1, 0.26, -0.6), d = f(i + 1, 0.2, H - 0.5), e = f(i, 0.2, H - 0.5); q.ix.push(a, d, b, a, e, d); }
  const core = new THREE.IcosahedronGeometry(1, 0), cp = core.attributes.position;
  for (const [x, y, z, w] of lobes) { const first = q.p.length / 3; for (let i = 0; i < cp.count; i++) { const v = [cp.getX(i), cp.getY(i), cp.getZ(i)]; put(q, [(x + v[0] * w * 0.72) * RX, H + (y + v[1] * w * 0.72) * RY, (z + v[2] * w * 0.72) * RX], v, rgb(v[1] < -0.2 ? '#3f5c2a' : '#4b6c33')); q.ix.push(first + i); } }
  for (let i = 0; i < cards; i++) {
    const y = 1 - 1.6 * r(), a = r() * TAU, s = Math.sqrt(Math.max(0, 1 - y * y)), o = [Math.cos(a) * s, y, Math.sin(a) * s], [lx, ly, lz, lw] = lobes[i % lobes.length], d = lw * r.in(0.86, 1.06);
    const m = [(lx + o[0] * d) * RX, H + (ly + o[1] * d) * RY, (lz + o[2] * d) * RX], z = r.in(0.55, 1.0);
    const N = new THREE.Vector3(...o), T = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(N).normalize(), B = new THREE.Vector3().crossVectors(N, T).addScaledVector(N, r() - 0.5).normalize();
    const tone = 0.42 + 0.58 * clamp(((m[1] - H) / RY) * 0.5 + 0.5, 0, 1) + r.in(-0.1, 0.1), g = rgb(r.pick(['#7a9a48', '#69893f', '#88a650'])).map((v) => v * tone), up = new THREE.Vector3(o[0], o[1] + 0.35, o[2]).normalize().toArray(), base = p.length / 3;
    for (const [i1, j1] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(m[0] + (T.x * i1 + B.x * j1) * z, m[1] + (T.y * i1 + B.y * j1) * z, m[2] + (T.z * i1 + B.z * j1) * z); n.push(...up); c.push(...g); t.push((i1 + 1) / 2, (j1 + 1) / 2); }
    ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = (b, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(b.ix); return g; };
  const out = [geo({ p, n, c, ix }, t), geo(q)];
  shapes.set(id, out);
  return out;
}
function forest(trees, root, M, walk) {
  const small = matchMedia('(max-width: 760px)').matches, sets = new Map();
  // On the map: one set per shape. For a walk: also one per 90 m square, so what is behind you is not drawn.
  trees.forEach((t, i) => { const k = (i * 7) % 3, id = walk ? `${k}|${Math.round(t[0] / 90)}/${Math.round(t[1] / 90)}` : `${k}`; if (!sets.has(id)) sets.set(id, []); sets.get(id).push([...t, i]); });
  const parts = [...sets].map(([id, list]) => ({ id, list, k: +id[0] })).map(({ list, k }) => ({ list, im: treeShape(k, small ? 90 : 170).map((g, i) => { const im = new THREE.InstancedMesh(g, i ? M.plain : M.leaf, list.length); im.frustumCulled = im.castShadow = !!walk; im.receiveShadow = !!walk && !!i; im.userData.leaf = !i; root.add(im); return im; }) }));
  const X = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();
  for (const { list, im } of parts) list.forEach(([, , , i], j) => { const w = 0.72 + ((i * 37) % 45) / 100; im[0].setColorAt(j, tint.setRGB(w, w, w * 0.95)); });
  return (ground) => { for (const { list, im } of parts) { list.forEach(([u, v, s, i], j) => { X.compose(new THREE.Vector3(u, ground(u, v), -v), Q.setFromAxisAngle(Y, i * 1.7), new THREE.Vector3(s, s, s)); for (const m of im) m.setMatrixAt(j, X); }); for (const m of im) { m.instanceMatrix.needsUpdate = true; if (walk) m.computeBoundingSphere(); } } };
}

// A coconut palm, drawn here: a slim ringed trunk, a round crown of arching leaves from the young upright ones to the
// old hanging ones, each with its two rows of leaflets as real shapes (no cut-out picture, so nothing flickers).
// Two shapes, about 3,700 triangles each, in one piece: one draw per group of palms.
// `lite`: half the leaflets, twice as wide, for a place with many palms seen from the air on a phone.
function palmShape(k, lite) {
  const id = `palm${k}${lite ? 'lite' : ''}`;
  if (shapes.has(id)) return shapes.get(id);
  const r = dice(70 + k), p = [], n = [], c = [], ix = [], H = 7.7, lean = [0.55, 0.35][k];
  const put = (v, m, col) => { p.push(v.x, v.y, v.z); n.push(m.x, m.y, m.z); c.push(...col); return p.length / 3 - 1; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
  // Trunk: swollen foot, a gentle curve, rings where old leaves fell.
  const N = 9, R = 14, mid = (t) => V(-lean * (1 - t) ** 2, t * H, 0.12 * Math.sin(t * Math.PI)), bark = rgb('#a3927c');
  for (let j = 0; j <= R; j++) { const t = j / R, o = mid(t), w = 0.125 + 0.05 * (1 - t) + 0.13 * Math.exp(-t * 16), tone = (j % 2 ? 0.82 : 1.02) * (0.86 + 0.14 * (1 - t)); if (!j) o.y = -0.6;
    for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, m = V(Math.cos(a), 0, Math.sin(a)), q = put(o.clone().addScaledVector(m, w), m, bark.map((x) => x * tone)); if (i && j) ix.push(q, q - 1, q - N - 2, q, q - N - 2, q - N - 1); } }
  // Coconuts, half hidden under the leaves.
  const nut = new THREE.IcosahedronGeometry(1, 1).attributes.position;
  for (let i = 0; i < (lite ? 0 : 4); i++) { const a = i * 1.6 + r(), o = V(Math.cos(a) * 0.23, H - 0.17 - r() * 0.12, Math.sin(a) * 0.23), col = rgb(r.pick(['#7d8a3c', '#94863f', '#7a5a34'])), f = p.length / 3; for (let j = 0; j < nut.count; j++) { const m = V(nut.getX(j), nut.getY(j), nut.getZ(j)); put(V(o.x + m.x * 0.125, o.y + m.y * 0.16, o.z + m.z * 0.125), m, col); ix.push(f + j); } }
  // Leaves: `age` 0 is the newest, straight up; 1 the oldest, hanging.
  const LEAVES = 21, PAIRS = lite ? 11 : 24, STEPS = lite ? 4 : 8;
  for (let i = 0; i < LEAVES; i++) {
    const age = (i + 0.5) / LEAVES, a = i * 2.39996 + r.in(-0.15, 0.15), out = V(Math.cos(a), 0, Math.sin(a)), L = (2.7 + 1.35 * Math.sin(Math.min(1, age * 1.5) * 1.57)) * r.in(0.94, 1.06);
    const e0 = 1.38 - 1.5 * age ** 0.85 + r.in(-0.08, 0.08), bend = 0.75 + 0.75 * Math.sin(Math.min(1, age * 1.4) * 1.57) + r.in(-0.1, 0.1), side0 = V(-out.z, 0, out.x), twist = r.in(-0.35, 0.35);
    const base = rgb(age < 0.2 ? '#8fae4a' : age > 0.86 ? '#94934a' : r.pick(['#5f8a3a', '#6b9440', '#557f38'])), pts = [], tan = []; let o = V(out.x * 0.08, H - 0.04, out.z * 0.08);
    const F = 48; for (let j = 0; j <= F; j++) { const s = j / F, e = e0 - bend * s ** 1.35 * 1.25, d = out.clone().multiplyScalar(Math.cos(e)).addScaledVector(UP, Math.sin(e)); pts.push(o.clone()); tan.push(d); o.addScaledVector(d, L / F); }
    const at = (s) => { const x = clamp(s, 0, 1) * F, j = Math.min(F - 1, Math.floor(x)); return [pts[j].clone().lerp(pts[j + 1], x - j), tan[j]]; };
    const rib = base.map((x, q) => x * 0.5 + rgb('#b9b06a')[q] * 0.5);
    for (let j = 0; j <= STEPS; j++) { const [q, d] = at(j / STEPS), up = side0.clone().cross(d).normalize(), w = 0.045 * (1 - 0.85 * (j / STEPS)); if (up.y < 0) up.negate(); const x = put(q.clone().addScaledVector(side0, -w), up, rib); put(q.clone().addScaledVector(side0, w), up, rib); if (j) ix.push(x - 2, x - 1, x + 1, x - 2, x + 1, x); }
    for (let j = 0; j < PAIRS; j++) for (const k1 of [-1, 1]) {
      const s = 0.1 + 0.9 * ((j + 0.5 + r.in(-0.25, 0.25)) / PAIRS), [q, d] = at(s), up = side0.clone().cross(d).normalize(); if (up.dot(out) < 0 && up.y < 0) up.negate();
      const l = (0.34 + 0.62 * Math.sin(Math.min(1, s * 1.5 + 0.12) * 2.2) - 0.3 * s * s) * r.in(0.88, 1.1), w = (lite ? 0.125 : 0.062) * (0.8 + 0.35 * Math.sin(s * Math.PI));
      const dir = side0.clone().multiplyScalar(k1 * Math.cos(twist * s)).addScaledVector(d, 0.45 + 0.85 * s ** 2).addScaledVector(up, 0.24).normalize();
      const m1 = q.clone().addScaledVector(dir, l * 0.5), fall = dir.clone().addScaledVector(UP, -0.5 - 0.45 * age - r() * 0.2).normalize(), tip = m1.clone().addScaledVector(fall, l * 0.55);
      // Lit as part of a round crown, darker towards its heart, so it reads as one full head of leaves.
      const m = V(q.x, (q.y - H) * 0.8 + 1.5, q.z).normalize().addScaledVector(dir, 0.3).normalize(), depth = 0.58 + 0.42 * Math.min(1, Math.hypot(q.x, q.z) / 2.2), tone = depth * r.in(0.88, 1.12) * (1.04 - 0.2 * age), col = base.map((x) => x * tone), end = base.map((x, z) => (x * 0.85 + rgb('#a8a452')[z] * 0.15) * tone * 1.1);
      const h = d.clone().multiplyScalar(w), z = put(q.clone().addScaledVector(h, -0.55), m, col); put(q.clone().addScaledVector(h, 0.55), m, col); put(m1.clone().addScaledVector(h, -1), m, col); put(m1.clone().addScaledVector(h, 1), m, col); put(tip, m, end);
      ix.push(z, z + 1, z + 3, z, z + 3, z + 2, z + 2, z + 3, z + 4);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix);
  shapes.set(id, g);
  return g;
}
function palmGrove(palms, root, M, walk, lite) {
  // Grouped like the trees: for a walk one set per 90 m square, so palms behind you are not drawn.
  const sets = new Map(); palms.forEach((t, i) => { const id = `${(i * 7 + (i >> 1)) % 2}|${walk ? `${Math.round(t[0] / 90)}/${Math.round(t[1] / 90)}` : ''}`; if (!sets.has(id)) sets.set(id, []); sets.get(id).push(t); });
  const X = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const parts = [...sets].map(([id, list]) => { const im = new THREE.InstancedMesh(palmShape(+id[0], lite), M.palm, list.length); im.frustumCulled = im.castShadow = im.receiveShadow = !!walk; root.add(im); return { list, im }; });
  return (ground) => { for (const { list, im } of parts) { list.forEach(([u, v, s], j) => im.setMatrixAt(j, X.compose(new THREE.Vector3(u, ground(u, v), -v), Q.setFromAxisAngle(Y, u * 2.4 + v), new THREE.Vector3(s, s, s)))); im.instanceMatrix.needsUpdate = true; if (walk) im.computeBoundingSphere(); } };
}

// ---------------------------------------------------------------------------
// Vehicles, homes and other parts used by several places
// ---------------------------------------------------------------------------
const CARS = ['#f4f2ec', '#c9ced2', '#33383d', '#a3202c', '#2f5d8a', '#e3b23c', '#6d7f73'];
function wheels(S, xs, y, r = 0.36) {
  if (!S.walk) { for (const x of xs) for (const k of [-1, 1]) S.box(x - r, k * y - 0.12, x + r, k * y + 0.12, 0, r * 2, '#1d1e20', N8); return; }
  for (const x of xs) for (const k of [-1, 1]) for (let i = 0, n = 16; i < n; i++) { const p = (t, q, w) => [x + Math.cos((t / n) * TAU) * q, k * (y + w), r + Math.sin((t / n) * TAU) * q]; S.quad('plain', [p(i, r, -0.14), p(i + 1, r, -0.14), p(i + 1, r, 0.14), p(i, r, 0.14)], '#1d1e20'); S.quad('plain', [p(i, r, 0.14), p(i + 1, r, 0.14), p(i + 1, r * 0.62, 0.14), p(i, r * 0.62, 0.14)], '#232427'); S.quad('plain', [p(i, r * 0.62, 0.13), p(i + 1, r * 0.62, 0.13), [x, k * (y + 0.1), r]], i % 2 ? '#c3c8ca' : '#8d9497'); }
}
// A car, rounded like a small hatchback: cross-sections along its length. Paint in one part, the rest in another.
let CAR = null;
function carShape() {
  if (CAR) return CAR;
  const paint = { p: [], c: [], ix: [] }, trim = { p: [], c: [], ix: [] };
  const quad = (b, pts, col) => { const k = b.p.length / 3; for (const q of pts) { b.p.push(q[0], q[2], -q[1]); b.c.push(...rgb(col)); } b.ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  // x, half width, underside, waist, top, half width at the top
  const st = [[-2.12, 0.7, 0.42, 0.74, 0.78, 0.62], [-2.02, 0.84, 0.3, 0.86, 0.94, 0.76], [-1.72, 0.88, 0.26, 0.92, 1.22, 0.68], [-1.35, 0.89, 0.25, 0.92, 1.44, 0.6], [-0.4, 0.89, 0.25, 0.9, 1.49, 0.62], [0.3, 0.89, 0.25, 0.88, 1.42, 0.61], [1.08, 0.88, 0.25, 0.87, 0.93, 0.74], [1.7, 0.86, 0.27, 0.8, 0.84, 0.72], [2.0, 0.8, 0.32, 0.68, 0.72, 0.66], [2.12, 0.68, 0.42, 0.58, 0.6, 0.56]];
  for (let i = 1; i < st.length; i++) {
    const [x0, w0, a0, b0, t0, k0] = st[i - 1], [x1, w1, a1, b1, t1, k1] = st[i], roof = i >= 4 && i <= 5, pane = t0 - b0 > 0.2 || t1 - b1 > 0.2;
    for (const s of [-1, 1]) {
      quad(paint, [[x0, s * w0, a0], [x1, s * w1, a1], [x1, s * w1, b1], [x0, s * w0, b0]], '#ffffff');
      quad(pane ? trim : paint, [[x0, s * w0, b0], [x1, s * w1, b1], [x1, s * k1, t1], [x0, s * k0, t0]], pane ? '#1f2a31' : '#ffffff');
      if (pane && i < 6) quad(paint, [[x1 - 0.05, s * (w1 + 0.012), b1], [x1 + 0.05, s * (w1 + 0.012), b1], [x1 + 0.04, s * (k1 + 0.012), t1], [x1 - 0.06, s * (k1 + 0.012), t1]], '#ffffff');
    }
    const glassTop = pane && !roof;
    quad(glassTop ? trim : paint, [[x0, -k0, t0], [x1, -k1, t1], [x1, k1, t1], [x0, k0, t0]], glassTop ? '#26333b' : '#ffffff');
  }
  const [xb, wb, ab, bb, tb] = st[0], [xf, wf, af, bf, tf] = st.at(-1);
  quad(paint, [[xb, -wb, ab], [xb, wb, ab], [xb, wb * 0.9, tb], [xb, -wb * 0.9, tb]], '#ffffff'); quad(paint, [[xf, -wf, af], [xf, wf, af], [xf, wf * 0.85, tf], [xf, -wf * 0.85, tf]], '#ffffff');
  for (const s of [-1, 1]) { quad(trim, [[2.07, s * 0.42, 0.6], [2.03, s * 0.76, 0.6], [2.0, s * 0.76, 0.72], [2.06, s * 0.42, 0.7]], '#f4f3ea'); quad(trim, [[-2.13, s * 0.4, 0.66], [-2.07, s * 0.78, 0.66], [-2.06, s * 0.78, 0.82], [-2.13, s * 0.4, 0.78]], '#b3141e'); }
  quad(trim, [[2.14, -0.4, 0.42], [2.14, 0.4, 0.42], [2.14, 0.4, 0.54], [2.14, -0.4, 0.54]], '#15181a'); quad(trim, [[-2.14, -0.25, 0.48], [-2.14, 0.25, 0.48], [-2.14, 0.25, 0.6], [-2.14, -0.25, 0.6]], '#e8e6dc');
  for (const x of [-1.32, 1.32]) for (const s of [-1, 1]) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, b = ((i + 1) / 12) * TAU, P = (t, rr, y) => [x + Math.cos(t) * rr, s * y, 0.33 + Math.sin(t) * rr];
    quad(trim, [P(a, 0.33, 0.7), P(b, 0.33, 0.7), P(b, 0.33, 0.905), P(a, 0.33, 0.905)], '#141516'); quad(trim, [P(a, 0.33, 0.905), P(b, 0.33, 0.905), P(b, 0.2, 0.91), P(a, 0.2, 0.91)], '#1b1c1e'); quad(trim, [P(a, 0.2, 0.912), P(b, 0.2, 0.912), P(b, 0.02, 0.9), P(a, 0.02, 0.9)], i % 2 ? '#aeb4b8' : '#7e858a');
  }
  const geo = (b) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.ix); g.computeVertexNormals(); return g; };
  return (CAR = { paint: geo(paint), trim: geo(trim), body: new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.05, vertexColors: true, side: THREE.DoubleSide }), rest: new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0, vertexColors: true, side: THREE.DoubleSide }) });
}
// Many copies of the same few parts, `list` = [u, v, angle, scale or colour]. In a walk one set per 90 m square, so what is out of view is not drawn.
function copies(list, parts, root, walk, paint) {
  const X = new THREE.Matrix4(), S = new THREE.Vector3(), tint = new THREE.Color(), sets = new Map();
  for (const c of list) { const id = walk ? `${Math.round(c[0] / 90)}/${Math.round(c[1] / 90)}` : ''; if (!sets.has(id)) sets.set(id, []); sets.get(id).push(c); }
  const all = [...sets.values()].map((some) => {
    const ims = parts.map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, some.length); im.frustumCulled = im.castShadow = im.receiveShadow = !!walk; root.add(im); return im; });
    if (paint) some.forEach(([, , , c], i) => ims[0].setColorAt(i, tint.set(c)));
    return { some, ims };
  });
  return (ground) => { for (const { some, ims } of all) { some.forEach(([u, v, a, s], i) => { X.makeRotationY(a); if (!paint && s !== 1) X.scale(S.set(s, s, s)); X.setPosition(u, ground(u, v) + 0.03, -v); for (const im of ims) im.setMatrixAt(i, X); }); for (const im of ims) { im.instanceMatrix.needsUpdate = true; if (walk) im.computeBoundingSphere(); } } };
}
const parkedCars = (fleet, root, walk) => { const C = carShape(); return copies(fleet, [[C.paint, C.body], [C.trim, C.rest]], root, walk, true); };
// A car that drives.
function drivenCar(S, color) {
  const C = carShape(), g = new THREE.Group(), m = C.body.clone(); m.color.set(color);
  g.add(new THREE.Mesh(C.paint.clone(), m), new THREE.Mesh(C.trim.clone(), C.rest)); for (const o of g.children) o.frustumCulled = false;
  if (S.walk) g.add(blob(5.2, 2.5));
  S.root.add(g);
  return (u, v, h, a) => { g.position.set(u, h, -v); g.rotation.y = a; };
}

// The soft dark patch under something that moves (a walk's real shadows are only drawn for what stands still).
let BLOB = null;
function blob(l, w) {
  BLOB ??= new THREE.MeshBasicMaterial({ map: picture(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 4, 32, 32, 31); q.addColorStop(0, 'rgba(0,0,0,0.75)'); q.addColorStop(0.55, 'rgba(0,0,0,0.45)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }, { repeat: false }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(l, w).rotateX(-Math.PI / 2), BLOB); m.position.y = 0.05; m.frustumCulled = false; return m;
}

// People: rounded bodies joined from cross-sections, arms and legs that swing when they walk. Clothes take a
// colour per person; skin, hair and shoes are fixed.
let FOLK = null;
const GAIT = { value: 0 };
function folk() {
  if (FOLK) return FOLK;
  const make = (woman) => {
    const cloth = { p: [], n: [], c: [], l: [], ix: [] }, rest = { p: [], n: [], c: [], l: [], ix: [] };
    // rings: [height, half depth (forward), half width, forward shift]; z: sideways shift; limb: [swing, hinge height]
    const loft = (b, rings, col, z = 0, limb = [0, 0]) => { const N = 9, k = b.p.length / 3; rings.forEach(([y, rx, rz, x = 0], j) => { for (let i = 0; i <= N; i++) { const a = (i / N) * TAU; b.p.push(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz); const n = new THREE.Vector3(Math.cos(a) / rx, 0, Math.sin(a) / rz).normalize(); const q = rings[Math.min(j + 1, rings.length - 1)], o = rings[Math.max(j - 1, 0)]; n.y = -((q[1] - o[1]) / Math.max(0.02, q[0] - o[0])); n.normalize(); b.n.push(n.x, n.y, n.z); b.c.push(...rgb(col)); b.l.push(...limb); } }); for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = k + j * (N + 1) + i, d = a + N + 1; b.ix.push(a, d, a + 1, a + 1, d, d + 1); } };
    const skin = '#5a3a26';
    for (const s of [-1, 1]) {
      const L = [s, 0.92];
      loft(rest, [[0, 0.12, 0.045, 0.04], [0.05, 0.13, 0.05, 0.04], [0.09, 0.07, 0.045, 0]], '#1d1b1a', s * 0.085, L);
      loft(rest, [[0.08, 0.045, 0.042], [0.32, 0.058, 0.052], [0.5, 0.055, 0.052], [0.92, 0.09, 0.085]], woman ? skin : '#2c3442', s * 0.085, L);
      const A = [-s * 0.8, 1.4];
      loft(rest, [[0.76, 0.02, 0.015], [0.84, 0.034, 0.024], [0.92, 0.028, 0.026], [1.18, 0.036, 0.034]], skin, s * 0.225, A);
      loft(cloth, [[1.1, 0.045, 0.043], [1.3, 0.052, 0.05], [1.42, 0.055, 0.05], [1.45, 0.02, 0.02]], '#ffffff', s * 0.215, A);
    }
    if (woman) loft(cloth, [[0.48, 0.2, 0.22], [0.75, 0.165, 0.185], [0.98, 0.115, 0.145]], '#ffffff');
    loft(cloth, [[0.86, 0.105, 0.15], [1.0, 0.105, woman ? 0.135 : 0.15], [1.2, 0.115, 0.16], [1.38, 0.115, 0.195], [1.46, 0.075, 0.14], [1.49, 0.05, 0.06]], '#ffffff');
    loft(rest, [[1.46, 0.05, 0.048], [1.55, 0.05, 0.048]], skin);
    const ball = (y, a, b2, c, x, from, to, col) => loft(rest, Array.from({ length: 7 }, (_, i) => { const t = from + ((to - from) * i) / 6; return [y + Math.sin(t) * c, Math.max(0.004, Math.cos(t) * a), Math.max(0.004, Math.cos(t) * b2), x]; }), col);
    ball(1.63, 0.095, 0.075, 0.115, 0.012, -1.5, 1.5, skin); ball(1.645, 0.104, 0.086, 0.118, -0.012, woman ? -0.25 : 0.12, 1.55, '#14100e'); if (woman) ball(1.66, 0.055, 0.055, 0.06, -0.12, -1.5, 1.5, '#14100e');
    const geo = (b) => { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', b.p, 3], ['normal', b.n, 3], ['color', b.c, 3], ['limb', b.l, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(b.ix); return g; };
    return [geo(cloth), geo(rest)];
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (q) => {
    q.uniforms.uT = GAIT;
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 limb; attribute vec2 gait; uniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += (limb.y - position.y) * limb.x * gait.y * sin(uT * 6.4 + gait.x) * 0.42;');
  };
  return (FOLK = { sets: [make(false), make(true)], mat });
}
const CLOTHES = ['#f3efe4', '#c8102e', '#2f6fb0', '#e8b83a', '#3f8a5c', '#e07b4a', '#7a5aa6', '#5fb3c4', '#e9a6b0', '#44505c'];
function people(S) {
  const F = folk(), r = dice(88), X = new THREE.Matrix4(), P = new THREE.Vector3(), tint = new THREE.Color(), halves = [[], []];
  S.crowd.forEach((path, i) => halves[i % 2].push({ path, phase: r() * 60, v: r.in(1.05, 1.45), c: path.c ?? r.pick(CLOTHES), s: r.in(0.93, 1.06), turn: r() * TAU }));
  const sets = halves.map((list, k) => {
    for (const w of list) if (w.path.length > 1) { w.cum = [0]; for (let i = 1; i < w.path.length; i++) w.cum.push(w.cum[i - 1] + Math.hypot(w.path[i][0] - w.path[i - 1][0], w.path[i][1] - w.path[i - 1][1])); w.L = w.cum.at(-1); }
    if (!list.length) return { list, ims: [] };
    const gait = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2);
    const ims = F.sets[k].map((g, i) => { const h = g.clone(); h.setAttribute('gait', gait); const im = new THREE.InstancedMesh(h, F.mat, list.length); im.frustumCulled = false; im.receiveShadow = S.walk; if (!i) im.setColorAt(0, tint); S.root.add(im); return im; });
    const dark = S.walk ? new THREE.InstancedMesh(blob(0.95, 0.75).geometry, BLOB, list.length) : null; if (dark) { dark.frustumCulled = false; S.root.add(dark); }
    return { list, ims, gait, dark };
  });
  return (t) => {
    GAIT.value = t;
    const eye = S.visitor, far = S.walk ? 130 : 1e9;
    for (const set of sets) {
      const { list, ims, gait, dark } = set;
      let n = 0; const who = [];
      list.forEach((w, j) => {
        let [u, v] = w.path[0], a = w.path[0][2] ?? w.turn;
        if (w.L) { let d = (t * w.v + w.phase * 7) % (2 * w.L); const back = d > w.L; if (back) d = 2 * w.L - d; let i = 1; while (i < w.cum.length - 1 && w.cum[i] < d) i++; const p = w.path[i - 1], q = w.path[i], k = (d - w.cum[i - 1]) / (w.cum[i] - w.cum[i - 1]); u = p[0] + (q[0] - p[0]) * k; v = p[1] + (q[1] - p[1]) * k; a = Math.atan2(q[1] - p[1], q[0] - p[0]) + (back ? Math.PI : 0); }
        // Someone walking steps round the visitor in a soft curve instead of walking into them.
        if (eye && w.L) { const c = Math.cos(a), n1 = Math.sin(a), x = u - eye[0], y = v - eye[1], along = x * c + y * n1, side = y * c - x * n1; if (Math.abs(along) < 4.5) { const need = 1.5 * Math.cos((along / 4.5) * Math.PI / 2) ** 2; if (Math.abs(side) < need) { const z = side < 0 ? -need : need; u = eye[0] + along * c - z * n1; v = eye[1] + along * n1 + z * c; } } }
        w.now = [u, v];
        if (eye) { const d = Math.hypot(u - eye[0], v - eye[1]); if (d > far || d < 0.7) return; }
        const h = S.ground(u, v) + (S.floorAt?.(u, v) ?? 0);
        X.makeRotationY(a).scale(P.set(w.s, w.s, w.s)).setPosition(u, h + 0.04, -v);
        for (const im of ims) im.setMatrixAt(n, X);
        dark?.setMatrixAt(n, X.makeTranslation(u, h + 0.05, -v));
        who.push(j); n++;
      });
      if (!ims.length) continue;
      const now = who.join();
      for (const im of ims) { im.count = n; im.instanceMatrix.needsUpdate = true; }
      if (dark) { dark.count = n; dark.instanceMatrix.needsUpdate = true; }
      if (now !== set.shown) {
        set.shown = now;
        who.forEach((j, i) => { gait.setXY(i, list[j].phase, list[j].L ? 1 : 0); ims[0].setColorAt(i, tint.set(list[j].c)); }); gait.needsUpdate = ims[0].instanceColor.needsUpdate = true; }
    }
  };
}
// A lorry's cab seen from close by: windscreen frame, doors, mirrors, lights, grille, bumper. x0..x1 long, hw half wide, windows from h1 to h2.
function cabDetail(S, x0, x1, hw, h1, h2, color) {
  if (!S.walk) return;
  const D = '#2a2f33', L = '#fff7dd', bx = (a, b, c, d, e, f, k) => S.box(a, b, c, d, e, f, k, N8);
  bx(x0 - 0.02, -hw, x1 - 0.12, hw, h2, h2 + 0.12, color); bx(x1 - 0.3, -hw + 0.05, x1 + 0.12, hw - 0.05, h2 - 0.06, h2 + 0.04, D);
  for (const k of [-1, 1]) {
    const y = k * hw, side = (a, b, e, f, c, t = 0.02) => bx(a, Math.min(y - k * 0.01, y + k * t), b, Math.max(y - k * 0.01, y + k * t), e, f, c);
    side(x0, x0 + 0.5, h1, h2, color, 0.015); side(x1 - 0.32, x1 - 0.2, h1, h2, color, 0.015);
    side(x0 + 0.5, x0 + 0.53, 0.7, h2, D); side(x1 - 0.5, x1 - 0.47, 0.7, h1, D); side(x0 + 0.62, x0 + 0.86, h1 - 0.3, h1 - 0.24, D, 0.05); side(x0 + 0.55, x1 - 0.45, 0.42, 0.52, D, 0.1);
    side(x1 - 0.42, x1 - 0.3, h1 + 0.1, h1 + 0.6, D, 0.3); side(x1 - 0.44, x1 - 0.28, h1 + 0.08, h1 + 0.14, D, 0.32);
    bx(x1 - 0.02, k * (hw - 0.3) - 0.2, x1 + 0.05, k * (hw - 0.3) + 0.2, 0.86, 1.08, L); bx(x1 - 0.02, k * (hw - 0.07) - 0.05, x1 + 0.05, k * (hw - 0.07) + 0.05, 0.86, 1.08, '#e8902c');
  }
  for (let h = 1.18; h < h1 - 0.2; h += 0.14) bx(x1 - 0.02, -hw + 0.35, x1 + 0.03, hw - 0.35, h, h + 0.07, D);
  bx(x1 - 0.05, -hw - 0.02, x1 + 0.14, hw + 0.02, 0.45, 0.78, '#3b4146'); bx(x1 + 0.13, -0.3, x1 + 0.155, 0.3, 0.54, 0.68, '#f4f2ec');
}
function truckBody(S, color) {
  S.box(-8.2, -1.25, 1.6, 1.25, 1.1, 3.9, '#f1efe9', { side: 'ribs', bay: 0.8, tiles: 1, floor: 3, dark: 0.85 });
  S.box(-8.21, -1.26, 1.61, 1.26, 2.2, 2.75, color, { foot: false, top: null, dark: 1 });
  S.box(2.1, -1.22, 4.3, 1.22, 0.55, 2.0, color, { dark: 0.8 }); S.box(2.1, -1.2, 4.1, 1.2, 2.0, 2.85, '#26313a', { side: 'glass', top: color }); cabDetail(S, 2.1, 4.3, 1.22, 2.0, 2.85, color);
  S.box(-8.2, -0.5, 3.8, 0.5, 0.6, 1.1, '#2a2c2f', { foot: false }); wheels(S, [-7.2, -6.1, -5, 1.4, 3.4], 1.02, 0.48);
}
// Something built once in its own small frame: its joined parts, one per material.
function parts(S, build) {
  const keep = [S.bins, S.owners, S.feet, S.at, S.solid, S.cell, S.floors]; S.bins = new Map(); S.owners = []; S.floors = []; S.feet = []; S.solid = []; S.stand(0, 0); S.cell = ''; build(S);
  const M = materials(), out = [...S.bins].map(([name, b]) => { const k = new THREE.BufferGeometry(); k.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); k.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); k.setAttribute('uv', new THREE.Float32BufferAttribute(b.t, 2)); k.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); k.setIndex(b.ix); return [k, M[name]]; });
  [S.bins, S.owners, S.feet, S.at, S.solid, S.cell, S.floors] = keep;
  return out;
}
// Vehicles that move: drawn as a group. `size`: of the dark patch under it in a walk.
function mover(S, build, size) {
  const g = new THREE.Group();
  for (const [k, m] of parts(S, build)) { const o = new THREE.Mesh(k, m); o.frustumCulled = false; g.add(o); }
  if (S.walk && size) g.add(blob(...size));
  S.root.add(g);
  return (u, v, h, a) => { g.position.set(u, h, -v); g.rotation.y = a; };
}
// Small things of streets and gardens. `solid`: half its size, where a walker is stopped.
const N8 = { foot: false }, slab = (S, x0, y0, x1, y1, h0, h1, c) => S.box(x0, y0, x1, y1, h0, h1, c, N8);
const sunshade = (S, c, h = 2.35) => { S.round(0, 0, 0.03, 0.03, 0, h + 0.35, '#e8e4da', { n: 6, foot: false }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = ((i + 1) / 8) * TAU, p = (t, r, z) => [Math.cos(t) * r, Math.sin(t) * r, z]; S.quad('plain', [p(a, 1.45, h - 0.12), p(b, 1.45, h - 0.12), [0, 0, h + 0.4]], i % 2 ? '#fbf7ee' : c); } };
const chair = (S, x, y, a, c) => { const q = (px, py) => [x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)]; S.quad('plain', [[...q(-0.2, -0.2), 0.45], [...q(0.2, -0.2), 0.45], [...q(0.2, 0.2), 0.45], [...q(-0.2, 0.2), 0.45]], c); S.quad('plain', [[...q(-0.2, -0.2), 0.5], [...q(-0.2, 0.2), 0.5], [...q(-0.26, 0.2), 0.88], [...q(-0.26, -0.2), 0.88]], c); for (const [i, j] of [[-0.18, -0.18], [0.18, -0.18], [0.18, 0.18], [-0.18, 0.18]]) { const [e, f] = q(i, j); S.pipe([e, f, 0], [e, f, 0.45], 0.014, '#7f878c', 4); } };
const cafe = (c) => (S) => { sunshade(S, c); S.round(0, 0, 0.42, 0.42, 0.7, 0.74, '#f4f1e8', { n: 14, lid: '#f4f1e8', foot: false }); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; chair(S, Math.cos(a) * 0.75, Math.sin(a) * 0.75, a + Math.PI, c); } };
const leafy = (S, x, y, z, w, h, n = 26, seed = 3) => { const r = dice(seed); for (let i = 0; i < n; i++) { const a = r() * TAU, u = r.in(-0.4, 1), t = Math.sqrt(1 - Math.min(1, u * u)), o = [x + Math.cos(a) * t * w, y + Math.sin(a) * t * w, z + (u * 0.5 + 0.35) * h], q = r.in(0.16, 0.3), b = r() * TAU, e = r.in(-0.5, 0.9), k = [Math.cos(b) * q, Math.sin(b) * q, 0], m = [-Math.sin(b) * q * (1 - Math.abs(e) * 0.4), Math.cos(b) * q * (1 - Math.abs(e) * 0.4), q * e]; const g = r.pick(['#6d9440', '#59803a', '#86a851']); S.quad('leaf', [[o[0] - k[0] - m[0], o[1] - k[1] - m[1], o[2] - m[2]], [o[0] + k[0] - m[0], o[1] + k[1] - m[1], o[2] - m[2]], [o[0] + k[0] + m[0], o[1] + k[1] + m[1], o[2] + m[2]], [o[0] - k[0] + m[0], o[1] - k[1] + m[1], o[2] + m[2]]], g, [[0, 0], [1, 0], [1, 1], [0, 1]]); } };
// A market table with a cloth and heaps of fruit and vegetables.
const stall = (goods, cloth) => (S) => { slab(S, -1.6, -0.75, 1.6, 0.75, 0.72, 0.78, '#b98f5c'); for (const y of [-0.76, 0.76]) S.quad('plain', [[-1.6, y, 0.3], [1.6, y, 0.3], [1.6, y, 0.79], [-1.6, y, 0.79]], cloth, null, [0.7, 0.7, 1, 1]); for (const x of [-1.5, 1.5]) for (const y of [-0.65, 0.65]) S.box(x - 0.04, y - 0.04, x + 0.04, y + 0.04, 0, 0.75, '#7a5b38', N8); const r = dice(goods[0].charCodeAt(2)); goods.forEach((c, i) => { const cx = -1.2 + i * 0.8; for (let k = 0; k < 11; k++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.27, z = 0.8 + (0.27 - d) * 0.75, q = 0.085; S.round(cx + Math.cos(a) * d, r.in(-0.32, 0.32) + Math.sin(a) * d, q, q * 0.72, z, z + q, c, { n: 6, foot: false }); S.round(cx + Math.cos(a) * d, r.in(-0.3, 0.3), q * 0.9, 0.01, z + q * 0.6, z + q * 1.5, c, { n: 6, foot: false, dark: 1 }); } }); };
const PROPS = {
  lamp: { solid: [0.12, 0.12], build(S) { S.round(0, 0, 0.13, 0.11, 0, 0.7, '#3d474d', { n: 8, foot: false }); S.round(0, 0, 0.065, 0.045, 0.7, 5.6, '#4a555c', { n: 8, foot: false }); S.pipe([0, 0, 5.55], [1.25, 0, 5.85], 0.035, '#4a555c', 6); slab(S, 0.85, -0.13, 1.6, 0.13, 5.82, 5.92, '#3d474d'); S.quad('plain', [[0.92, -0.1, 5.815], [1.54, -0.1, 5.815], [1.54, 0.1, 5.815], [0.92, 0.1, 5.815]], '#fff6dc'); S.quad('panel', [[-0.5, -0.3, 6.0], [0.4, -0.3, 6.0], [0.4, 0.3, 6.3], [-0.5, 0.3, 6.3]], '#ffffff', [[0, 0], [0.5, 0], [0.5, 1], [0, 1]]); S.pipe([0, 0, 5.5], [0, 0, 6.14], 0.03, '#4a555c', 5); } },
  bench: { solid: [0.95, 0.35], build(S) { for (let i = 0; i < 4; i++) slab(S, -0.9, -0.24 + i * 0.13, 0.9, -0.13 + i * 0.13, 0.43, 0.47, '#a9743f'); for (let i = 0; i < 3; i++) S.quad('plain', [[-0.9, 0.29 + i * 0.03, 0.56 + i * 0.13], [0.9, 0.29 + i * 0.03, 0.56 + i * 0.13], [0.9, 0.31 + i * 0.03, 0.66 + i * 0.13], [-0.9, 0.31 + i * 0.03, 0.66 + i * 0.13]], '#a9743f'); for (const x of [-0.7, 0.7]) { slab(S, x - 0.03, -0.24, x + 0.03, 0.28, 0.37, 0.43, '#3d474d'); slab(S, x - 0.03, -0.22, x + 0.03, -0.16, 0, 0.4, '#3d474d'); S.pipe([x, 0.24, 0], [x, 0.36, 0.95], 0.03, '#3d474d', 5); } } },
  planter: { solid: [0.75, 0.75], build(S) { S.round(0, 0, 0.55, 0.72, 0, 0.62, '#cfc6b4', { n: 14, foot: false }); S.round(0, 0, 0.72, 0.6, 0.62, 0.62, '#dfd7c6', { n: 14, foot: false }); S.round(0, 0, 0.62, 0.62, 0.5, 0.54, '#4d3b28', { n: 14, lid: '#4d3b28', foot: false }); leafy(S, 0, 0, 0.55, 0.6, 1.0, 34, 3); const r = dice(9); for (let i = 0; i < 22; i++) { const a = r() * TAU, d = r.in(0.2, 0.62), z = 0.8 + r() * 0.6, q = 0.05; S.quad('plain', [[Math.cos(a) * d - q, Math.sin(a) * d, z], [Math.cos(a) * d + q, Math.sin(a) * d, z], [Math.cos(a) * d + q, Math.sin(a) * d + q, z + q * 1.6], [Math.cos(a) * d - q, Math.sin(a) * d + q, z + q * 1.6]], r.pick(['#d9366b', '#ef6f91', '#f2b632'])); } } },
  bush: { solid: null, build(S) { leafy(S, 0, 0, -0.1, 0.75, 1.25, 46, 12); S.round(0, 0, 0.5, 0.15, 0, 0.8, '#2c4420', { n: 8, foot: false, dark: 1 }); } },
  bin: { solid: [0.3, 0.3], build(S) { S.round(0, 0, 0.23, 0.26, 0.08, 0.95, '#3f6e57', { n: 12, foot: false }); S.round(0, 0, 0.28, 0.18, 0.95, 1.08, '#2f5442', { n: 12, lid: '#23402f', foot: false }); } },
  bollard: { solid: null, build(S) { S.round(0, 0, 0.09, 0.08, 0, 0.85, '#4a555c', { n: 8, foot: false }); S.round(0, 0, 0.1, 0.04, 0.85, 0.95, '#e9e4d6', { n: 8, lid: '#e9e4d6', foot: false }); } },
  cafeRed: { solid: [0.8, 0.8], build: cafe('#c8102e') }, cafeBlue: { solid: [0.8, 0.8], build: cafe('#1f6f8b') }, cafeYellow: { solid: [0.8, 0.8], build: cafe('#e0a526') },
  // Dry-country and farm plants.
  cactus: { solid: [0.35, 0.35], build(S) { const arm = (x, y, h0, h1) => S.round(x, y, 0.17, 0.13, h0, h1, '#5d7a4a', { n: 7, lid: '#6b8a55', foot: false }); arm(0, 0, -0.2, 3.6); for (const [a, h, t] of [[0.4, 1.0, 3.0], [2.3, 1.4, 3.4], [4.4, 0.8, 2.5], [5.4, 1.7, 3.1]]) { const x = Math.cos(a) * 0.62, y = Math.sin(a) * 0.62; S.pipe([0, 0, h - 0.25], [x, y, h], 0.13, '#5d7a4a', 7); arm(x, y, h - 0.05, t); } } },
  agave: { solid: null, build(S) { for (let i = 0; i < 22; i++) { const a = i * 2.4, l = 0.5 + (i % 5) * 0.12, z = 0.25 + (i / 22) * 0.75, c = Math.cos(a), k = Math.sin(a), w = 0.07; S.quad('plain', [[-k * w, c * w, 0.05], [k * w, -c * w, 0.05], [c * l * (1.2 - z), k * l * (1.2 - z), z]], i % 2 ? '#7f9a7a' : '#93ab8a'); } } },
  banana: { solid: [0.15, 0.15], build(S) { S.round(0, 0, 0.14, 0.09, -0.1, 1.9, '#8a9a52', { n: 7, foot: false }); for (let i = 0; i < 9; i++) { const a = i * 2.4, c = Math.cos(a), k = Math.sin(a), L = 1.5 + (i % 3) * 0.25, up = 0.7 + (i % 4) * 0.28, w = 0.27, g = ['#6f9c3c', '#5d8a33', '#82ad4a'][i % 3]; let q = [0, 1.8], e = 0.05; for (let j = 1; j <= 5; j++) { const t = j / 5, d = L * t, h = 1.8 + up * Math.sin(t * 2.5) * 1.1 - t * t * 0.5, z = w * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.93) + 0.02; for (const s of [-1, 1]) S.quad('plain', [[c * q[0], k * q[0], q[1]], [c * d, k * d, h], [c * d - k * z * s, k * d + c * z * s, h - z * 0.45], [c * q[0] - k * e * s, k * q[0] + c * e * s, q[1] - e * 0.45]], g, null, s < 0 ? [1, 1, 0.86, 0.86] : [0.94, 0.94, 0.8, 0.8]); q = [d, h]; e = z; } } } },
  corn: { solid: null, build(S) { for (let m = 0; m < 5; m++) { const x = -0.9 + m * 0.45, y = (m % 2) * 0.12; S.round(x, y, 0.025, 0.012, 0, 2.0, '#8aa24a', { n: 4, foot: false }); for (let i = 0; i < 7; i++) { const a = i * Math.PI + m + (i % 3) * 0.4, c = Math.cos(a), k = Math.sin(a), z = 0.35 + i * 0.22; const g = i % 2 ? '#7fa242' : '#6a9038', q = (d, w, h) => [x + c * d - k * w, y + k * d + c * w, z + h]; S.quad('plain', [q(0, 0.02, 0), q(0, -0.02, 0), q(0.3, -0.045, 0.3), q(0.3, 0.045, 0.3)], g); S.quad('plain', [q(0.3, 0.045, 0.3), q(0.3, -0.045, 0.3), q(0.68, -0.004, 0.12), q(0.68, 0.004, 0.12)], g, null, [1, 1, 0.8, 0.8]); } S.round(x, y, 0.05, 0.01, 1.95, 2.25, '#c9b46a', { n: 4, foot: false }); } } },
  stall0: { solid: [1.6, 1.0], build: stall(['#e07a2c', '#f0b33a', '#c93a2b', '#7ba648'], '#c8102e') }, stall1: { solid: [1.6, 1.0], build: stall(['#7ba648', '#4f8a3c', '#e9dfc4', '#b8572e'], '#1f6f8b') }, stall2: { solid: [1.6, 1.0], build: stall(['#f2d24a', '#e8c23a', '#9a5a2c', '#7ba648'], '#e0a526') },
  // A small motorcycle, the taxi of every town.
  moto: { solid: [0.9, 0.35], build(S) { for (const x of [-0.62, 0.62]) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, b = ((i + 1) / 12) * TAU, p = (t, r, y) => [x + Math.cos(t) * r, y, 0.3 + Math.sin(t) * r]; S.quad('plain', [p(a, 0.3, -0.05), p(b, 0.3, -0.05), p(b, 0.3, 0.05), p(a, 0.3, 0.05)], '#191a1c'); for (const y of [-0.05, 0.05]) S.quad('plain', [p(a, 0.3, y), p(b, 0.3, y), p(b, 0.2, y), p(a, 0.2, y)], '#222427'); } slab(S, -0.28, -0.13, 0.3, 0.13, 0.28, 0.58, '#7e868b'); S.quad('plain', [[-0.75, -0.14, 0.78], [0.12, -0.13, 0.76], [0.12, 0.13, 0.76], [-0.75, 0.14, 0.78]], '#1c1d20'); slab(S, -0.72, -0.12, 0.1, 0.12, 0.66, 0.77, '#26272b'); slab(S, 0.08, -0.15, 0.48, 0.15, 0.62, 0.9, '#c8102e'); S.pipe([0.62, 0, 0.3], [0.42, 0, 1.02], 0.035, '#aab0b4', 6); S.pipe([0.4, -0.35, 1.05], [0.4, 0.35, 1.05], 0.02, '#26272b', 5); slab(S, 0.5, -0.09, 0.62, 0.09, 0.84, 1.0, '#f1efe6'); S.pipe([-0.1, 0.15, 0.3], [-0.85, 0.17, 0.42], 0.04, '#b5bbbf', 6); slab(S, -0.9, -0.08, -0.5, 0.08, 0.6, 0.66, '#c8102e'); } },
  // A tap-tap: the painted pick-up buses of Haiti.
  taptap: { solid: [2.6, 1.0], build(S) {
    const red = '#c8102e', blue = '#1c5fa8', sun = '#f2b632';
    slab(S, -2.5, -0.9, 2.3, 0.9, 0.42, 0.62, '#25282c'); S.box(0.35, -0.88, 1.35, 0.88, 0.55, 1.05, red, { ...N8, top: null }); S.box(1.35, -0.86, 2.4, 0.86, 0.5, 1.02, red, N8); S.quad('glass', [[1.4, -0.78, 1.02], [1.4, 0.78, 1.02], [1.0, 0.7, 1.62], [1.0, -0.7, 1.62]], '#2a3942'); S.box(0.4, -0.78, 1.02, 0.78, 1.05, 1.62, '#2a3942', { ...N8, side: 'glass', top: red });
    slab(S, 2.38, -0.75, 2.46, 0.75, 0.45, 0.62, '#dfe2e2'); for (const k of [-1, 1]) slab(S, 2.39, k * 0.62 - 0.14, 2.45, k * 0.62 + 0.14, 0.72, 0.9, '#f8f4df');
    slab(S, -2.5, -0.92, 0.3, 0.92, 0.6, 0.72, blue);
    for (const k of [-1, 1]) { const y = k * 0.92; S.box(-2.5, y - 0.03, 0.3, y + 0.03, 0.72, 1.3, blue, N8); for (let i = 0; i < 7; i++) { const x = -2.4 + i * 0.4; S.quad('plain', [[x, y + k * 0.035, 1.0], [x + 0.16, y + k * 0.035, 0.8], [x + 0.32, y + k * 0.035, 1.0], [x + 0.16, y + k * 0.035, 1.2]], i % 2 ? sun : '#ffffff'); } S.box(-2.55, y - 0.04, 0.35, y + 0.04, 1.95, 2.3, red, N8); for (let i = 0; i < 9; i++) S.quad('plain', [[-2.5 + i * 0.32, y + k * 0.045, 1.98], [-2.34 + i * 0.32, y + k * 0.045, 1.98], [-2.42 + i * 0.32, y + k * 0.045, 2.26]], i % 2 ? sun : '#ffffff'); for (const x of [-2.45, -1.55, -0.65, 0.25]) slab(S, x - 0.04, y - 0.04, x + 0.04, y + 0.04, 1.3, 1.98, sun); slab(S, -2.4, k * 0.62 - 0.17, 0.2, k * 0.62 + 0.17, 1.0, 1.08, '#8a5a33'); }
    slab(S, -2.6, -1.0, 0.55, 1.0, 2.28, 2.38, sun); S.box(-2.62, -0.95, -2.54, 0.95, 1.95, 2.3, blue, N8); slab(S, -2.8, -0.7, -2.45, 0.7, 0.42, 0.5, '#6e767b');
    wheels(S, [-1.7, 1.65], 0.8, 0.35);
  } },
};
Object.assign(PROPS, {
  bag: { solid: null, build(S) { slab(S, -0.13, -0.22, 0.13, 0.22, 0.05, 0.66, '#2f5d8a'); slab(S, -0.14, -0.23, 0.14, -0.19, 0.05, 0.66, '#24476a'); for (const y of [-0.12, 0.12]) slab(S, -0.02, y - 0.012, 0.02, y + 0.012, 0.66, 1.0, '#8f979c'); slab(S, -0.02, -0.13, 0.02, 0.13, 0.98, 1.01, '#2a2f33'); } },
  bagRed: { solid: null, build(S) { slab(S, -0.14, -0.25, 0.14, 0.25, 0.05, 0.74, '#b8372e'); for (const y of [-0.12, 0.12]) slab(S, -0.02, y - 0.012, 0.02, y + 0.012, 0.74, 1.05, '#8f979c'); slab(S, -0.02, -0.13, 0.02, 0.13, 1.03, 1.06, '#2a2f33'); slab(S, 0.3, -0.18, 0.56, 0.2, 0, 0.42, '#c79a3a'); } },
  trolley: { solid: null, build(S) { slab(S, -0.5, -0.3, 0.4, 0.3, 0.16, 0.2, '#aab2b6'); for (const y of [-0.28, 0.28]) S.pipe([-0.5, y, 0.18], [-0.62, y, 1.02], 0.018, '#aab2b6', 5); S.pipe([-0.62, -0.28, 1.02], [-0.62, 0.28, 1.02], 0.022, '#c8402e', 5); slab(S, -0.42, -0.24, 0.3, 0.24, 0.2, 0.5, '#3f6e57'); slab(S, -0.36, -0.2, 0.2, 0.2, 0.5, 0.74, '#7a4a35'); } },
  cone: { solid: null, build(S) { slab(S, -0.2, -0.2, 0.2, 0.2, 0, 0.05, '#e8602c'); S.round(0, 0, 0.15, 0.03, 0.05, 0.72, '#e8602c', { n: 8, foot: false, dark: 1 }); S.round(0, 0, 0.11, 0.08, 0.3, 0.45, '#ffffff', { n: 8, foot: false, dark: 1 }); } },
  tug: { solid: [1.4, 0.75], build(S) { S.box(-1.35, -0.72, 1.35, 0.72, 0.32, 0.92, '#e8b02c', N8); slab(S, -0.7, -0.6, 0.1, 0.6, 0.92, 1.12, '#2a2f33'); for (const x of [-0.72, 0.35]) for (const y of [-0.62, 0.62]) S.pipe([x, y, 0.9], [x, y, 2.0], 0.035, '#33383d', 5); slab(S, -0.85, -0.74, 0.5, 0.74, 1.98, 2.06, '#f4f2ec'); wheels(S, [-0.85, 0.85], 0.66, 0.3); } },
  bagcart: { solid: [1.6, 0.8], build(S) { slab(S, -1.45, -0.75, 1.45, 0.75, 0.42, 0.54, '#5c666b'); for (const x of [-1.4, 1.4]) for (const y of [-0.7, 0.7]) S.pipe([x, y, 0.5], [x, y, 1.75], 0.03, '#d7dcdd', 5); slab(S, -1.5, -0.8, 1.5, 0.8, 1.74, 1.82, '#2f6fb0'); const c = ['#7a4a35', '#2f5d8a', '#b8372e', '#33383d', '#c79a3a', '#3f6e57']; for (let i = 0; i < 6; i++) slab(S, -1.3 + (i % 3) * 0.88, i < 3 ? -0.62 : 0.03, -0.5 + (i % 3) * 0.88, i < 3 ? -0.03 : 0.62, 0.54, 0.95 + ((i * 7) % 4) * 0.13, c[i]); S.pipe([1.45, 0, 0.45], [2.05, 0, 0.45], 0.03, '#33383d', 4); wheels(S, [-0.95, 0.95], 0.66, 0.2); } },
  uld: { solid: [1.6, 1.2], build(S) { S.box(-1.55, -1.15, 1.55, 1.15, 0.1, 1.7, '#c3c9cc', { ...N8, side: 'ribs', bay: 0.8, tiles: 1, floor: 1.6 }); slab(S, -1.57, -1.17, 1.57, 1.17, 0.9, 1.05, '#2f6fb0'); } },
  gpu: { solid: [1.2, 0.8], build(S) { S.box(-1.1, -0.7, 1.1, 0.7, 0.4, 1.45, '#f4f2ec', N8); slab(S, -1.12, -0.72, 1.12, 0.72, 0.75, 0.9, '#2c7a55'); wheels(S, [-0.7, 0.7], 0.6, 0.24); } },
  belt: { solid: [3.3, 0.9], build(S) { S.box(-3, -0.8, 1.7, 0.8, 0.4, 0.85, '#e8b02c', N8); S.box(-2.8, 0.05, -1.7, 0.75, 0.85, 1.8, '#26313a', { ...N8, side: 'glass', top: '#e8b02c' }); S.quad('plain', [[-2.9, -0.7, 0.95], [3.7, -0.7, 2.45], [3.7, -0.05, 2.45], [-2.9, -0.05, 0.95]], '#2a2c2f'); for (const y of [-0.72, -0.03]) S.quad('plain', [[-2.9, y, 0.8], [3.7, y, 2.3], [3.7, y, 2.6], [-2.9, y, 1.1]], '#f4f2ec'); wheels(S, [-2.1, 0.9], 0.75, 0.34); } },
  catering: { solid: [3.9, 1.25], build(S) { S.box(1.9, -1.15, 3.8, 1.15, 0.5, 1.6, '#f4f2ec', N8); S.box(1.95, -1.1, 3.6, 1.1, 1.6, 2.4, '#26313a', { ...N8, side: 'glass', top: '#f4f2ec' }); S.box(-3.8, -0.5, 3.6, 0.5, 0.55, 0.95, '#2a2c2f', N8); for (const k of [-1, 1]) for (const [a, b] of [[-2.9, 0.9], [0.9, -2.9]]) S.pipe([a, k * 0.75, 0.95], [b, k * 0.75, 2.6], 0.07, '#8f979c', 5); S.box(-3.8, -1.2, 1.7, 1.2, 2.6, 4.9, '#fbf7ee', N8); S.box(-3.82, -1.22, 1.72, 1.22, 3.1, 3.5, '#c8102e', N8); slab(S, 1.7, -1.1, 3.1, 1.1, 2.7, 2.8, '#8f979c'); wheels(S, [-2.7, 2.8], 1.0, 0.45); } },
  firetruck: { solid: [4.4, 1.35], build(S) { S.box(-4.2, -1.3, 4.2, 1.3, 0.75, 2.2, '#c8102e', N8); S.box(-4.0, -1.25, 1.8, 1.25, 2.2, 3.1, '#c8102e', { ...N8, top: '#b9c0c2' }); S.box(1.8, -1.22, 4.0, 1.22, 2.2, 3.15, '#26313a', { ...N8, side: 'glass', top: '#c8102e' }); S.box(-4.22, -1.32, 4.22, 1.32, 1.35, 1.55, '#f6e04a', N8); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) S.box(-3.6 + i * 1.7, k * 1.31 - 0.02, -2.2 + i * 1.7, k * 1.31 + 0.02, 1.65, 2.75, '#c3c9cc', { ...N8, side: 'ribs', bay: 0.6, tiles: 1, floor: 0.6 }); S.box(2.3, -0.8, 2.7, 0.8, 3.15, 3.35, '#1c5fa8', N8); S.pipe([2.6, 0, 3.4], [4.2, 0, 3.75], 0.09, '#e9ecec', 6); S.box(-4.1, -1.1, 4.1, 1.1, 0.5, 0.75, '#2a2c2f', N8); wheels(S, [-2.9, -1.5, 2.9], 1.05, 0.62); } },
});
const SMALL = new Map();
const propParts = (S, name) => { if (!SMALL.has(name)) SMALL.set(name, parts(S, PROPS[name].build)); return SMALL.get(name); };
const WALLS = ['#f3e2c2', '#f1c79b', '#e79f83', '#a6cfc3', '#8fc0d8', '#f5d77f', '#f3eee2', '#dba39b', '#b8d4a3'];
const ROOFS = ['#b0503c', '#8c3f35', '#5f7f86', '#4f7360', '#a9adad', '#c08a55'];
const flatRoof = (S, x0, y0, x1, y1, h, r) => { // parapet, stair house, tank, panels
  S.box(x0 - 0.25, y0 - 0.25, x1 + 0.25, y1 + 0.25, h - 0.3, h + 0.05, '#ece6d8', { foot: false, top: '#cfc8b8' });
  for (const [a, b, c, d] of [[x0 - 0.25, y0 - 0.25, x1 + 0.25, y0], [x0 - 0.25, y1, x1 + 0.25, y1 + 0.25], [x0 - 0.25, y0, x0, y1], [x1, y0, x1 + 0.25, y1]]) S.box(a, b, c, d, h, h + 0.8, '#ece6d8', { foot: false });
  const L = x1 - x0, m = (y0 + y1) / 2;
  S.box(x0 + 2, m - 1.6, x0 + 5.2, m + 1.6, h, h + 2.6, '#e3dccb');
  S.round(x0 + 7.4, m, 0.9, 0.9, h, h + 1.7, '#26384a', { n: 10, lid: '#31475c', foot: false }); S.round(x0 + 9.6, m, 0.9, 0.9, h, h + 1.7, '#26384a', { n: 10, lid: '#31475c', foot: false });
  if (L > 18 && r() < 0.8) S.solar(x0 + 12, y0 + 1, x1 - 1.5, y1 - 0.8, h);
};
// One bar of flats, front to -y: shops below an arcade or homes, balconies above.
function flats(S, w, d, floors, color, r, shop) {
  const h = floors * 3.2 + (shop ? 0.8 : 0), g = shop ? 4 : 0;
  S.plinth(-w / 2, -d / 2, w / 2, d / 2, 0.02);
  if (shop) {
    S.floor(-w / 2, -d / 2, w / 2, -d / 2 + 2.6, 0.02);
    S.box(-w / 2, -d / 2 + 2.6, w / 2, d / 2, 0, 4, '#ffffff', { side: 'shops', floor: 4, foot: false, top: null });
    for (let x = -w / 2 + 0.3; x <= w / 2; x += 3.6) S.box(x - 0.22, -d / 2, x + 0.22, -d / 2 + 0.45, 0, 4, '#f3eee2', { foot: false, top: null });
    S.quad('plain', [[-w / 2, -d / 2, 4], [w / 2, -d / 2, 4], [w / 2, -d / 2 + 2.6, 4], [-w / 2, -d / 2 + 2.6, 4]], '#a89f8d');
  }
  S.box(-w / 2, -d / 2, w / 2, d / 2, g, h, color, { side: 'homes', top: null });
  const n = Math.round(w / 3.6), rail = r.pick(['#ffffff', '#4a5a60', '#7f5a3c', '#e9e2d2']);
  for (let f = shop ? 1 : 1; f < floors; f++) for (let i = 0; i < n; i++) {
    if ((i + (f % 2 ? 0 : 1)) % 2) continue;
    const x = -w / 2 + ((i + 0.5) * w) / n, z = f * 3.2 + (shop ? 0.8 : 0);
    for (const k of floors > 3 || !shop ? [-1, 1] : [-1]) { const y = (k * d) / 2, o = y + k * 1.25, [a, b] = k < 0 ? [o, y] : [y, o]; S.box(x - 1.5, a, x + 1.5, b, z - 0.02, z + 0.14, '#f3eee2', { foot: false }); S.quad('plain', [[x - 1.5, o, z + 0.14], [x + 1.5, o, z + 0.14], [x + 1.5, o, z + 1.05], [x - 1.5, o, z + 1.05]], rail); }
  }
  flatRoof(S, -w / 2, -d / 2, w / 2, d / 2, h, r);
  if (S.walk) flatsClose(S, w, d, shop);
}
// What only a walker sees of a block of flats: shop signs, café tables under the arcade, the way in.
const SHOPS = ['Boulanjri', 'Famasi', 'Kafe Lakay', 'Libreri', 'Kwafè', 'Restoran', 'Magazen', 'Telefòn', 'Fri ak Legim', 'Kouti', 'Pwasonri', 'Papetri', 'Kreyasyon', 'Pen Cho'];
const BOARDS = [['#23405a', '#ffffff'], ['#c8102e', '#ffffff'], ['#f2b632', '#2a2016'], ['#1f6f8b', '#ffffff'], ['#2c7a55', '#ffffff'], ['#f6f1e4', '#7a2230']];
function door(S, x, y, color, { w = 1.0, h = 2.15, step = 0.14, z = 0 } = {}) { // on a wall facing -y
  S.box(x - w / 2 - 0.12, y - 0.07, x + w / 2 + 0.12, y, z, z + h + 0.12, '#f6f3ea', N8); S.box(x - w / 2, y - 0.11, x + w / 2, y, z + 0.02, z + h, color, N8);
  for (const k of [0.25, 0.62]) S.box(x - w * 0.34, y - 0.13, x + w * 0.34, y - 0.1, z + h * k, z + h * (k + 0.27), color, { ...N8, dark: 0.62 });
  S.box(x + w * 0.36, y - 0.17, x + w * 0.42, y - 0.1, z + h * 0.46, z + h * 0.5, '#d9c27a', N8);
  if (step) S.box(x - w / 2 - 0.2, y - 0.75, x + w / 2 + 0.2, y, z - 0.4, z + step * 0.5, '#cfc8b8', N8);
}
function flatsClose(S, w, d, shop) {
  const r = S.r2, y = -d / 2, at = S.at, uv = (x, z) => S.uv([x, z]), rot = Math.atan2(at[3], at[2]);
  if (!shop) {
    S.box(-1.9, y - 1.6, 1.9, y, 2.75, 2.92, '#e9e4d6', N8); for (const x of [-1.75, 1.75]) S.pipe([x, y - 1.45, 0], [x, y - 1.45, 2.75], 0.06, '#7f878c', 8);
    S.box(-1.35, y - 0.06, 1.35, y, 0, 2.6, '#f6f3ea', N8); for (const x of [-0.62, 0.62]) { S.box(x - 0.55, y - 0.1, x + 0.55, y, 0.05, 2.4, '#33505c', { ...N8, side: 'glass' }); S.box(x - 0.55, y - 0.12, x + 0.55, y - 0.09, 1.0, 1.08, '#d9c27a', N8); }
    S.box(-1.9, y - 1.6, 1.9, y, -4, 0.06, '#cfc8b8', N8); S.floor(-1.9, y - 1.6, 1.9, y, 0.06); stairs(S, -1.9, 1.9, y - 1.6, 0.06, 0, 9); for (const x of [-2.9, 2.9]) S.prop('planter', ...uv(x, y - 0.9), rot);
    return;
  }
  for (let x = -w / 2 + 0.55; x + 6.6 < w / 2; x += 7.2) {
    const [bg, ink] = r.pick(BOARDS), n = r.pick(SHOPS); S.sign(n, x, y - 0.05, x + 6.7, y - 0.05, 3.3, 4.0, { bg, ink });
    const hang = x + 3.35; S.box(hang - 0.03, y - 1.15, hang + 0.03, y, 3.02, 3.06, '#3d474d', N8);
    if (/Kafe|Resto|Boul|Pen/.test(n)) for (const k of [1.2, 3.4, 5.6]) S.prop(bg === '#c8102e' ? 'cafeRed' : bg === '#f2b632' ? 'cafeYellow' : 'cafeBlue', ...uv(x + k, y - 1.3), r() * TAU);
    else if (r() < 0.6) S.prop('planter', ...uv(x + 3.4, y - 0.95), rot);
  }
}
// A terraced house, front to -y: two floors, a gallery, a metal roof.
function house(S, w, r) {
  const d = 9, h = 6, c = r.pick(WALLS), roof = r.pick(ROOFS), z = 3;
  S.plinth(-w / 2, -d / 2 - 2, w / 2, d / 2, 0.25);
  S.box(-w / 2, -d / 2, w / 2, d / 2, 0.25, h, c, { side: 'homes', bay: 3, floor: 2.9, top: null });
  S.gable(-w / 2, -d / 2, w / 2, d / 2, h, 2.1, roof, { over: 0.45, wall: c });
  S.quad('ribs', [[-w / 2, -d / 2 - 2.2, z - 0.35], [w / 2, -d / 2 - 2.2, z - 0.35], [w / 2, -d / 2, z + 0.35], [-w / 2, -d / 2, z + 0.35]], roof, [[0, 0], [w / 2.4, 0], [w / 2.4, 0.4], [0, 0.4]]);
  for (const x of [-w / 2 + 0.2, 0, w / 2 - 0.2]) S.box(x - 0.09, -d / 2 - 2.05, x + 0.09, -d / 2 - 1.87, 0.25, z - 0.3, '#ffffff', { foot: false, top: null });
  if (!S.walk) return;
  // Up close: a front door, a step up to the gallery, its railing, a hedge.
  door(S, -w / 4, -d / 2, S.r2.pick(['#7a3b2a', '#2f5d6b', '#3f6e57', '#8a5a33', '#a3202c']), { z: 0.25, step: 0 });
  S.box(-w / 4 - 0.75, -d / 2 - 2.35, -w / 4 + 0.75, -d / 2 - 1.95, -0.4, 0.12, '#cfc8b8', N8);
  for (const h of [0.72, 1.1]) S.box(0.05, -d / 2 - 2.0, w / 2 - 0.2, -d / 2 - 1.94, h, h + 0.05, '#ffffff', N8); for (let x = 0.2; x < w / 2 - 0.2; x += 0.22) S.box(x - 0.015, -d / 2 - 1.985, x + 0.015, -d / 2 - 1.955, 0.25, 1.1, '#ffffff', { ...N8, top: null });
  if (S.r2() < 0.75) S.prop('bush', ...S.uv([w / 4 + S.r2.in(-0.6, 0.6), -d / 2 - 2.9]), S.r2() * TAU, S.r2.in(0.7, 1.05));
}
// An open tank: walls you can look into, water a little below the rim.
function basin(S, x0, y0, x1, y1, h, col, lanes) {
  const w = 0.5; S.box(x0, y0, x1, y1, -4, h, '#d5d1c6', { top: null, foot: true }); S.box(x0 + w, y0 + w, x1 - w, y1 - w, h - 1, h, '#aaa69a', { top: null, foot: false });
  for (const [a, b, c, d] of [[x0, y0, x1, y0 + w], [x0, y1 - w, x1, y1], [x0, y0, x0 + w, y1], [x1 - w, y0, x1, y1]]) S.quad('plain', [[a, b, h], [c, b, h], [c, d, h], [a, d, h]], '#e6e2d8');
  S.quad('water', [[x0 + w, y0 + w, h - 0.7], [x1 - w, y0 + w, h - 0.7], [x1 - w, y1 - w, h - 0.7], [x0 + w, y1 - w, h - 0.7]], col);
  for (let i = 1; i < lanes; i++) { const y = y0 + ((y1 - y0) * i) / lanes; S.box(x0, y - 0.6, x1, y + 0.6, h - 1, h + 0.05, '#dedacf', { foot: false }); for (const k of [-0.55, 0.55]) S.box(x0, y + k - 0.03, x1, y + k + 0.03, h + 1, h + 1.06, '#e3b23c', { foot: false }); for (let x = x0; x <= x1; x += 4) S.box(x - 0.03, y - 0.58, x + 0.03, y - 0.52, h, h + 1, '#e3b23c', { foot: false }); }
}
function greenhouse(S, u, v, L = 34, rot = 0) {
  S.stand(u, v, rot, 5); const n = 9, w = 5.2, H = 4.6, p = (j) => [-Math.cos((j / n) * Math.PI) * w, Math.sin((j / n) * Math.PI) * H];
  for (let j = 0; j < n; j++) { const [a, z] = p(j), [b, y] = p(j + 1); S.quad('ribs', [[a, L, z - 0.2], [a, -L, z - 0.2], [b, -L, y - 0.2], [b, L, y - 0.2]], '#e6f1ee', [[0, 0], [17, 0], [17, 0.5], [0, 0.5]]); }
  for (const y of [-L, L]) for (let j = 0; j < n; j++) S.quad('glass', [[0, y, -0.5], [p(j)[0], y, p(j)[1] - 0.2], [p(j + 1)[0], y, p(j + 1)[1] - 0.2]], '#bcd3cd');
  if (S.walk) for (const k of [-1, 1]) { S.box(-1.1, k * L - 0.08, 1.1, k * L + 0.08, -0.3, 2.3, '#f4f6f5', N8); S.box(-0.95, k * L - 0.1, 0.95, k * L + 0.1, 0, 2.15, '#7fa09a', { ...N8, side: 'glass' }); for (const x of [-1, 0, 1]) S.box(x * 0.95 - 0.04, k * L - 0.12, x * 0.95 + 0.04, k * L + 0.12, 0, 2.2, '#f4f6f5', N8); for (let y = -L; y <= L; y += 4.25) for (let j = 0; j < n; j++) { const [a, z] = p(j), [b, q] = p(j + 1); S.pipe([a * 1.01, y, z - 0.2], [b * 1.01, y, q - 0.2], 0.04, '#dfe5e4', 4); } }
  S.foot([[-5, -L], [5, -L], [5, L], [-5, L]], 3.4); S.block([[-5.2, -L], [5.2, -L], [5.2, L], [-5.2, L]], 0, 4);
}
// ---- Public buildings: used by the hospital, the campus and the water plant ----
// Steps down from a floor at height `z` in front of a wall facing -y; the ground hides the ones it does not need.
function stairs(S, x0, x1, y, z, deep = 1.4, n = 12) { S.floor(x0, y - deep, x1, y, z); for (let i = 0; i < n; i++) S.floor(x0, y - deep - (i + 1) * 0.32, x1, y - deep - i * 0.32, z - (i + 1) * 0.165); S.box(x0, y - deep, x1, y, -4, z, '#d8d1c1', N8); for (let i = 0; i < n; i++) S.box(x0, y - deep - (i + 1) * 0.32, x1, y - deep, -4, z - (i + 1) * 0.165, i % 2 ? '#d2cbbb' : '#dbd4c5', N8); }
function rail(S, x0, x1, y, z, c = '#ffffff') { for (const h of [0.55, 1.0]) S.box(x0, y - 0.03, x1, y + 0.03, z + h, z + h + 0.06, c, N8); const n = Math.max(1, Math.round((x1 - x0) / (S.walk ? 0.45 : 1.8))); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; S.box(x - 0.025, y - 0.025, x + 0.025, y + 0.025, z, z + 1.0, c, { ...N8, top: null }); } }
// Rooms behind open galleries, the way tropical schools and wards are built: shade, a breeze through, a wide roof
// with a raised ridge that lets the heat out. Front to -y.
function gallery(S, w, d, floors, { wall = '#f3e2c2', roof = '#5f7f86', post = '#ffffff', half = 8, both = false, rise = 2.4, solar = false, z = 0.4 } = {}) {
  const F = 3.3, g = 2.4, h = z + floors * F, sides = both ? [-1, 1] : [-1];
  S.plinth(-w / 2, -d / 2 - g, w / 2, d / 2 + (both ? g : 0), z, '#c3bcac');
  S.box(-w / 2, -d / 2, w / 2, d / 2, z, h, wall, { side: 'rooms', floor: F, top: null });
  if (floors > 1) for (const k of sides) for (let f = 1; f < floors; f++) S.box(-w / 2, k < 0 ? -d / 2 - g : d / 2, w / 2, k < 0 ? -d / 2 : d / 2 + g, z + f * F - 0.22, z + f * F, '#e9e4d6', N8);
  const n = Math.round(w / 3.6);
  for (const k of sides) { const y = k * (d / 2 + g - 0.16); for (let i = 0; i <= n; i++) { const x = clamp(-w / 2 + (w * i) / n, -w / 2 + 0.14, w / 2 - 0.14); S.box(x - 0.13, y - 0.13, x + 0.13, y + 0.13, z, h, post, { ...N8, top: null }); } for (let f = 1; f < floors; f++) rail(S, -w / 2, w / 2, y, z + f * F, post); S.box(-w / 2, y - 0.1, w / 2, y + 0.1, h - 0.3, h, post, N8); }
  // Roof in two levels, with the open ridge between them.
  const Y0 = -d / 2 - g - 0.7, Y1 = d / 2 + (both ? g : 0) + 0.7, m = (Y0 + Y1) / 2, e = 1.1, X = w / 2 + 0.8, t = (2 * X) / 2.4, k = 0.72;
  const yk = (s) => (s < 0 ? Y0 + (m - Y0) * k : Y1 - (Y1 - m) * k), hk = h + rise * k;
  for (const s of [-1, 1]) { const a = s < 0 ? Y0 : Y1; S.quad('ribs', [[-X * s, a, h - 0.1], [X * s, a, h - 0.1], [X * s, yk(s), hk], [-X * s, yk(s), hk]].map((p) => p), roof, [[0, 0], [t, 0], [t, 1], [0, 1]]); S.quad('ribs', [[-X * s, yk(s) + s * e, hk + 0.55], [X * s, yk(s) + s * e, hk + 0.55], [X * s, m, h + rise + 0.75], [-X * s, m, h + rise + 0.75]], roof, [[0, 0], [t, 0], [t, 0.5], [0, 0.5]]); S.quad('plain', [[-X * s, yk(s), hk - 0.1], [X * s, yk(s), hk - 0.1], [X * s, yk(s), hk + 0.62], [-X * s, yk(s), hk + 0.62]], '#4a5358'); }
  for (const x of [-w / 2, w / 2]) { S.quad('plain', [[x, Y0 + 0.7, h], [x, Y1 - 0.7, h], [x, yk(1), hk - 0.05], [x, yk(-1), hk - 0.05]], wall); S.quad('plain', [[x, yk(-1), hk], [x, yk(1), hk], [x, m, h + rise + 0.7]], '#59646a'); }
  if (solar) for (let x = -w / 2 + 2; x + 5 < w / 2; x += 6) { const q = (v) => h - 0.1 + (rise * k + 0) * v + 0.14, y = (v) => Y0 + (yk(-1) - Y0) * v; S.quad('panel', [[x, y(0.2), q(0.2)], [x + 5, y(0.2), q(0.2)], [x + 5, y(0.86), q(0.86)], [x, y(0.86), q(0.86)]], '#ffffff', [[0, 0], [2.5, 0], [2.5, 2], [0, 2]]); }
  S.foot([[-w / 2, Y0], [w / 2, Y0], [w / 2, Y1], [-w / 2, Y1]], h);
  // Stairs between the floors at one end, and steps to the ground.
  if (floors > 1) { for (let f = 0; f < floors - 1; f++) for (let i = 0; i < 11; i++) { const x = w / 2 + 0.4 + (f % 2 ? 10 - i : i) * 0.3; S.box(x, -d / 2 - g, x + 0.32, -d / 2 - g + 1.5, z + f * F + (i + 1) * 0.3 - 0.25, z + f * F + (i + 1) * 0.3, '#d8d1c1', N8); } S.box(w / 2, -d / 2 - g - 0.1, w / 2 + 4, -d / 2 - g + 1.7, z + (floors - 1) * F - 0.2, z + (floors - 1) * F, '#e9e4d6', N8); for (const y of [-d / 2 - g, -d / 2 - g + 1.6]) S.box(w / 2 + 3.76, y - 0.12, w / 2 + 4, y + 0.12, -4, z + (floors - 1) * F, post, N8); }
}
// A covered path between two points on posts.
function covered(S, a, b, w = 3, h = 3, roof = '#e9ecec') {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.ceil(L / 7);
  for (let i = 0; i < n; i++) { const l = L / n, c = (i + 0.5) / n; S.stand(a[0] + (b[0] - a[0]) * c, a[1] + (b[1] - a[1]) * c, rot); S.box(-l / 2 - 0.05, -w / 2 - 0.3, l / 2 + 0.05, w / 2 + 0.3, h, h + 0.16, roof, { ...N8, topMat: 'ribs' }); for (const k of [-1, 1]) S.pipe([0, (k * w) / 2, -2], [0, (k * w) / 2, h], 0.07, '#ffffff', 6); S.foot([[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]], h); }
}
// Panels on slanting frames over a double row of parked cars.
function carport(S, u, v, rot, n, r, fill = 0.75) {
  S.stand(u, v, rot, 4); const w = n * 2.8;
  for (let i = 0; i <= n; i += 3) { const x = -w / 2 + i * 2.8; S.pipe([x, 0, -2], [x, 0, 2.6], 0.13, '#e6e9e9', 8); S.pipe([x, 0, 1.6], [x, -4.6, 2.75], 0.07, '#e6e9e9', 6); S.pipe([x, 0, 1.6], [x, 4.6, 3.45], 0.07, '#e6e9e9', 6); }
  const z = (y) => 3.15 + y * 0.075; S.quad('panel', [[-w / 2, -5.2, z(-5.2)], [w / 2, -5.2, z(-5.2)], [w / 2, 5.2, z(5.2)], [-w / 2, 5.2, z(5.2)]], '#ffffff', [[0, 0], [w / 3.4, 0], [w / 3.4, 6], [0, 6]]); S.quad('plain', [[-w / 2, -5.2, z(-5.2) - 0.1], [w / 2, -5.2, z(-5.2) - 0.1], [w / 2, 5.2, z(5.2) - 0.1], [-w / 2, 5.2, z(5.2) - 0.1]], '#aeb6ba');
  S.foot([[-w / 2, -5], [w / 2, -5], [w / 2, 5], [-w / 2, 5]], 3.1);
  for (let i = 0; i < n; i++) for (const k of [-1, 1]) if (r() < fill) S.car(...S.uv([-w / 2 + 1.4 + i * 2.8, k * 2.7]), rot + (k * Math.PI) / 2, r.pick(CARS));
}
// A fence of thin posts and rails that follows the ground; a gap wherever `open(u, v)` says so.
function fence(S, pts, { h = 1.5, c = '#e9e6dc', open = () => false } = {}) {
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 5), rot = Math.atan2(b[1] - a[1], b[0] - a[0]); for (let k = 0; k < n; k++) { const u = a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, v = a[1] + ((b[1] - a[1]) * (k + 0.5)) / n, l = L / n / 2; if (open(u, v)) continue; S.stand(u, v, rot, 1); S.box(-l, -0.14, l, 0.14, -2, 0.45, '#d4ccba', N8); S.box(-l - 0.14, -0.17, -l + 0.17, 0.17, -2, h + 0.1, '#d4ccba', N8); for (const z of [0.8, h - 0.1]) S.box(-l, -0.02, l, 0.02, z, z + 0.05, c, N8); if (S.walk) for (let x = -l + 0.4; x < l; x += 0.3) S.box(x - 0.012, -0.012, x + 0.012, 0.012, 0.45, h, c, { ...N8, top: null }); S.block([[-l, -0.15], [l, -0.15], [l, 0.15], [-l, 0.15]], 0, 2); } }
}
// A long tank on a lorry (water), and a white ambulance.
function tanker(S, c) { S.loft([[-7.2, 0, 2.05, 0.1, 0.1], [-7.15, 0, 2.05, 0.95, 0.75], [-6.8, 0, 2.05, 1.15, 0.92], [0.9, 0, 2.05, 1.15, 0.92], [1.25, 0, 2.05, 0.95, 0.75], [1.3, 0, 2.05, 0.1, 0.1]], (j, a) => (a > 0.97 || a < 0.04 || (a > 0.46 && a < 0.54) ? '#ffffff' : c), { n: 20 }); S.box(-6, -0.3, -4.6, 0.3, 2.9, 3.05, '#e9ecec', N8); S.box(2.0, -1.2, 4.3, 1.2, 0.55, 1.75, '#f4f2ec', N8); S.quad('glass', [[4.3, -1.1, 1.75], [4.3, 1.1, 1.75], [3.9, 1.0, 2.7], [3.9, -1.0, 2.7]], '#26313a'); S.box(2.05, -1.12, 3.92, 1.12, 1.75, 2.72, '#26313a', { ...N8, side: 'glass', top: '#f4f2ec' }); cabDetail(S, 2.0, 4.3, 1.2, 1.75, 2.72, '#f4f2ec'); S.box(-7.1, -0.5, 4.1, 0.5, 0.6, 1.15, '#2a2c2f', N8); S.box(4.28, -1.1, 4.42, 1.1, 0.5, 0.85, '#3b4146', N8); wheels(S, [-6.2, -4.9, 3.1], 1.0, 0.48); S.block([[-7.2, -1.2], [4.4, -1.2], [4.4, 1.2], [-7.2, 1.2]], 0, 3); }
function ambulance(S) {
  const W = '#fbfbf8'; S.box(-2.9, -1.0, 1.2, 1.0, 0.45, 2.55, W, { ...N8 }); S.quad('plain', [[1.2, -1.0, 0.45], [2.75, -0.95, 0.45], [2.75, -0.95, 1.15], [1.2, -1.0, 1.35]], W); S.quad('plain', [[1.2, 1.0, 0.45], [2.75, 0.95, 0.45], [2.75, 0.95, 1.15], [1.2, 1.0, 1.35]], W); S.quad('plain', [[2.75, -0.95, 0.45], [2.75, 0.95, 0.45], [2.75, 0.95, 1.15], [2.75, -0.95, 1.15]], W); S.quad('plain', [[1.85, -0.95, 1.32], [2.75, -0.95, 1.15], [2.75, 0.95, 1.15], [1.85, 0.95, 1.32]], W);
  S.quad('glass', [[1.85, -0.92, 1.32], [1.85, 0.92, 1.32], [1.2, 0.88, 2.2], [1.2, -0.88, 2.2]], '#26313a'); for (const k of [-1, 1]) { S.quad('glass', [[1.2, k * 0.985, 1.36], [1.8, k * 0.96, 1.33], [1.2, k * 0.92, 2.15]], '#26313a'); S.box(-2.92, k * 1.005 - 0.01, 1.21, k * 1.005 + 0.01, 1.05, 1.35, '#c8102e', N8); S.box(-2.92, k * 1.005 - 0.01, 1.21, k * 1.005 + 0.01, 1.4, 1.48, '#1c5fa8', N8); S.box(-0.6, k * 1.01 - 0.01, 0.5, k * 1.01 + 0.01, 1.65, 2.2, '#2a3942', { ...N8, side: 'glass' }); S.box(2.7, k * 0.72 - 0.16, 2.78, k * 0.72 + 0.16, 0.78, 0.98, '#fff7dd', N8); S.box(-2.93, k * 0.85 - 0.1, -2.88, k * 0.85 + 0.1, 0.8, 1.1, '#c8102e', N8); }
  S.box(0.5, -0.7, 0.85, 0.7, 2.55, 2.72, '#1c5fa8', N8); S.sign('Anbilans', -2.4, -1.03, -0.7, -1.03, 1.7, 2.1, { bg: '#fbfbf8', ink: '#c8102e' }); S.sign('Anbilans', -0.7, 1.03, -2.4, 1.03, 1.7, 2.1, { bg: '#fbfbf8', ink: '#c8102e' }); S.box(-2.95, -0.95, 2.8, 0.95, 0.35, 0.47, '#33383c', N8); wheels(S, [-1.85, 1.75], 0.88, 0.36); S.block([[-2.95, -1], [2.8, -1], [2.8, 1], [-2.95, 1]], 0, 2.5); S.foot([[-2.9, -1], [2.7, -1], [2.7, 1], [-2.9, 1]], 2.4);
}
// Painting helpers, in metres.
const R = (g, c, x0, y0, x1, y1) => { g.fillStyle = c; g.fillRect(x0, y0, x1 - x0, y1 - y0); };
let VIEW = null; // the part being painted (u0, v0, u1, v1), or everything
function speckle(g, r, x0, y0, x1, y1, n, cols, s = 1.4) {
  for (let i = 0; i < n; i++) {
    const c = r.pick(cols), a = 0.12 + r() * 0.2, z = s * (0.5 + r()), x = r.in(x0, x1), y = r.in(y0, y1), t = r() * 3;
    if (VIEW && (x < VIEW[0] - 3 || x > VIEW[2] + 3 || y < VIEW[1] - 3 || y > VIEW[3] + 3)) continue;
    g.fillStyle = c; g.globalAlpha = a; g.beginPath(); g.ellipse(x, y, z, z * 0.7, t, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}
const GRASS = ['#2c3d1c', '#5a6c38', '#41562a', '#6f7548', '#36481f'];
function lawn(g, r, x0, y0, x1, y1, c = '#475a2d', cols = GRASS) { R(g, c, x0, y0, x1, y1); speckle(g, r, x0, y0, x1, y1, ((x1 - x0) * (y1 - y0)) / 9, cols); }
const DRY = ['#6f6543', '#9c8f66', '#837a50', '#a89c78', '#5f6138'];
function dash(g, x0, y0, x1, y1, w = 0.2, on = 3, off = 4, c = '#e9e6da') { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(on ? [on, off] : []); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); }

// ---------------------------------------------------------------------------
// New town
// ---------------------------------------------------------------------------
async function town({ brg }, ctx, K) {
  const S = new Place(ctx, K, brg), r = (S.r = dice(2026)); S.r2 = dice(31); // r2: for a walk's extras, so the town itself stays the same
  const COL = [[14, 118], [132, 236], [250, 354]], cols = [...COL.map(([a, b]) => [-b, -a]).reverse(), ...COL], rows = [[-205, -125], [-111, -31], [-17, 63], [77, 157], [171, 251]];
  const kind = (i, j) => { const c = i < 3 ? 2 - i : i - 3; if (j === 2 && c === 0) return 'park'; if (j === 0 && c < 2) return 'shops'; if (j === 1 && c < 2) return 'flats'; if (i === 1 && j === 2) return 'school'; if (i === 4 && j === 2) return 'market'; if (j === 3 && c === 0) return 'flats'; return 'homes'; };
  const blocks = cols.flatMap(([u0, u1], i) => rows.map(([v0, v1], j) => ({ u0, u1, v0, v1, k: kind(i, j), m: [(u0 + u1) / 2, (v0 + v1) / 2] })));
  const parked = [];
  for (const b of blocks) {
    await S.breathe();
    const { u0, u1, v0, v1, m: [mu, mv], k } = b;
    if (k === 'shops' || k === 'flats') {
      const shop = k === 'shops', F = shop ? 5 : 4, D = 12;
      // Long sides in two houses each, short sides one: a green court in the middle.
      for (const [v, rot] of [[v0 + 4 + D / 2, 0], [v1 - 4 - D / 2, Math.PI]]) for (const s of [-1, 1]) { shop ? S.stand(mu + s * 24.2, v, rot, 20) : S.seat(mu + s * 24.2, v, rot, 23.4, 6); flats(S, 46.8, D, F - (r() < 0.4 ? 1 : 0), r.pick(WALLS), r, shop); }
      for (const [u, rot] of [[u0 + 4 + D / 2, -Math.PI / 2], [u1 - 4 - D / 2, Math.PI / 2]]) { shop ? S.stand(u, mv, rot, 14) : S.seat(u, mv, rot, 18, 6); flats(S, 36, D, F - 1, r.pick(WALLS), r, shop); }
      for (let i = 0; i < 9; i++) S.tree(r.in(u0 + 26, u1 - 26), r.in(v0 + 26, v1 - 26), r.in(0.8, 1.25));
    } else if (k === 'homes') {
      for (const [v, rot] of [[v0 + 9.5, 0], [v1 - 9.5, Math.PI]]) for (let i = 0; i < 15; i++) { if (i === 5 || i === 10) continue; S.stand(u0 + 6.6 + i * 6.5, v, rot, 4); house(S, 6.3, r); }
      for (let i = 0; i < 13; i++) S.tree(u0 + 6 + i * 7.7 + r.in(-2, 2), mv + r.in(-14, 14), r.in(0.6, 1.1));
    } else if (k === 'school') {
      S.stand(mu, v1 - 12, Math.PI, 20); S.plinth(-38, -6, 38, 6); S.box(-38, -6, 38, 6, 0.5, 7.4, '#f5d77f', { side: 'homes', top: null }); S.hip(-38, -6, 38, 6, 7.4, 2.6, '#b0503c');
      S.stand(u0 + 13, mv - 6, -Math.PI / 2, 14); S.plinth(-22, -6, 22, 6); S.box(-22, -6, 22, 6, 0.5, 7.4, '#f3eee2', { side: 'homes', top: null }); S.hip(-22, -6, 22, 6, 7.4, 2.6, '#b0503c');
      for (let i = 0; i < 8; i++) S.tree(u0 + 24 + i * 10, v0 + 3, 0.9);
    } else if (k === 'market') {
      for (const [i, c] of [['0', '#c08a55'], ['1', '#5f7f86'], ['2', '#b0503c']]) {
        S.stand(mu - 32 + i * 32, mv + 4, 0, 14);
        for (let x = -11; x <= 11; x += 5.5) for (const y of [-22, -7.5, 7.5, 22]) S.box(x - 0.18, y - 0.18, x + 0.18, y + 0.18, -3, 5, '#e9e2d2', { foot: false, top: null });
        S.gable(-12.5, -24, 12.5, 24, 5, 3.4, c, { along: 'y', over: 1.2, wall: '#e9e2d2' }); S.foot([[-13, -25], [13, -25], [13, 25], [-13, 25]], 5);
        for (let y = -20; y <= 20; y += 5) for (const x of [-7, 0, 7]) { const c = r.pick(['#d9772b', '#7ba648', '#e3b23c', '#c8102e', '#f1efe9']); if (S.walk) S.prop('stall' + Math.floor(S.r2() * 3), ...S.uv([x, y]), 0); else S.box(x - 1.6, y - 1, x + 1.6, y + 1, 0, 1, '#a98a5e', { foot: false, top: c }); }
      }
    } else if (k === 'park') {
      const s = Math.sign(mu);
      for (let i = 0; i < 26; i++) { const a = r() * TAU, d = r.in(20, 48); const u = mu + s * 4 + Math.cos(a) * d, v = mv + Math.sin(a) * d * 0.72, k = r.in(0.9, 1.6); if (Math.abs(d - 41) > 4) S.tree(u, v, k); }
      if (s > 0) { S.stand(mu + 4, mv, 0, 5); S.plinth(-5, -5, 5, 5, 0.9, '#e9e2d2'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; S.box(Math.cos(a) * 4 - 0.12, Math.sin(a) * 4 - 0.12, Math.cos(a) * 4 + 0.12, Math.sin(a) * 4 + 0.12, 0.9, 4, '#ffffff', { foot: false, top: null }); } S.round(0, 0, 5.4, 0.3, 4, 6.6, '#b0503c', { n: 8, mat: 'ribs', dark: 1 }); }
    }
    if (k !== 'park') for (let u = u0 + 5; u < u1 - 4; u += 6.2) for (const v of [v0 - 3.3, v1 + 3.3]) if (r() < 0.33) parked.push([u, v, v < mv ? 0 : Math.PI]);
    if (k !== 'park') for (let u = u0 + 10; u < u1; u += 17) for (const v of [v0 + 1.4, v1 - 1.4]) S.tree(u + r.in(-1, 1), v, r.in(0.55, 0.8));
  }
  for (const [u, v, a] of parked) S.car(u, v, a, r.pick(CARS));
  // The boulevard from the station: palms both sides, benches of green in the middle.
  for (let v = -262; v <= 245; v += 19) if (v < -30 || v > 72) for (const s of [-1, 1]) { const k = r.in(0.85, 1.15); if (v > -230) S.palms.push([s * 11.1, v === -34 || v === 213 ? v + 2.4 : v, k]); }
  for (const u of [-48, -36, -24, 24, 36, 48]) S.palms.push([u, -226, r.in(0.9, 1.15)]);
  for (let i = 0; i < 150; i++) { const u = r.in(-372, 372), v = r.in(-292, -228); if (Math.abs(u) > 68 && Math.abs(v + 262 - Math.sin(u / 38) * 9) > 5) S.tree(u, v, r.in(0.6, 1.5)); }
  // The station building on the square, by the platform.
  S.stand(0, -278, Math.PI, 18); S.plinth(-26, -8, 26, 8, 0.4); S.box(-26, -8, 26, 8, 0.4, 7, '#f7f3e9', { side: 'shops', floor: 6.6, bay: 5, top: null });
  S.hip(-28, -10, 28, 10, 7, 3.6, '#c8102e', 1.2); S.box(-3.4, -3.4, 3.4, 3.4, 7, 15.5, '#f7f3e9', { top: null }); S.round(0, 0, 5.2, 0.2, 15.5, 19, '#c8102e', { n: 4, mat: 'ribs', dark: 1 });
  for (const [a, b] of [[-3.45, 0], [3.45, 0]]) S.box(a - 0.05, -1.3, a + 0.05, 1.3, 11.4, 14, '#fbfaf5', { foot: false });
  S.box(-1.3, -3.5, 1.3, -3.4, 11.4, 14, '#fbfaf5', { foot: false }); S.box(-0.08, -3.56, 0.08, -3.5, 12.6, 13.8, '#222', { foot: false }); S.box(-0.08, -3.56, 0.9, -3.5, 12.6, 12.76, '#222', { foot: false });
  S.start = [30, -206, 0.35]; S.edge = [-368, -314, 368, 266];
  if (S.walk) townClose(S, blocks);
  const painted = S.paint('m3d-town-ground', [-392, -322, 392, 290], matchMedia('(max-width: 760px)').matches ? 1.9 : 2.6, 14, (g) => {
    lawn(g, r, -392, -322, 392, 290, '#4d5733');
    const street = (x0, y0, x1, y1) => R(g, '#4b4e52', x0, y0, x1, y1);
    R(g, '#cbc3b2', -368, -219, 368, 265); // pavements; streets and blocks go on top
    const us = [-368 + 7, -243, -125, 125, 243, 368 - 7], vs = [-212, -118, -24, 70, 164, 258];
    for (const u of us) street(u - 4.6, -216, u + 4.6, 262); for (const v of vs) street(-365, v - 4.6, 365, v + 4.6);
    street(-10.5, -245, 10.5, 262); R(g, '#475f2c', -1.8, -205, 1.8, -28); R(g, '#475f2c', -1.8, 74, 1.8, 251);
    for (const v of vs) for (const u of [...us, 0]) street(u - 6, v - 6, u + 6, v + 6);
    for (const u of us) dash(g, u, -216, u, 262); for (const v of vs) dash(g, -365, v, 365, v);
    for (const v of vs) for (const u of [...us, 0]) for (const s of [-1, 1]) for (let i = -4; i <= 4; i++) { R(g, '#e4e1d6', u + i * 1 - 0.27, v + s * 6.4 - 1.1, u + i * 1 + 0.27, v + s * 6.4 + 1.1); R(g, '#e4e1d6', u + s * 7.4 - 1.1, v + i * 1 - 0.27, u + s * 7.4 + 1.1, v + i * 1 + 0.27); }
    for (const b of blocks) {
      const { u0, u1, v0, v1, k, m: [mu, mv] } = b;
      if (k === 'shops' || k === 'flats') { R(g, k === 'shops' ? '#d8cdb8' : '#c9c1ae', u0 + 1, v0 + 1, u1 - 1, v1 - 1); lawn(g, r, u0 + 20, v0 + 20, u1 - 20, v1 - 20); g.strokeStyle = '#d6c9ac'; g.lineWidth = 2; g.beginPath(); g.moveTo(u0 + 20, mv); g.lineTo(u1 - 20, mv); g.moveTo(mu, v0 + 20); g.lineTo(mu, v1 - 20); g.stroke(); }
      if (k === 'homes') { lawn(g, r, u0 + 1.5, v0 + 1.5, u1 - 1.5, v1 - 1.5, '#4f6330'); g.strokeStyle = 'rgba(235,228,208,0.8)'; g.lineWidth = 0.3; for (let u = u0 + 3.3; u < u1; u += 6.5) { g.beginPath(); g.moveTo(u, v0 + 14); g.lineTo(u, v1 - 14); g.stroke(); } g.beginPath(); g.moveTo(u0 + 3, mv); g.lineTo(u1 - 3, mv); g.stroke(); for (let i = 0; i < 26; i++) { const x = r.in(u0 + 4, u1 - 9), y = r() < 0.5 ? r.in(v0 + 17, mv - 7) : r.in(mv + 2, v1 - 22); R(g, r.pick(['#6b5539', '#5d4b31', '#7d8f45', '#546f33']), x, y, x + r.in(2, 5), y + r.in(2, 5)); } }
      if (k === 'school') { R(g, '#d9cfb8', u0 + 1, v0 + 1, u1 - 1, v1 - 1); lawn(g, r, u0 + 26, v0 + 6, u1 - 4, v1 - 24, '#446a30'); g.strokeStyle = '#f2efe4'; g.lineWidth = 0.35; const q = [u0 + 30, v0 + 9, u1 - 8, v1 - 27]; g.strokeRect(q[0], q[1], q[2] - q[0], q[3] - q[1]); g.beginPath(); g.moveTo((q[0] + q[2]) / 2, q[1]); g.lineTo((q[0] + q[2]) / 2, q[3]); g.stroke(); g.beginPath(); g.arc((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, 6, 0, TAU); g.stroke(); for (const [x, s] of [[q[0], 1], [q[2], -1]]) g.strokeRect(Math.min(x, x + s * 9), (q[1] + q[3]) / 2 - 9, 9, 18); }
      if (k === 'market') { R(g, '#d6c4a0', u0 + 1, v0 + 1, u1 - 1, v1 - 1); speckle(g, r, u0, v0, u1, v1, 500, ['#b79f77', '#efe3c8']); }
      if (k === 'park') { lawn(g, r, u0 - (mu > 0 ? 4 : 0), v0 + 1, u1 + (mu < 0 ? 4 : 0), v1 - 1, '#42602b'); const s = Math.sign(mu), c = mu + s * 4; g.strokeStyle = '#d9cba9'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(c, mv, 42, 29, 0, 0, TAU); g.moveTo(c - 48, mv); g.lineTo(c + 44, mv); g.moveTo(c, mv - 36); g.lineTo(c, mv + 36); g.stroke(); g.fillStyle = '#d9cba9'; g.beginPath(); g.arc(c, mv, 10, 0, TAU); g.fill(); if (s < 0) { g.fillStyle = '#e9e2d2'; g.beginPath(); g.arc(c, mv, 7.4, 0, TAU); g.fill(); g.fillStyle = '#4d93a3'; g.beginPath(); g.arc(c, mv, 6.4, 0, TAU); g.fill(); } }
    }
    // Station square: warm paving in a pattern, bus lane.
    g.strokeStyle = '#b9a986'; g.lineWidth = 3; g.beginPath(); for (let u = -372; u <= 372; u += 6) g[u > -372 ? 'lineTo' : 'moveTo'](u, -262 + Math.sin(u / 38) * 9); g.stroke();
    R(g, '#d8c7a6', -62, -322, 62, -221); g.strokeStyle = 'rgba(160,120,80,0.35)'; g.lineWidth = 0.35; for (let i = -62; i <= 62; i += 6) { g.beginPath(); g.moveTo(i, -322); g.lineTo(i, -221); g.stroke(); } for (let i = -322; i < -221; i += 6) { g.beginPath(); g.moveTo(-62, i); g.lineTo(62, i); g.stroke(); }
    R(g, '#4b4e52', -62, -251, 62, -242); dash(g, -62, -246.5, 62, -246.5, 0.2);
  });
  const bus = await K.loadModel('city-bus'), buses = [0, 1].map(() => { const o = bus.clone(); o.traverse((x) => (x.frustumCulled = false)); S.root.add(o); return o; });
  const loops = [[[-243, -212], [243, -212], [243, 164], [-243, 164], [-243, -212]], [[-125, -118], [-125, 258], [361, 258], [361, -118], [-125, -118]], [[125, -24], [-361, -24], [-361, 164], [125, 164], [125, -24]]].map((p) => S.route(p));
  const cars = Array.from({ length: 12 }, (_, i) => ({ go: drivenCar(S, CARS[i % CARS.length]), l: loops[i % 3], s: i * 137, v: 7 + (i % 3) }));
  for (const [i, o] of buses.entries()) { if (S.walk) { const d = blob(3.4, 12.4); d.position.y = 0.06; o.add(d); } cars.push({ go: (u, v, h, a) => { o.position.set(u, h, -v); o.rotation.y = a + Math.PI / 2; }, l: loops[0], s: 200 + i * 610, v: 6.5, long: 4 }); }
  await painted;
  return S.finish({ move: traffic(S, cars) });
}
// Vehicles on their loops. In a walk they stop for the visitor and for each other.
function traffic(S, cars) {
  let last = 0;
  return (t) => {
    const dt = clamp(t - last, 0, 0.2); last = t;
    for (const c of cars) {
      let s = c.s + t * c.v;
      if (S.walk) {
        c.k ??= c.v;
        const front = 3 + (c.long ?? 0), stop = [6, 9.5].some((d) => { const [u, v] = c.l(c.s + front + d - 3); return Math.hypot(S.visitor[0] - u, S.visitor[1] - v) < 2.6 || cars.some((o) => o !== c && o.now && Math.hypot(o.now[0] - u, o.now[1] - v) < 2.4); });
        if (!stop) c.held = 0; else c.held = (c.held ?? 0) + dt;
        c.k += ((stop && c.held < 25 ? 0 : c.v) - c.k) * Math.min(1, dt * (stop ? 6 : 1.2)); c.s += c.k * dt; s = c.s;
      }
      const [u, v, a] = c.l(s); c.now = [u, v]; c.go(u, v, S.ground(u, v) + 0.1, a);
    }
  };
}
// The town for someone walking through it: kerbs, lamps, benches, signs, people.
function townClose(S, blocks) {
  const r = S.r2;
  for (const { u0, u1, v0, v1, k, m: [mu, mv] } of blocks) {
    // Kerbs, in short pieces that follow the ground.
    const a = u0 === 14 ? 3.5 : 2.4, b = u1 === -14 ? 3.5 : 2.4, x0 = u0 - a, x1 = u1 + b, y0 = v0 - 2.4, y1 = v1 + 2.4;
    const kerb = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 9); for (let i = 0; i < n; i++) { const A = [p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n], B = [p[0] + ((q[0] - p[0]) * (i + 1)) / n, p[1] + ((q[1] - p[1]) * (i + 1)) / n], along = Math.abs(q[0] - p[0]) > 1; S.stand((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, along ? 0 : Math.PI / 2); const l = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2; S.box(-l, -0.13, l, 0.13, -0.3, 0.13, '#d9d3c4', N8); } };
    kerb([x0, y0], [x1, y0]); kerb([x0, y1], [x1, y1]); kerb([x0, y0], [x0, y1]); kerb([x1, y0], [x1, y1]);
    for (let u = u0 + 14; u < u1; u += 25) { S.prop('lamp', u, y0 + 0.5, -Math.PI / 2); S.prop('lamp', u + 11, y1 - 0.5, Math.PI / 2); }
    for (let v = v0 + 16; v < v1; v += 26) { S.prop('lamp', x0 + 0.5, v, Math.PI); S.prop('lamp', x1 - 0.5, v + 9, 0); }
    // Someone walking round the block, both ways, and a few standing.
    const w = 1.3, loop = [[x0 + w, y0 + w], [x1 - w, y0 + w], [x1 - w, y1 - w], [x0 + w, y1 - w], [x0 + w, y0 + w]], back = [...loop.slice(2), ...loop.slice(1, 3)].map(([p, q]) => [p + 0.3, q + 0.3]);
    S.person(...loop); S.person(...back); if (k === 'shops' || k === 'flats') { S.person(...[...loop].reverse().map(([p, q]) => [p - 0.35, q - 0.3])); S.person([mu - 18, y0 + 1.6], [mu + 26, y0 + 1.6]); S.person([mu + 30, y1 - 1.5], [mu - 12, y1 - 1.5]); }
    for (let i = 0; i < (k === 'shops' ? 7 : k === 'flats' ? 4 : 2); i++) { const u = r.in(u0 + 6, u1 - 6), v = r() < 0.5 ? y0 + 1.9 : y1 - 1.9, q = r() * TAU; S.person([u, v, q]); if (r() < 0.6) S.person([u + Math.cos(q) * 0.95, v + Math.sin(q) * 0.95, q + Math.PI]); }
    if (k === 'shops' || k === 'flats') { for (const u of [mu - 30, mu + 6, mu + 34]) { S.prop('bench', u, v0 + 1.0, Math.PI); S.prop('bin', u + 1.7, v0 + 0.9); } for (let i = 0; i < 4; i++) S.prop('moto', u1 - 13.9 + i * 1.1, v0 + 1.3, Math.PI / 2 + 0.2); }
    if (k === 'park') { const c = mu + Math.sign(mu) * 4; for (let i = 0; i < 10; i++) { const q = (i / 10) * TAU + 0.2; S.prop('bench', c + Math.cos(q) * 39.4, mv + Math.sin(q) * 26.6, q + Math.PI / 2 + Math.PI); if (i % 2) S.prop('lamp', c + Math.cos(q + 0.16) * 44.2, mv + Math.sin(q + 0.16) * 31, q + Math.PI); } S.person(...Array.from({ length: 25 }, (_, i) => [c + Math.cos((i / 24) * TAU) * 42, mv + Math.sin((i / 24) * TAU) * 29])); S.person(...Array.from({ length: 25 }, (_, i) => [c + Math.cos((i / 24) * -TAU + 2) * 42.8, mv + Math.sin((i / 24) * -TAU + 2) * 29.7])); for (let i = 0; i < 6; i++) { const q = r() * TAU; S.person([c + Math.cos(q) * 9.1, mv + Math.sin(q) * 9.1, q + Math.PI * (i % 2)]); } for (let i = 0; i < 26; i++) { const q = (i / 26) * TAU; if (Math.min(...[0, 1, 2, 3, 4].map((z) => Math.abs(q - (z * Math.PI) / 2))) > 0.25) S.prop('bush', c + Math.cos(q) * 11.4, mv + Math.sin(q) * 11.4, q, 0.8); } if (mu < 0) { S.stand(c, mv); S.round(0, 0, 7.5, 7.5, -0.5, 0.5, '#dcd3c0', { n: 36, foot: false }); S.round(0, 0, 7.5, 6.9, 0.5, 0.5, '#efe8d8', { n: 36, foot: false }); S.round(0, 0, 6.9, 6.9, 0.1, 0.5, '#b9ae98', { n: 36, foot: false }); S.round(0, 0, 0.01, 6.9, 0.36, 0.36, '#4d93a3', { n: 36, mat: 'water', foot: false, dark: 1 }); S.round(0, 0, 0.7, 0.4, 0, 1.5, '#dcd3c0', { n: 14, foot: false }); S.round(0, 0, 0.3, 1.5, 1.5, 1.75, '#efe8d8', { n: 18, lid: '#4d93a3', lidMat: 'water', foot: false }); S.block(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU) * 7.5, Math.sin((i / 12) * TAU) * 7.5]), 0, 2); } }
    if (k === 'market') { S.stand(mu, v0 + 3); S.sign('Mache', -9, 0, 9, 0, 4.2, 6.0, { bg: '#c8102e' }); for (const x of [-9, 9]) S.box(x - 0.2, -0.2, x + 0.2, 0.2, -1, 6.1, '#e9e2d2', N8); S.sign('Mache', 9, 0.02, -9, 0.02, 4.2, 6.0, { bg: '#c8102e' }); for (let i = 0; i < 46; i++) { const u = mu - 32 + r.pick([0, 1, 2]) * 32 + r.pick([-3.6, 3.6, -9.6, 9.6]), v = mv + 4 + r.in(-22, 22); S.person([u, v, r() * TAU]); } for (let i = 0; i < 6; i++) S.person([mu - 16 + (i % 2) * 32 + r.in(-2, 2), mv - 26], [mu - 16 + (i % 2) * 32 + r.in(-2, 2), mv + 32]); for (let i = 0; i < 3; i++) S.prop('taptap', u0 + 20 + i * 8, v0 - 3.4, i % 2 ? 0 : Math.PI); }
    if (k === 'school') { S.stand(mu, v1 - 12, Math.PI, 20); S.sign('Lekòl', -7, -6.1, 7, -6.1, 7.6, 9.0, { bg: '#f6f1e4', ink: '#a3202c' }); for (let x = -32; x <= 32; x += 8) door(S, x, -6, '#2f5d6b', { z: 0.5 }); for (let i = 0; i < 16; i++) { const u = r.in(u0 + 32, u1 - 12), v = r.in(v0 + 12, v1 - 30); S.person([u, v], [u + r.in(-14, 14), v + r.in(-10, 10)]); } for (let i = 0; i < 14; i++) S.person([r.in(u0 + 26, u1 - 6), v1 - 21 + r.in(-1, 1), r() * TAU]); }
  }
  // The station square: the entrance, tap-taps, people coming and going.
  S.stand(0, -278, Math.PI, 18); S.sign('Estasyon', -8, -10.15, 8, -10.15, 5.2, 6.7, { bg: '#c8102e' }); for (const x of [-20, -10, 0, 10, 20]) S.box(x - 0.25, -9.9, x + 0.25, -9.4, -1, 7, '#f7f3e9', N8);  for (const x of [-20, -10, 0, 10, 20]) door(S, x, -8, '#33505c', { w: 2.2, h: 2.7, z: 0.4, step: 0 }); stairs(S, -25.5, 25.5, -8, 0.4, 0.9, 30);
  S.stand(0, -278, 0, 18); S.sign('Estasyon', -8, -10.15, 8, -10.15, 5.2, 6.7, { bg: '#c8102e' }); stairs(S, -25.5, 25.5, -8, 0.4, 0.9, 30); for (const x of [-20, -10, 0, 10, 20]) door(S, x, -8, '#33505c', { w: 2.2, h: 2.7, z: 0.4, step: 0 });
  for (const [u, a] of [[-34, 0], [-27, 0], [24, 0], [31, 0], [38, 0]]) S.prop('taptap', u, -243.6, a);
  for (const u of [-42, -30, -18, 18, 30, 42]) { S.prop('bench', u, -231, 0); S.prop('planter', u + 3.2, -231); S.prop('lamp', u - 3, -230, Math.PI / 2); S.prop('lamp', u - 3, -258, Math.PI / 2); }
  for (const u of [-14, 14]) for (const v of [-232, -228]) S.prop('planter', u, v); for (let u = -10; u <= 10; u += 2) S.prop('bollard', u, -253.4);
  for (let i = 0; i < 16; i++) { const u = r.in(-46, 46) * 0.7; S.person([u, r.in(-257, -255)], [u * 0.25 + r.in(-6, 6), r.in(-240, -234)]); } for (let i = 0; i < 18; i++) S.person([r.in(-50, 50), r.in(-264, -224), r() * TAU]);
  for (let v = -196; v < 246; v += 24) if (v < -30 || v > 72) { S.person([-12.6, v], [-12.6, v + 40]); S.person([12.4, v + 30], [12.4, v - 14]); }
}

// ---------------------------------------------------------------------------
// The station house of the map's stations: the new town's (red roof, clock tower) with a small paved square, in a light
// version. u = along the railway, v = to the platform's side of it; the house stands at (u0, 21) on a terrace level with the track.
// ---------------------------------------------------------------------------
async function stationHouse({ brg, side, u0, id, bare = false }, ctx, K) { // bare: without the palms
  const S = new Place(ctx, K, brg), r = (S.r = dice(77)), n = side; // n: 1 = the square lies to the left of the line, -1 = to the right
  const c = u0, box = (a, b, z, w) => [c + a, Math.min(b * n, w * n), c + z, Math.max(b * n, w * n)];
  S.stand(c, 21 * n, n > 0 ? Math.PI : 0, 0); // its front (-y) looks at the square
  S.plinth(-24, -9.5, 24, 13, 0.4, '#d8c7a6'); S.box(-20, -7, 20, 7, 0.4, 7, '#f7f3e9', { side: 'shops', floor: 6.6, bay: 5, top: null });
  S.hip(-22, -9, 22, 9, 7, 3.6, '#c8102e', 1.2); S.box(-3.4, -3.4, 3.4, 3.4, 7, 15.5, '#f7f3e9', { top: null }); S.round(0, 0, 5.2, 0.2, 15.5, 19, '#c8102e', { n: 4, mat: 'ribs', dark: 1 });
  for (const k of [-1, 1]) { // a clock on the front and one over the platform
    const y = (a) => k * a;
    S.box(-1.3, Math.min(y(3.4), y(3.5)), 1.3, Math.max(y(3.4), y(3.5)), 11.4, 14, '#fbfaf5', { foot: false }); S.box(-0.08, Math.min(y(3.5), y(3.56)), 0.08, Math.max(y(3.5), y(3.56)), 12.6, 13.8, '#222', { foot: false }); S.box(-0.08, Math.min(y(3.5), y(3.56)), 0.9, Math.max(y(3.5), y(3.56)), 12.6, 12.76, '#222', { foot: false });
  }
  for (const [a, b] of [[-3.45, 0], [3.45, 0]]) S.box(a - 0.05, -1.3, a + 0.05, 1.3, 11.4, 14, '#fbfaf5', { foot: false });
  for (const u of [-22, -11, 11, 22]) { S.prop('lamp', c + u, 34 * n, (n * Math.PI) / 2); S.prop('planter', c + u, 38 * n); }
  for (const u of [-16.5, 16.5]) S.prop('bench', c + u, 38 * n, n > 0 ? 0 : Math.PI);
  for (const [u, a] of [[-24, 0], [-17, 0], [19, 0]]) S.prop('taptap', c + u, 47.5 * n, a);
  S.car(c + 9, 47.5 * n, 0, '#2c7fd6'); S.car(c + 27, 47.5 * n, 0, '#e8e6e0');
  if (!bare) for (const [u, v, k] of [[-30, 33, 1], [30, 33, 1.1], [-30, 43, 0.9], [30, 43, 1], [-28, 13, 0.95], [28, 13, 1.05]]) S.palms.push([c + u, v * n, k]);
  for (let i = 0; i < 5; i++) { const u = r.in(-18, 18); S.person([c + u, 34 * n], [c + u * 0.4, 44 * n]); }
  for (let i = 0; i < 6; i++) S.person([c + r.in(-22, 22), r.in(33, 43) * n, r() * TAU]);
  await S.paint(`m3d-rail-square${id}`, box(-37, 4, 37, 58), 6, 3, (g) => {
    R(g, '#d8c7a6', ...box(-33, 8, 33, 54)); g.strokeStyle = 'rgba(160,120,80,0.35)'; g.lineWidth = 0.35;
    for (let i = -33; i <= 33; i += 6) { g.beginPath(); g.moveTo(c + i, 8 * n); g.lineTo(c + i, 54 * n); g.stroke(); }
    for (let i = 8; i <= 54; i += 6) { g.beginPath(); g.moveTo(c - 33, i * n); g.lineTo(c + 33, i * n); g.stroke(); }
    R(g, '#4b4e52', ...box(-37, 45, 37, 54)); dash(g, c - 37, 49.6 * n, c + 37, 49.6 * n, 0.2);
  });
  return S.finish({});
}
// ---------------------------------------------------------------------------
// Farm hub. u = away from the railway, v = along it.
// ---------------------------------------------------------------------------
// What only a visitor on foot sees at the farm: people at work, rows of maize and plantain, lamps, benches.
function farmClose(S) {
  const r = S.r2 = dice(91);
  for (const [c, ...p] of [['#3f7a5c', [-28, -20], [-28, 80]], ['#e8b83a', [-12, 84], [-12, -20]], ['#3f7a5c', [-34, 0], [-14, 4], [-20, 40]], ['#ffffff', [58, -62], [90, -62]], ['#e8b83a', [126, -80], [128, 130]], [null, [128, 120], [126.5, -70]], [null, [20, -78], [56, -62]], ['#3f7a5c', [38, 22], [108, 22]]]) c ? S.staff(c, ...p) : S.person(...p);
  if (!S.walk) return;
  for (const [u, v, a, c] of [[-36, -8, 0.6, '#e8b83a'], [-35, -6.6, -1.8, '#3f7a5c'], [-20, 96, 1.6, '#3f7a5c'], [74, -63.4, 1.4], [75.2, -62.9, 3.4], [50, 23, 1.6, '#ffffff'], [131, 10, 0, '#3f7a5c'], [131, 82, 0.2]]) c ? S.staff(c, [u, v, a]) : S.person([u, v, a]);
  for (const v of [-60, -36, -12, 12, 36, 60, 84]) S.prop('lamp', -6.6, v, Math.PI); for (const u of [30, 50.4, 91.6, 108]) S.prop('lamp', u, -74.8, -Math.PI / 2);
  for (const u of [59, 64, 78]) { S.prop('bench', u, -61.4, 0); S.prop('planter', u + 3.4, -61.2, 0); } for (let i = 0; i < 6; i++) S.prop('moto', 94 + i * 1.1, -70, 1.4); S.prop('taptap', 24, -72.8, 0);
  for (let i = 0; i < 6; i++) S.prop('bush', 44 + i * 12, 25.6, i, 0.8);
  for (let u = 133; u < 158; u += 1.9) for (let v = -11; v < 60; v += 1.15) S.prop('corn', u, v, 0.1 * r(), r.in(0.8, 1.05));
  for (let u = 134; u < 162; u += 3.2) for (let v = 70; v < 139; v += 3.4) S.prop('banana', u + r.in(-0.4, 0.4), v, r() * TAU, r.in(0.85, 1.25));
}
async function farm({ brg }, ctx, K) {
  const S = new Place(ctx, K, brg), r = (S.r = dice(77));
  const hall = (x, y, w, d, h, rise, wall, roof, docks) => {
    S.stand(x, y, 0, Math.min(w, d) / 2); S.plinth(-w / 2, -d / 2, w / 2, d / 2, 1.1);
    S.box(-w / 2, -d / 2, w / 2, d / 2, 1.1, h, wall, { side: 'ribs', bay: 2.4, tiles: 1, floor: h, top: null });
    S.gable(-w / 2, -d / 2, w / 2, d / 2, h, rise, roof, { along: d > w ? 'y' : 'x', over: 0.8, wall });
    for (const s of docks) for (let q = -d / 2 + 6; q < d / 2 - 3; q += 7.5) { const X = (s * w) / 2; S.box(Math.min(X, X + s * 0.15), q - 1.7, Math.max(X, X + s * 0.15), q + 1.7, 1.1, 4.8, '#e9ecec', { foot: false }); S.box(Math.min(X, X + s * 3), q - 2.6, Math.max(X, X + s * 3), q + 2.6, 5.2, 5.4, '#c8102e', { foot: false }); }
  };
  hall(-62, 30, 34, 104, 9, 4.2, '#f3f1ea', '#3f7a5c', [-1, 1]); // packing hall
  hall(-4, 62, 30, 52, 10.5, 1.6, '#ffffff', '#dfe5e7', [-1]); // cold store
  for (let i = 0; i < 3; i++) S.box(6, -18 + i * 14, 11, -10 + i * 14, 11, 12.8, '#c4cacd', { foot: false });
  // Panels on the sunny side of the packing hall's roof.
  S.stand(-62, 30, 0, 17); for (let y = -48; y < 46; y += 8) for (const s of [1]) { const a = 2.2, b = 15.2, z = (x) => 9 + 4.2 * (1 - x / 17) + 0.18; S.quad('panel', [[s * b, y, z(b)], [s * b, y + 7, z(b)], [s * a, y + 7, z(a)], [s * a, y, z(a)]], '#ffffff', [[0, 0], [2, 0], [2, 7], [0, 7]]); }
  // Silos, with a lift tower and a walkway over them.
  for (let i = 0; i < 4; i++) { S.stand(-20 + i * 15, 112, 0, 7); S.round(0, 0, 6.6, 6.6, -4, 15, '#dfe3e4', { mat: 'ribs', turns: 30, dark: 0.85 }); S.round(0, 0, 6.9, 0.9, 15, 19.2, '#c9d0d3', { mat: 'ribs', turns: 24, dark: 1 }); S.round(0, 0, 0.9, 0.9, 19.2, 20.2, '#8d979c', { n: 10, lid: '#8d979c', foot: false }); }
  S.stand(-32, 112); S.box(-1.6, -1.6, 1.6, 1.6, -3, 26, '#a9b1b5', { side: 'ribs', bay: 1.2, tiles: 1, floor: 26 }); S.box(1.6, -0.7, 58, 0.7, 20.6, 21.6, '#a9b1b5', { side: 'ribs', bay: 1.2, tiles: 1 }); S.pipe([1.6, 0, 25], [12, 0, 20.8], 0.35, '#8d979c');
  // Offices and training rooms, front to the yard.
  S.seat(72, -52, 0, 16.2, 5.5); flats(S, 32.4, 11, 2, '#f1c79b', r, false);
  // Greenhouses.
  for (let i = 0; i < 6; i++) { greenhouse(S, 44 + i * 12, 62); }
  // Water tower.
  S.stand(104, 8, 0, 3); for (const [x, y] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) S.pipe([x, y, -2], [x * 0.7, y * 0.7, 13], 0.22, '#7c878d', 6); S.round(0, 0, 4.4, 4.4, 13, 18, '#f1efe9', { lid: null }); S.round(0, 0, 4.7, 0.2, 18, 20.4, '#3f7a5c', { mat: 'ribs', dark: 1 });
  // Trucks at the docks and in the yard, cars by the office.
  for (const [u, v, a, c] of [[-33, 10.5, Math.PI, '#2f5d8a'], [-33, 25.5, Math.PI, '#c8102e'], [-33, 48, Math.PI, '#3f7a5c'], [-31, 70.5, 0, '#e3b23c'], [-28, -40, Math.PI / 2, '#2f5d8a'], [-22, -40, Math.PI / 2, '#a3202c'], [-16, -40, Math.PI / 2, '#f4f2ec']]) { if (Math.abs(Math.sin(a)) < 0.5 && a === 0) continue; S.stand(u, v, a === Math.PI ? 0 : a); truckBody(S, c); }
  for (let i = 0; i < 9; i++) if (i !== 4) S.car(60 + i * 3, -70, Math.PI / 2, r.pick(CARS));
  // Crates and pallets.
  for (let i = 0; i < 26; i++) { S.stand(r.in(-38, -30), r.in(-22, 2), r() * 0.2); S.box(-0.7, -0.6, 0.7, 0.6, 0, r.in(0.8, 2), r.pick(['#b98b52', '#c79b61', '#3f7a5c', '#d9772b'])); }
  for (let v = -88; v <= 128; v += 9) S.tree(124 + r.in(-2, 2), v, r.in(0.9, 1.4)); for (let u = -40; u <= 118; u += 9) { S.tree(u, 136 + r.in(-2, 2), r.in(0.9, 1.4)); if (Math.abs(u - 12) > 9) S.tree(u, -90 + r.in(-1, 1), r.in(0.8, 1.2)); }
  for (const [u, v] of [[52, -38], [60, -36], [92, -40], [98, -60], [100, -74], [48, -66]]) S.palms.push([u, v, r.in(0.8, 1.1)]);
  const crops = [[132, -92, 230, -20, 0], [132, -12, 230, 60, 1], [132, 68, 230, 140, 2], [-84, 146, 20, 236, 1], [28, 146, 122, 236, 0], [132, 148, 230, 236, 3]];
  // Fruit trees in one field.
  for (let u = 138; u < 228; u += 9) for (let v = -86; v < -22; v += 9) S.tree(u, v, 0.55);
  farmClose(S);
  S.start = [-12, -60, 1.75]; S.edge = [-83, -105, 245, 245]; S.wild = '#4c5a2e';
  const painted = S.paint('m3d-farm-ground', [-106, -110, 250, 250], 3, 9, (g) => {
    lawn(g, r, -106, -110, 128, 142, '#485a2c');
    R(g, '#8b8574', -86, -40, -80, 100); R(g, '#c7bfae', -82, -26, 20, 124); speckle(g, r, -82, -26, 20, 124, 900, ['#a79d88', '#ddd5c3', '#8f8672'], 2.4); // yard
    R(g, '#5a5c5f', -44, -84, -8, 96); R(g, '#5a5c5f', -44, -84, 112, -76); R(g, '#5a5c5f', 6, -110, 18, -76); R(g, '#5a5c5f', 52, -76, 90, -64); dash(g, -26, -72, -26, 92, 0.22); dash(g, 12, -110, 12, -84, 0.22); dash(g, -40, -80, 110, -80, 0.22);
    for (let i = 0; i < 10; i++) dash(g, 58.5 + i * 3, -75.5, 58.5 + i * 3, -65, 0.15, 0); for (let i = 0; i < 4; i++) dash(g, -31 + i * 6, -50, -31 + i * 6, -30, 0.18, 0);
    for (let i = 0; i < 6; i++) R(g, '#b7ab8c', 38.4 + i * 12, 27, 49.6 + i * 12, 97);
    for (const [u0, v0, u1, v1, k] of crops) {
      const [soil, a, b] = [['#77603f', '#5f8a3a', '#7ba648'], ['#6d5638', '#7fa24a', '#98b45c'], ['#7a5f42', '#46743a', '#5c8c43'], ['#856a48', '#b7b35a', '#cbc46c']][k];
      R(g, soil, u0, v0, u1, v1); speckle(g, r, u0, v0, u1, v1, 500, ['#574229', '#9a8059'], 2);
      for (let v = v0 + 1; v < v1; v += 1.9) { dash(g, u0 + 1, v, u1 - 1, v, 1.05, 0.9 + r() * 0.5, 0.35, r() < 0.5 ? a : b); }
    }
  });
  const road = S.route([[12, -300], [12, -80], [-26, -80], [-26, 86], [-22, 86], [-22, -80], [12, -80], [12, -300]]), truck = mover(S, (s) => truckBody(s, '#c8102e'), [15, 4.4]);
  await painted;
  return S.finish({ t0: 33, move(t) { const [u, v, a] = road(S.walk ? 5 : clamp((t * 6) % 900, 5, 800)); truck(u, v, S.ground(u, v) + 0.1, a); } });
}

// ---------------------------------------------------------------------------
// Wastewater treatment plant
// ---------------------------------------------------------------------------
async function water({ brg }, ctx, K) {
  const S = new Place(ctx, K, brg), r = (S.r = dice(5)), CON = '#d5d1c6';
  const low = S.walk ? 1.65 : 0, LONG = [27, 22], TANKS = [[30, 42, 18], [35, -19.6, 13.4], [76, 42, 18]], TANK = (q) => [q, q, true]; // on foot the tanks stand lower in the ground, so you can look into them
  S.dz = -low; S.stand(-42, 30, 0, 14, LONG); basin(S, -27, -22, 27, 22, 2.4, '#7a6d4c', 4);
  const foam = []; for (let i = 0; i < 260; i++) foam.push([-42 + r.in(-25.5, 25.5), 30 + r.in(-20.5, 20.5), r() * 6]);
  const arms = [];
  TANKS.forEach(([u, v, q], i) => {
    S.stand(u, v, 0, q * 0.67, TANK(q));
    S.round(0, 0, q, q, -4, 2.2, CON, { n: 48 }); S.round(0, 0, q - 0.5, q - 0.5, 1, 2.2, '#aaa69a', { n: 48, foot: false });
    for (const [a, b, h] of [[q - 0.5, q, 2.2], [q - 2.4, q - 2, 1.9]]) for (let k = 0; k < 48; k++) { const t = (k / 48) * TAU, s = ((k + 1) / 48) * TAU, p = (w, z) => [Math.cos(w) * z, Math.sin(w) * z, h]; S.quad('plain', [p(t, a), p(t, b), p(s, b), p(s, a)], '#e6e2d8'); }
    S.round(0, 0, 0.01, q - 0.5, 1.45, 1.5, ['#4f7d78', '#5b8a80', '#3f7f88'][i], { n: 48, mat: 'water', foot: false, dark: 1 }); S.round(0, 0, 2.4, 2.4, 1, 2.9, CON, { n: 18, lid: '#e6e2d8', foot: false });
    arms.push([u, v, mover(S, (s) => { s.box(0, -0.8, q - 0.2, 0.8, 2.75, 2.95, '#9aa3a8', { foot: false }); for (const k of [-0.78, 0.78]) { s.box(0, k - 0.03, q - 0.2, k + 0.03, 3.9, 3.97, '#e3b23c', { foot: false }); for (let x = 1; x < q; x += 2.4) s.box(x - 0.03, k - 0.03, x + 0.03, k + 0.03, 2.95, 3.9, '#e3b23c', { foot: false }); } s.box(q - 1.6, -1, q, 1, 2.2, 3.4, '#3e6f8f', { foot: false }); s.box(-0.7, -0.7, 0.7, 0.7, 2.9, 4.3, '#3e6f8f', { foot: false }); }), i * 1.9, q]);
  });
  S.dz = 0;
  // Two digesters with gas domes, a gas ball, the filter hall and the control building.
  for (const v of [-32, -58]) { S.stand(-58, v, 0, 8); S.round(0, 0, 9.5, 9.5, -4, 11, '#e9e4d6', { n: 36 }); S.round(0, 0, 9.9, 9.9, 10.4, 11.2, '#3f7a5c', { n: 36, foot: false }); S.dome(0, 0, 9.5, 11.2, 4.6, '#f4f2ec', 36); S.box(9.4, -0.8, 11.4, 0.8, -2, 12, '#a9b1b5', { side: 'ribs', bay: 1, tiles: 1, floor: 14 }); }
  S.stand(-86, -46, 0, 6); S.round(0, 0, 7, 7, -3, 0.6, CON, { n: 30, lid: '#c4bfb2' }); S.dome(0, 0, 6.6, 0.6, 7.2, '#ffffff', 30);
  for (const [a, b] of [[[4.4, 2, 0], [4.4, 2, 6]], [[4.4, 2, 6], [19.6, 9.6, 6]]]) S.pipe(a, b, 0.4, '#3f7a5c'); S.stand(-58, -45, 0, 8); S.pipe([0, -4.2, 6], [0, 4.2, 6], 0.4, '#3f7a5c'); S.stand(-42, -38, 0, 8); S.pipe([-7.4, 3, 5.4], [7.2, 1, 5.4], 0.4, '#3f7a5c');
  S.stand(-14, -44, 0, 11); S.plinth(-21, -11, 21, 11); S.box(-21, -11, 21, 11, 0.5, 7, '#f3f1ea', { side: 'ribs', bay: 2.4, tiles: 1, floor: 7, top: null }); S.gable(-21, -11, 21, 11, 7, 2.8, '#5f7f86', { over: 0.8, wall: '#f3f1ea' }); S.solar(-19, -22.6, 19, -13.5, 0.6);
  S.seat(-86, 22, Math.PI / 2, 12.6, 5.5); flats(S, 25.2, 11, 2, '#a6cfc3', r, false);
  // Drying beds under a clear roof.
  for (let i = 0; i < 3; i++) { S.stand(14.8 + i * 13.6, -50, 0, 6); for (let y = -13; y <= 13; y += 6.5) for (const x of [-5.6, 5.6]) S.box(x - 0.12, y - 0.12, x + 0.12, y + 0.12, -2, 3.4, '#d9dee0', { foot: false, top: null }); S.gable(-6, -14, 6, 14, 3.4, 1.8, '#dbe9e8', { along: 'y', over: 0.5, wall: '#dbe9e8' }); }
  for (const [u, v, a, c] of [[-99, -0.8, 0, '#3f7a5c'], [-30, 3.8, Math.PI, '#f4f2ec']]) { S.stand(u, v, a); truckBody(S, c); }
  for (let i = 0; i < 5; i++) S.car(-99.5, 14 + i * 3.4, 0, r.pick(CARS));
  for (let u = -106; u <= 106; u += 8) { S.tree(u, 74 + r.in(-1.5, 1.5), r.in(0.9, 1.35)); S.tree(u, -80 + r.in(-1.5, 1.5), r.in(0.9, 1.35)); } for (let v = -72; v < 74; v += 8) if (Math.abs(v - 2) > 7) S.tree(-109 + r.in(-1, 1), v, r.in(0.9, 1.3));
  for (const [u, v] of [[-86, 42], [-95, 42], [-86, 52]]) S.palms.push([u, v, 0.9]);
  for (let i = 0; i < 26; i++) { const u = r.in(60, 98), v = r.in(-66, -14), k = r.in(0.6, 1.2); S.tree(u, v, k); } for (const [u, v, k] of [[9, -12, 1.1], [3, -20, 0.9], [-8, -14, 1.2], [-24, -18, 0.9], [12, 24, 0.9]]) S.tree(u, v, k); for (let v = -70; v < 74; v += 9) if (Math.abs(v - 1) > 7) S.tree(101, v, r.in(0.6, 0.9));
  for (const [c, ...p] of [['#e8b83a', [-66, 6.9], [94, 6.9]], ['#3f7a5c', [57.2, 60], [57.2, -66]], ['#3f7a5c', [-14.2, 56], [-14.2, 9], [8, 9]], ['#ffffff', [-94, 36], [-94, 12.4]]]) S.staff(c, ...p);
  if (S.walk) {
    for (const [u, v, a, c] of [[9.4, 30, 0.1, '#ffffff'], [9.2, 31.4, -0.2, '#e8b83a'], [-46, -26, 2, '#3f7a5c'], [100, -40, 0.1], [100, -38.6, -0.1], [142, -30, 0], [-94.4, 24, 1.2]]) c ? S.staff(c, [u, v, a]) : S.person([u, v, a]);
    for (const u of [-96, -82, -48, -24, 0, 24, 46, 68, 90]) S.prop('lamp', u, -3.7, Math.PI / 2); for (const v of [16, 28]) S.prop('bench', -92.4, v, Math.PI / 2); for (const v of [-52, -20, 12]) S.prop('bench', 101.5, v, Math.PI / 2); for (let v = 12; v < 34; v += 4) S.prop('bush', -92.6, v + 1.5, v, 0.8); for (let i = 0; i < 4; i++) S.prop('moto', -96 + i * 1.1, 10.2, 1.4);
    // Railings round the tanks.
    for (const [u, v, R] of TANKS) { S.stand(u, v, 0, R * 0.67, TANK(R)); for (let i = 0; i < 40; i++) { const q = (k, h) => [Math.cos((k / 40) * TAU) * (R - 0.2), Math.sin((k / 40) * TAU) * (R - 0.2), h]; S.pipe(q(i, 0.5), q(i, 1.9), 0.035, '#e3b23c', 5); S.pipe(q(i, 1.9), q(i + 1, 1.9), 0.035, '#e3b23c', 5); S.pipe(q(i, 1.4), q(i + 1, 1.4), 0.025, '#e3b23c', 4); } }
    // Reeds, standing.
    const w = (S.r2 = dice(17)); for (let i = 0; i < 3; i++) { const y = -74 + i * 34; S.stand(121, y + 15, 0, 4); for (let k = 0; k < 1500; k++) { const x = w.in(-15, 15), z = w.in(-13, 13), h = w.in(0.9, 2.1), a = w() * TAU, c = Math.cos(a) * 0.05, e = Math.sin(a) * 0.05, l = w.in(-0.3, 0.3); S.quad('plain', [[x - c, z - e, -0.6], [x + c, z + e, -0.6], [x + l + c * 0.2, z + e * 0.2, h], [x + l - c * 0.2, z - e * 0.2, h]], w.pick(['#6d9447', '#55773a', '#8aa858', '#54803c']), null, [0.6, 0.6, 1.1, 1.1]); } S.block([[-15, -13], [15, -13], [15, 13], [-15, 13]], 0, 2); }
    S.solid.push(Array.from({ length: 18 }, (_, i) => [156 + Math.cos((i / 18) * TAU) * 14.5, -8 + Math.sin((i / 18) * TAU) * 58.5]));
  }
  S.start = [-82, 1.5, 0.05]; S.edge = [-111, -85, 171, 85]; S.wild = '#4a5a2e';
  const painted = S.paint('m3d-water-ground', [-116, -90, 176, 90], 4, 6, (g) => {
    lawn(g, r, -116, -90, 176, 90, '#465a2b');
    const P = (x0, y0, x1, y1) => R(g, '#6a6c6e', x0, y0, x1, y1);
    P(-116, -3, 100, 6); P(-77, -75, -70, 68); P(50, -75, 56, 68); P(-77, 62, 100, 68); P(-77, -75, 56, -69); P(-104, 5, -95, 34); R(g, '#b9b3a5', -94.8, 8, -91.5, 34); R(g, '#b9b3a5', -80.6, 9, -76.8, 35); R(g, '#b9b3a5', -69.5, 5.8, 50, 8); dash(g, -114, 1.5, 98, 1.5, 0.2);
    R(g, '#b9b3a5', -44, -34, 14, -26);
    // Reed beds that polish the water, and the pond it leaves by.
    for (let i = 0; i < 3; i++) { const y = -74 + i * 34; R(g, '#8c8468', 104, y, 138, y + 30); R(g, '#466b3c', 105.5, y + 1.5, 136.5, y + 28.5); for (let k = 0; k < 900; k++) { g.fillStyle = r.pick(['#6d9447', '#38592f', '#8aa858', '#54803c']); g.fillRect(r.in(106, 136), r.in(y + 2, y + 28), 0.35, 0.9); } }
    g.fillStyle = '#8c8468'; g.beginPath(); g.ellipse(156, -8, 16, 60, 0, 0, TAU); g.fill(); g.fillStyle = '#2f6f78'; g.beginPath(); g.ellipse(156, -8, 14.2, 58, 0, 0, TAU); g.fill(); for (let i = 0; i < 70; i++) { const a = r() * TAU, k = r.in(0.93, 1.06); g.fillStyle = r.pick(['#6d9447', '#38592f', '#8aa858']); g.beginPath(); g.ellipse(156 + Math.cos(a) * 14.6 * k, -8 + Math.sin(a) * 58.5 * k, r.in(0.5, 1.6), r.in(0.5, 1.6), 0, 0, TAU); g.fill(); }
    dash(g, 138, 45, 146, 30, 1.2, 0, 0, '#3f7f88');
  });
  // Air bubbling up in the long basin: small pale rings that come and go.
  const dot = new THREE.CircleGeometry(0.75, 10).rotateX(-Math.PI / 2), im = new THREE.InstancedMesh(dot, new THREE.MeshBasicMaterial({ color: 0xd8ceb0, transparent: true, opacity: 0.5, depthWrite: false }), foam.length); im.frustumCulled = false; S.root.add(im);
  const X = new THREE.Matrix4();
  await painted;
  return S.finish({ move(t) {
    for (const [u, v, go, a, q] of arms) go(u, v, S.base(u, v, q * 0.67, TANK(q)) - low, a + t * 0.09);
    const h = S.base(-42, 30, 14, LONG) + 1.76 - low;
    foam.forEach(([u, v, o], i) => { const k = Math.sin(t * 1.6 + o); X.makeScale(k, 1, k).setPosition(u, h, -v); im.setMatrixAt(i, X); }); im.instanceMatrix.needsUpdate = true;
  } });
}

// ---------------------------------------------------------------------------
// Hydropower dam. u = along the wall, v = upstream; heights from the river bed at the wall.
// ---------------------------------------------------------------------------
async function dam({ brg }, ctx, K) {
  const S = new Place(ctx, K, brg), r = (S.r = dice(9)), C = '#cfcabd', CREST = 34, LEVEL = 31.4, SP = [-37, -1], face = (h) => 7 - (CREST - h) * 0.74; // downstream face
  // The works are fitted to the real ground, so they need its heights now: nothing may stand lower than the hillside beside it.
  await ctx.heights?.(700);
  const raw = (u, v) => ctx.height?.(S.en(u, v)) ?? 0, zero = raw(0, 0), nat = (u, v) => raw(u, v) - zero;
  S.stand(0, 0);
  // The wall in 12 m blocks with fine joints. It runs into both slopes; the ground hides what is inside them.
  for (let u = -103; u < 68; u += 12) {
    const a = u, b = Math.min(u + 12, 69); if (a >= SP[0] && b <= SP[1] + 0.1) continue;
    const parts = [[a, Math.min(b, SP[0])], [Math.max(a, SP[1]), b]].filter(([x, y]) => (y <= SP[0] || x >= SP[1]) && y > x);
    for (const [x, y] of parts) {
      const t = r.in(0.95, 1.04), sh = [t * 0.86, t * 0.86, t, t];
      for (let k = 0; k < 4; k++) { const h0 = -26 + k * 15, h1 = h0 + 14.88; S.quad('plain', [[x + 0.08, face(h0), h0], [y - 0.08, face(h0), h0], [y - 0.08, face(h1), h1], [x + 0.08, face(h1), h1]], C, null, sh.map((q) => q * (0.97 + 0.03 * k))); S.quad('plain', [[x, face(h1), h1], [y, face(h1), h1], [y, face(h1 + 0.12), h1 + 0.12], [x, face(h1 + 0.12), h1 + 0.12]], '#99948a'); }
      S.quad('plain', [[y, 14, -20], [x, 14, -20], [x, 14, CREST], [y, 14, CREST]], '#bdb8ab');
      S.quad('plain', [[y - 0.08, face(-26), -26], [y + 0.08, face(-26), -26], [y + 0.08, face(CREST), CREST], [y - 0.08, face(CREST), CREST]], '#8f8a80');
    }
  }
  // Where the wall meets the hillside: a stepped concrete foot, so the ground ends against it cleanly.
  for (let u = -102; u < 67; u += 2.4) {
    if (u + 2.4 > SP[0] - 1 && u < SP[1] + 1) continue;
    let h = -26; while (h < CREST - 1 && Math.max(nat(u, face(h) - 2), nat(u + 2.4, face(h) - 2)) > h) h += 0.3; if (h >= CREST - 2) continue;
    S.box(u, face(h) - 1.3, u + 2.4, face(h) + 1.5, h - 7, h + 0.8, '#c6c1b4', { top: '#d8d3c6', foot: false });
  }
  // Road over the top, with parapets and lamps.
  S.box(-103, 6.4, 69, 14.4, CREST - 0.6, CREST, '#d9d4c7', { top: '#5d5f62', foot: false });
  for (const y of [6.3, 14.2]) S.box(-103, y, 69, y + 0.3, CREST, CREST + 1, '#e6e1d5', { foot: false });
  for (let u = -96; u < 66; u += 18) { S.pipe([u, 14.3, CREST], [u, 14.3, CREST + 6], 0.09, '#6d777d', 5); S.box(u - 0.12, 12.6, u + 0.12, 14.4, CREST + 5.9, CREST + 6.05, '#6d777d', { foot: false }); }
  // Spillway: three gates between piers, water down the face into the basin.
  const BAY = (SP[1] - SP[0]) / 3, B0 = -4.2, side = (x0, x1, y0, y1, h1) => S.box(x0, y0, x1, y1, -27, h1, '#cbc6b9', { top: '#e0dbce', foot: false });
  const chute = Array.from({ length: 11 }, (_, i) => { const h = 27.5 - (i / 10) * 29.5; return [face(h) - 1.2, h]; }); chute.push([-23.4, -3.6], [-26.5, B0]);
  S.quad('plain', [[SP[1], 12, -20], [SP[0], 12, -20], [SP[0], 12, 27.6], [SP[1], 12, 27.6]], '#b5b0a3'); S.quad('water', [[SP[0], face(27.5) - 1.2, 27.5], [SP[1], face(27.5) - 1.2, 27.5], [SP[1], 13, 28], [SP[0], 13, 28]], '#4d8d98');
  for (let i = 1; i < chute.length; i++) { const [y0, h0] = chute[i - 1], [y1, h1] = chute[i]; S.quad('falls', [[SP[0], y1, h1], [SP[1], y1, h1], [SP[1], y0, h0], [SP[0], y0, h0]], '#ffffff', [[0, -i / 7], [4, -i / 7], [4, -(i - 1) / 7], [0, -(i - 1) / 7]]); }
  for (let i = 0; i <= 3; i++) { const u = SP[0] + i * BAY; S.box(u - 1.1, 0, u + 1.1, 16.5, 8, CREST - 0.5, '#dcd7ca', { foot: false }); S.box(u - 1.1, 9, u + 1.1, 12, CREST, CREST + 5.5, '#dcd7ca', { foot: false }); }
  for (let i = 0; i < 3; i++) { const u = SP[0] + 1.1 + i * BAY, w = BAY - 2.2; S.box(u, 11.4, u + w, 12, 28.8, CREST - 0.6, '#3e6f8f', { foot: false }); for (let k = 1; k < 4; k++) S.box(u, 11.1, u + w, 11.4, 28.8 + k * 1.1, 29.05 + k * 1.1, '#2c526b', { foot: false }); }
  S.box(SP[0] - 1.1, 9, SP[1] + 1.1, 12, CREST + 5.5, CREST + 6.3, '#dcd7ca', { foot: false });
  for (const u of [SP[0] - 1.1, SP[1]]) for (let i = 0; i < 6; i++) { const h0 = 26 - i * 5, h1 = h0 - 5; S.quad('plain', [[u, face(h1) - 1, h1 + 3], [u, face(h0) - 1, h0 + 3], [u, face(h0) + 3, h0 - 3], [u, face(h1) + 3, h1 - 3]], '#c4bfb2'); S.quad('plain', [[u + 1.1, face(h1) - 1, h1 + 3], [u, face(h1) - 1, h1 + 3], [u, face(h0) - 1, h0 + 3], [u + 1.1, face(h0) - 1, h0 + 3]], '#e0dbce'); S.quad('plain', [[u + 1.1, face(h1) - 1, h1 + 3], [u + 1.1, face(h0) - 1, h0 + 3], [u + 1.1, face(h0) + 3, h0 - 3], [u + 1.1, face(h1) + 3, h1 - 3]], '#c4bfb2'); }
  // The basin and two broad steps down to the river, between concrete walls that hold the hillsides back.
  const STEPS = [[-20, -48, B0], [-48, -56, -7.4], [-56, -64, -10.6]], END = -14.6;
  STEPS.forEach(([y0, y1, h], i) => {
    const next = STEPS[i + 1]?.[2] ?? END, from = i ? y0 - 1.6 : -26.5;
    S.quad('falls', [[SP[0], y1, h], [SP[1], y1, h], [SP[1], from, h], [SP[0], from, h]], i ? '#dcebea' : '#cfe4e4', [[0, 0], [4, 0], [4, 1.1], [0, 1.1]]);
    S.box(SP[0], y1 - 0.2, SP[1], y1 + 1.2, -27, h - 0.3, '#bdb8ab', { foot: false });
    S.quad('falls', [[SP[0], y1 - 1.6, next], [SP[1], y1 - 1.6, next], [SP[1], y1, h], [SP[0], y1, h]], '#ffffff', [[0, -0.5], [4, -0.5], [4, 0], [0, 0]]);
    for (const u of [SP[0] - 1.1, SP[1]]) side(u, u + 1.1, y1 - (i === 2 ? 3 : 0), y0, h + 3.4);
  });
  for (let i = 0; i < 9; i++) S.box(SP[0] + 1.6 + i * 3.9, -41, SP[0] + 3.4 + i * 3.9, -39, B0 - 1, B0 + 0.9, '#d3cec1', { foot: false }); // blocks that break the water's force
  // The river: level from bank to bank and falling with the valley. It is wider than its bed, so the ground itself draws the shore.
  const river = [], END_V = -248; {
    let c = -14; const bed = []; for (let v = -62; v >= END_V; v -= 4) { let best = 1e9, at = c; for (let u = c - 9; u <= c + 9; u += 1.5) { const h = nat(u, v); if (h < best) best = h, at = u; } c += clamp(at - c, -2, 2); bed.push([c, v, best]); }
    const mean = (i, k, d) => { let t = 0, n = 0; for (let j = Math.max(0, i - d); j <= Math.min(bed.length - 1, i + d); j++) t += bed[j][k], n++; return t / n; };
    let w = -1e9; for (let i = bed.length - 1; i >= 0; i--) { w = Math.max(w + 0.02, mean(i, 2, 1) + 1.9 - 2.6 * clamp((-bed[i][1] - 218) / 28, 0, 1)); river.unshift([mean(i, 0, 5), bed[i][1], w]); } // filled from below, as water does
  }
  { let t = 0; const M2 = 31, drop = river.map(([, , h], i) => clamp((river[Math.max(0, i - 1)][2] - h) / 0.9, 0, 1)), deep = (i) => { let q = 0, n = 0; for (let j = Math.max(1, i - 3); j <= Math.min(drop.length - 1, i + 3); j++) q += drop[j], n++; return 0.7 + 0.3 * (i < 3 ? 1 : q / n); }; // white where it falls, darker where it rests
    river.forEach(([c, v, h], i) => {
    if (!i) return; const [c0, v0, h0] = river[i - 1], t0 = t, steep = clamp((h0 - h) / 0.9, 0, 1); t += 0.12 + 0.3 * steep;
    S.quad('falls', [[c - M2, v, h], [c + M2, v, h], [c0 + M2, v0, h0], [c0 - M2, v0, h0]], '#c6dee0', [[(c - M2) / 12, -t], [(c + M2) / 12, -t], [(c0 + M2) / 12, -t0], [(c0 - M2) / 12, -t0]], [deep(i), deep(i), deep(i - 1), deep(i - 1)]);
  }); }
  const flow = (v) => river[clamp(Math.round((-v - 62) / 4), 0, river.length - 1)];
  // Boulders along both shores and in the rapids.
  const rock = (u, v, z, h = nat(u, v)) => { const a = r() * TAU, n = 7, R = Array.from({ length: n }, () => r.in(0.75, 1.15)), p = (i, q, y) => [u + Math.cos(a + (i / n) * TAU) * z * q * R[i % n], v + Math.sin(a + (i / n) * TAU) * z * q * R[i % n] * 0.8, h + y * z], c = r.pick(['#8b8474', '#9a9282', '#777062', '#a49c8b']); for (let i = 0; i < n; i++) { S.quad('plain', [p(i, 1, -0.8), p(i + 1, 1, -0.8), p(i + 1, 0.92, 0.3), p(i, 0.92, 0.3)], c, null, [0.6, 0.6, 0.9, 0.9]); S.quad('plain', [p(i, 0.92, 0.3), p(i + 1, 0.92, 0.3), p(i + 1, 0.45, 0.72), p(i, 0.45, 0.72)], c, null, [0.95, 0.95, 1.05, 1.05]); S.quad('plain', [p(i, 0.45, 0.72), p(i + 1, 0.45, 0.72), [u, v, h + 0.78 * z]], c); } };
  for (let v = -68; v > -236; v -= 2.6) for (const s of [-1, 1]) { const [c, , w] = flow(v); let d = 2; while (d < 30 && nat(c + s * d, v) < w) d += 0.5; const u = c + s * (d + r.in(-1.2, 1.4)); if (u > 3 && v > -103) continue; rock(u, v + r.in(-1, 1), r.in(0.5, 1.7)); if (r() < 0.22) rock(c + r.in(-0.7, 0.7) * d, v, r.in(0.6, 1.2), w - 0.35); }
  // The lake: a level sheet of water; the valley's own slopes give it its shore.
  S.quad('water', [[-108, 13.9, LEVEL], [64, 13.9, LEVEL], [64, 300, LEVEL], [-108, 300, LEVEL]], '#2f7681');
  // Intake tower in the lake; two pressure pipes down the wall and over the slope, on concrete saddles, to the powerhouse.
  S.box(3, 13, 15, 20, 0, CREST + 5, '#dcd7ca', { foot: false }); S.box(2.4, 12.6, 15.6, 20.4, CREST + 5, CREST + 5.7, '#3f7a5c', { foot: false });
  const FLOOR = -8;
  for (const u of [6, 12]) {
    const line = [[u, face(21) - 2.3, 21]]; for (let h = 20; h > -8; h -= 1) { const v = face(h) - 2.3; if (Math.max(nat(u - 1.5, v - 1), nat(u + 1.5, v - 1)) + 1.7 > h) break; line[1] = [u, v, h]; }
    for (let v = Math.ceil(line[1][1] / 6) * 6 - 6; v > -66; v -= 6) line.push([u, v, Math.max(nat(u - 1.5, v), nat(u + 1.5, v)) + 2]);
    line.push([u, -66.5, Math.max(FLOOR + 1.6, nat(u, -66) + 1.6)]);
    for (let i = 1; i < line.length; i++) { S.pipe(line[i - 1], line[i], 1.3, '#e9e4d6', 14); const [x, y, h] = line[i]; if (i < line.length - 1) S.box(x - 1.9, y - 0.7, x + 1.9, y + 0.7, h - 5, h - 0.2, '#b5b0a3', { foot: false }); }
    for (const h of [18, 12]) if (h > line[1][2]) S.box(u - 1.8, face(h) - 3.8, u + 1.8, face(h) + 1, h - 0.7, h + 0.7, '#b5b0a3', { foot: false });
  }
  // The powerhouse stands along the river: its concrete base is the river wall, and the used water comes out at its foot.
  const [P0, Q0, P1, Q1] = [4.5, -100, 21, -66];
  S.box(P0 - 0.6, Q0 - 0.6, P1 + 0.6, Q1 + 0.6, -30, FLOOR, '#b5b0a3', { top: '#cfcabd', foot: false }); S.box(P0, Q0, P1, Q1, FLOOR, FLOOR + 11.5, '#f1ede2', { top: null, foot: false }); S.foot([[P0, Q0], [P1, Q0], [P1, Q1], [P0, Q1]], 12);
  S.gable(P0, Q0, P1, Q1, FLOOR + 11.5, 2.8, '#c8102e', { over: 0.8, wall: '#f1ede2', along: 'y' });
  for (let i = 0; i < 6; i++) for (const [x, y] of [[P0 - 0.2, -1], [P1 - 0.1, 1]]) { const v = Q0 + 2.2 + i * 5.35; S.box(x, v, x + 0.3, v + 3.2, FLOOR + 2.6, FLOOR + 9.2, '#37505e', { side: 'glass', foot: false }); S.box(x + y * 0.12, v + 1.5, x + 0.3 + y * 0.12, v + 1.7, FLOOR + 2.6, FLOOR + 9.2, '#f1ede2', { foot: false }); }
  S.box(P0 + 5, Q0 - 0.2, P0 + 11.5, Q0 + 0.1, FLOOR, FLOOR + 6.4, '#3e6f8f', { foot: false }); for (let k = 1; k < 5; k++) S.box(P0 + 5, Q0 - 0.3, P0 + 11.5, Q0, FLOOR + k * 1.28, FLOOR + k * 1.28 + 0.12, '#2c526b', { foot: false });
  for (const v of [-74, -84, -94]) { const w = flow(v)[2]; S.box(P0 - 0.9, v - 3, P0 - 0.5, v + 3, w - 1, w + 2.7, '#1f3038', { foot: false }); S.box(P0 - 1.5, v - 3.6, P0 - 0.5, v + 3.6, w + 2.7, w + 3.3, '#dcd7ca', { foot: false }); S.quad('falls', [[P0 - 5.5, v - 3.8, w - 0.15], [P0 - 5.5, v + 3.8, w + 0.25], [P0 - 0.8, v + 2.8, w + 0.9], [P0 - 0.8, v - 2.8, w + 0.9]], '#ffffff', [[0, -0.6], [0.8, -0.6], [0.8, 0], [0, 0]]); }
  // Level yards on earth banks that run out to the ground.
  const terrace = (x0, y0, x1, y1, h, top, slope = 1.5) => {
    S.quad('plain', [[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]], top);
    const ring = [], side = (a, b, n) => { const m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i <= m; i++) ring.push([a[0] + ((b[0] - a[0]) * i) / m, a[1] + ((b[1] - a[1]) * i) / m, ...n]); };
    const turn = (x, y, a) => { for (let i = 1; i < 5; i++) ring.push([x, y, Math.cos(a + (i / 5) * 1.5708), Math.sin(a + (i / 5) * 1.5708)]); };
    side([x0, y0], [x1, y0], [0, -1]); turn(x1, y0, -1.5708); side([x1, y0], [x1, y1], [1, 0]); turn(x1, y1, 0); side([x1, y1], [x0, y1], [0, 1]); turn(x0, y1, 1.5708); side([x0, y1], [x0, y0], [-1, 0]); turn(x0, y0, 3.1416); ring.push(ring[0]);
    const foot = ring.map(([u, v, a, b]) => { let d = 0; while (d < 40 && nat(u + a * d, v + b * d) < h - d / slope) d += 0.5; return d + 0.8; });
    const bump = ring.map(() => r.in(-0.5, 0.5)); bump[ring.length - 1] = bump[0]; const at = (i, k) => { const [u, v, a, b] = ring[i], d = foot[i] * k; return [u + a * d, v + b * d, h - d / slope + (k > 0 && k < 1 ? bump[i] : 0)]; }, tone = ring.map(() => [0, 1, 2, 3].map(() => r.in(0.8, 1.08))); tone[ring.length - 1] = tone[0];
    for (let i = 1; i < ring.length; i++) for (let k = 0; k < 3; k++) S.quad('plain', [at(i - 1, (k + 1) / 3), at(i, (k + 1) / 3), at(i, k / 3), at(i - 1, k / 3)], ['#8a7f66', '#7d7159', '#716a4b'][k], null, [tone[i - 1][k + 1], tone[i][k + 1], tone[i][k], tone[i - 1][k]]);
  };
  terrace(21, -104, 35, -78, FLOOR + 0.4, '#8f8a7e'); S.stand(0, 0);
  // Switchyard and the first towers of the power line.
  const YARD = [80, -108], YH = -3.9; terrace(YARD[0] - 13, YARD[1] - 11, YARD[0] + 13, YARD[1] + 11, YH, '#a49d8d');
  S.at = [YARD[0], YARD[1], 1, 0]; S.dz = YH; for (const [x, y] of [[-7, -3], [0, -3], [7, -3]]) { S.box(x - 1.8, y - 1.3, x + 1.8, y + 1.3, 0, 3.2, '#7f8c91', { foot: false }); for (const k of [-1, 0, 1]) S.pipe([x + k, y, 3.2], [x + k, y, 4.6], 0.14, '#7a4a36', 6); } for (const y of [3, 7]) { for (const x of [-9, 0, 9]) S.pipe([x, y, 0], [x, y, 8], 0.16, '#a9b1b5', 5); S.box(-9, y - 0.12, 9, y + 0.12, 7.8, 8.1, '#a9b1b5', { foot: false }); }
  for (const [a, b, c, d] of [[-12, -10, 12, -10], [12, -10, 12, 10], [12, 10, -12, 10], [-12, 10, -12, -10]]) { const n = 8; for (let i = 0; i < n; i++) { const x = a + ((c - a) * i) / n, y = b + ((d - b) * i) / n; S.box(x - 0.05, y - 0.05, x + 0.05, y + 0.05, 0, 2, '#c9ced0', { foot: false }); } for (const h of [0.7, 1.35, 2]) S.pipe([a, b, h], [c, d, h], 0.03, '#c9ced0', 3); }
  S.dz = 0;
  const towers = [[104, -140], [146, -214], [186, -290]];
  for (const [u, v] of towers) { S.stand(u, v, 0.5, 2); for (const [x, y] of [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.6], [-2.6, 2.6]]) S.pipe([x, y, -3], [x * 0.2, y * 0.2, 27], 0.13, '#9aa3a8', 4); for (let h = 2; h < 25; h += 4.5) { const w = 2.6 * (1 - (0.8 * h) / 27), z = 2.6 * (1 - (0.8 * (h + 4.5)) / 27); S.pipe([-w, -w, h], [z, -z, h + 4.5], 0.07, '#9aa3a8', 3); S.pipe([w, w, h], [-z, z, h + 4.5], 0.07, '#9aa3a8', 3); S.pipe([w, -w, h], [z, z, h + 4.5], 0.07, '#9aa3a8', 3); S.pipe([-w, w, h], [-z, -z, h + 4.5], 0.07, '#9aa3a8', 3); } for (const h of [18, 22, 26]) S.box(-5, -0.15, 5, 0.15, h, h + 0.3, '#9aa3a8', { foot: false }); }
  // Trees on both slopes, clear of the works, the river, the road and the lake.
  const ROAD = [[130, -66], [104, -80], [82, -89], [60, -87], [46, -84], [33, -83]];
  const near = (u, v, d) => ROAD.some((a, i) => { const b = ROAD[i + 1]; if (!b) return false; const x = b[0] - a[0], y = b[1] - a[1], t = clamp(((u - a[0]) * x + (v - a[1]) * y) / (x * x + y * y), 0, 1); return Math.hypot(u - a[0] - x * t, v - a[1] - y * t) < d; });
  for (let i = 0; i < 900; i++) { const u = r.in(-190, 200), v = r.in(-250, 260); if ((u > -104 && u < 66 && v > -4 && v < 262) || (u > -48 && u < 46 && v > -72 && v < 8) || (u > -2 && u < 54 && v > -124 && v < -60) || (v < -56 && Math.abs(u - flow(v)[0]) < 31) || (u > 54 && u < 108 && v > -132 && v < -88) || near(u, v, 8) || towers.some((q) => Math.hypot(u - q[0], v - q[1]) < 9)) continue; S.tree(u, v, r.in(0.7, 1.4)); }
  if (S.walk) for (let i = 0; i < 520; i++) S.tree(r.in(-330, 330), r.in(262, 700), r.in(0.8, 1.6));
  const painted = S.paint('m3d-dam-ground', [-140, -250, 130, 30], 3, 16, (g) => {
    // Cleared ground round the works: many overlapping patches, so its edge is ragged like real earthworks.
    const cut = [[-58, 10], [-58, -22], [-46, -50], [-42, -74], [6, -112], [44, -122], [66, -126], [98, -124], [100, -92], [60, -80], [34, -56], [26, -24], [34, 10]];
    const blot = (u, v, z, c, a) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.ellipse(u, v, z, z * r.in(0.5, 0.9), r() * 3, 0, TAU); g.fill(); };
    g.fillStyle = '#7d7159'; g.beginPath(); cut.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.fill();
    cut.forEach((p, i) => { const q = cut[(i + 1) % cut.length]; for (let k = 0; k < 34; k++) { const t = r(); blot(p[0] + (q[0] - p[0]) * t + r.in(-5, 5), p[1] + (q[1] - p[1]) * t + r.in(-5, 5), r.in(1.5, 6), r.pick(['#7d7159', '#6b614b', '#8a7d62']), r.in(0.35, 0.9)); } });
    g.save(); g.beginPath(); cut.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.clip();
    for (let k = 0; k < 900; k++) { const u = r.in(-56, 96), v = r.in(-122, 8); if (v < -76 && u < 4) continue; blot(u, v, r.in(0.5, 2.6), r.pick(['#5f5642', '#94876b', '#4c4a30', '#a2957a']), r.in(0.12, 0.4)); }
    g.restore();
    // The river's bed and its gravel shores, under the water.
    for (const [c, v, w] of river) for (let k = 0; k < 7; k++) { let d = 2; const s = k % 2 ? 1 : -1; while (d < 30 && nat(c + s * d, v) < w) d += 1; blot(c + s * d * r.in(0.2, 1) + s * 2, v + r.in(-2, 2), r.in(2.5, 4.5), r.pick(['#7b7260', '#8b8270', '#6d6554']), 0.85); }
    g.globalAlpha = 1;
    g.lineJoin = g.lineCap = 'round'; for (const [w, c] of [[8.5, '#6f6650'], [6, '#8f8672']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); ROAD.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); }
  });
  const M = materials();
  await painted;
  return S.finish({ move(t) { M.falls.map.offset.y = (t * 0.55) % 1; } });
}

// ---------------------------------------------------------------------------
// Hospital. v = away from the road; the front faces -v (south).
// ---------------------------------------------------------------------------
async function clinic({ brg }, ctx, K) {
  const S = new Place(ctx, K, brg), r = (S.r = dice(41)), W = '#f7f3ea', TEAL = '#3f8a8c', CLAY = '#c9714b'; S.r2 = dice(43); S.wild = '#62663c';
  // Main block: three floors behind sun shades, a glass hall in the middle, stair towers in clay at both ends.
  S.stand(0, -22, 0, 12); const Z = 0.5, F = 3.6, H = Z + 3 * F;
  S.plinth(-43, -8.4, 43, 8, Z, '#bdb6a6');
  S.box(-38, -7.5, 38, 7.5, Z, H, W, { side: 'ribbon', floor: F, top: null });
  for (let f = 0; f < 3; f++) for (const [a, b] of [[-38, -9], [9, 38]]) { const z = Z + f * F; S.box(a, -8.9, b, -7.5, z + 3.32, z + 3.46, '#ffffff', N8); S.box(a, 7.5, b, 8.5, z + 3.32, z + 3.46, '#ffffff', N8); for (let x = a + 0.9; x < b; x += 1.8) if (r() < 0.62) S.box(x - 0.06, -8.8, x + 0.06, -7.6, z + (f ? -0.14 : 0), z + 3.32, r.pick(['#ffffff', '#ffffff', TEAL, '#e9c27a', CLAY]), { ...N8, top: null }); }
  S.box(-38.4, -7.9, 38.4, 7.9, H, H + 0.1, '#ece6d8', { ...N8, top: '#cfc8b8' }); for (const [a, b, c, d] of [[-38.4, -7.9, 38.4, -7.6], [-38.4, 7.6, 38.4, 7.9]]) S.box(a, b, c, d, H, H + 0.95, W, N8);
  for (const s of [-1, 1]) { const x = s * 40.6; S.box(x - 2.6, -5.5, x + 2.6, 5.5, Z, H + 2.4, CLAY, { side: 'ribs', bay: 0.9, tiles: 1, floor: 13, top: '#b5633f' }); S.box(x - 0.5, -5.62, x + 0.5, -5.4, Z + 1, H + 1.4, '#37505e', { ...N8, side: 'curtain' }); }
  for (const s of [-1, 1]) { S.solar(s < 0 ? -36 : 12, -6.8, s < 0 ? -12 : 36, 1.6, H); for (let i = 0; i < 3; i++) { const x = s * (15 + i * 7.5); S.box(x - 1.6, 3.4, x + 1.6, 6.2, H, H + 1.7, '#cfd5d6', N8); S.round(x, 4.8, 1.0, 1.0, H + 1.7, H + 1.95, '#6d777c', { n: 14, lid: '#4a5358', foot: false }); } }
  S.box(-9, -10, 9, 8.6, Z, H + 2.6, '#ffffff', { side: 'curtain', floor: F, top: null }); S.box(-11.2, -13.2, 11.2, 10, H + 2.6, H + 3.1, '#ffffff', { foot: true, top: '#dfe3e0' }); for (const x of [-10.4, 10.4]) for (const y of [-12.4]) S.pipe([x, y, -3], [x, y, H + 2.6], 0.2, '#ffffff', 12);
  S.sign('Lopital', -5.2, -10.12, 7.4, -10.12, H - 0.1, H + 2.1, { bg: '#f7f3ea', ink: '#14507a' }); S.box(-8.2, -10.16, -5.9, -10.02, H - 0.1, H + 2.1, '#14507a', N8); for (const x of [-7.75, -6.55]) S.box(x, -10.2, x + 0.2, -10.1, H + 0.3, H + 1.75, '#ffffff', N8); S.box(-7.7, -10.2, -6.4, -10.1, H + 0.93, H + 1.12, '#ffffff', N8);
  // The canopy over the drop-off: a shell on four slender forks.
  { const n = 12, X = 13, y0 = -10, y1 = -23.5, z = (t) => 4.3 + Math.sin(t * Math.PI) * 1.35; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, xa = -X + 2 * X * a, xb = -X + 2 * X * b; S.quad('plain', [[xa, y1, z(a)], [xb, y1, z(b)], [xb, y0, z(b)], [xa, y0, z(a)]], '#ffffff'); S.quad('plain', [[xa, y1, z(a) - 0.28], [xb, y1, z(b) - 0.28], [xb, y0, z(b) - 0.28], [xa, y0, z(a) - 0.28]], '#ffffff'); S.quad('plain', [[xa, y1, z(a) - 0.28], [xb, y1, z(b) - 0.28], [xb, y1, z(b)], [xa, y1, z(a)]], TEAL); } for (const x of [-9, 9]) for (const y of [-21.5, -13]) { S.pipe([x, y, -4], [x, y, 2.6], 0.17, '#ffffff', 10); for (const k of [-1.6, 1.6]) S.pipe([x, y, 2.5], [x + k, y, 4.5], 0.09, '#ffffff', 8); } S.foot([[-X, y1], [X, y1], [X, y0], [-X, y0]], 4.4); }
  stairs(S, -6, 6, -10, Z, 1.6); for (const x of [-2.2, 2.2]) { S.box(x - 1.9, -10.2, x + 1.9, -10, Z, Z + 2.9, '#ffffff', N8); S.box(x - 1.7, -10.26, x + 1.7, -10.1, Z, Z + 2.75, '#54707d', { ...N8, side: 'glass' }); S.box(x - 0.04, -10.3, x + 0.04, -10.1, Z, Z + 2.8, '#ffffff', N8); }
  // Two ward wings of two floors round the garden, in short lengths that climb with the ground.
  for (const [u, rot] of [[-33, Math.PI / 2], [33, -Math.PI / 2]]) for (const [i, v] of [5.5, 32].entries()) { S.stand(u, v, rot, 7); gallery(S, 25, 8.5, 2, { wall: i ? '#f1dcb6' : '#f3e6cc', roof: '#4f8286', both: true, solar: u < 0 }); }
  covered(S, [-26.5, 50], [26.5, 50]); covered(S, [-26, -11], [-26, 48], 2.6); covered(S, [26, -11], [26, 48], 2.6); covered(S, [0, 52], [0, 70]);
  // Maternity: a round house under a wide roof.
  S.stand(0, 88, 0, 9); S.round(0, 0, 17.4, 17.4, -5, 0.35, '#c3bcac', { n: 40, foot: false, lid: '#ddd2bd' }); S.round(0, 0, 13, 13, 0.35, 3.9, '#f1c79b', { n: 36, mat: 'rooms', turns: 6 }); for (let i = 0; i < 20; i++) { const a = ((i + 0.5) / 20) * TAU; S.pipe([Math.cos(a) * 16.3, Math.sin(a) * 16.3, 0.3], [Math.cos(a) * 16.3, Math.sin(a) * 16.3, 3.6], 0.12, '#ffffff', 8); }
  S.round(0, 0, 18.4, 5, 3.45, 7.4, '#b0503c', { n: 40, mat: 'ribs', turns: 40, dark: 1 }); S.round(0, 0, 4.6, 4.6, 7.2, 8.6, '#ffffff', { n: 24, mat: 'curtain', turns: 2, foot: false }); S.round(0, 0, 6, 0.1, 8.6, 10.6, '#b0503c', { n: 24, mat: 'ribs', turns: 16, dark: 1, foot: false }); S.stand(0, 88, 0, 9); S.sign('Matènite', -4, -17.9, 4, -17.9, 3.75, 4.75, { bg: '#f7f3ea', ink: '#a3402c' }); stairs(S, -3, 3, -16.4, 0.35, 1.2, 9);
  // Emergency, with its own way in for ambulances.
  S.seat(-66, -22, 0, 15, 8); S.plinth(-15, -8, 15, 8, 0.4); S.box(-15, -8, 15, 8, 0.4, 4.8, W, { side: 'ribbon', floor: 4.4, top: null }); S.box(-15.8, -8.8, 15.8, 8.8, 4.8, 5.15, '#ffffff', { top: '#d9d4c7' }); S.solar(-13, -5, 13, 7, 5.1);
  S.box(-12, -18.5, 12, -8, 4.35, 4.95, '#c8102e', { top: '#f4efe4' }); for (const x of [-11, 0, 11]) S.pipe([x, -17.6, -4], [x, -17.6, 4.4], 0.18, '#ffffff', 10); S.sign('Ijans', -5, -18.56, 5, -18.56, 4.95, 6.7, { bg: '#c8102e' }); S.box(-3, -8.2, 3, -7.9, 0.4, 3.3, '#ffffff', N8); S.box(-2.8, -8.28, 2.8, -8.1, 0.4, 3.1, '#54707d', { ...N8, side: 'glass' }); stairs(S, -4, 4, -8, 0.4, 1.2, 8);
  covered(S, [-50, -22], [-43.5, -22], 3);
  for (const [u, v, a] of [[-71, -36.5, 0], [-61, -36.8, 0], [-88, -30, Math.PI / 2], [-92.4, -30, Math.PI / 2]]) { S.stand(u, v, a, 1); ambulance(S); }
  // Helicopter pad, wind sock, helicopter.
  S.stand(-86, -92, 0, 8); S.round(0, 0, 12, 12, -3, 0.4, '#7a7e81', { n: 44, lid: '#65696c' }); const ringOf = (a, b, h, c) => { for (let i = 0; i < 48; i++) { const p = (k, q) => [Math.cos((k / 48) * TAU) * q, Math.sin((k / 48) * TAU) * q, h]; S.quad('plain', [p(i, a), p(i, b), p(i + 1, b), p(i + 1, a)], c); } }; ringOf(8.6, 9.3, 0.43, '#f7f7f2'); ringOf(11.2, 11.8, 0.43, '#e3b23c'); for (const x of [-2.4, 1.6]) S.box(x, -3.2, x + 0.8, 3.2, 0.4, 0.44, '#f7f7f2', N8); S.box(-2, -0.4, 2, 0.4, 0.4, 0.44, '#f7f7f2', N8); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; S.round(Math.cos(a) * 11.6, Math.sin(a) * 11.6, 0.14, 0.1, 0.4, 0.62, '#9fe0a6', { n: 8, lid: '#d9ffe0', foot: false }); }
  S.stand(-70, -103); S.pipe([0, 0, 0], [0, 0, 6], 0.07, '#e9e9e4', 6); S.loft([[0.1, 0, 5.8, 0.42, 0.42], [0.8, 0, 5.75, 0.36, 0.36], [1.5, 0, 5.6, 0.29, 0.29], [2.2, 0, 5.4, 0.2, 0.2]], (j) => (j % 2 ? '#e8602c' : '#ffffff'), { n: 10 });
  const spin = heli(S, -86, -92, 0.5);
  // Water tower on the high side, oxygen tanks, stores.
  S.stand(76, 14, 0, 3); S.round(0, 0, 1.9, 1.1, -4, 13, '#f1efe9', { n: 20 }); S.round(0, 0, 1.1, 5.2, 13, 16, '#f1efe9', { n: 28, dark: 1 }); S.round(0, 0, 5.2, 5.2, 16, 18.6, '#f7f5ee', { n: 28, dark: 1 }); S.round(0, 0, 5.24, 5.24, 16.8, 17.7, TEAL, { n: 28, dark: 1, foot: false }); S.round(0, 0, 5.4, 0.3, 18.6, 20.2, '#dfe3e0', { n: 28, dark: 1 });
  S.stand(60, 38, 0, 6); S.plinth(-9, -5, 9, 5, 0.4); S.box(-9, -5, 9, 5, 0.4, 4, '#ece2cb', { side: 'ribs', bay: 1.2, tiles: 1, floor: 4, top: null }); S.gable(-9, -5, 9, 5, 4, 1.7, '#5f7f86', { over: 0.6, wall: '#ece2cb' }); for (const x of [-5, 0, 5]) { S.box(x - 1.3, -5.12, x + 1.3, -4.95, 0.4, 3.1, TEAL, { ...N8, side: 'ribs', bay: 0.5, tiles: 1 }); } for (const x of [12.5, 15.5]) { S.round(x, -1, 1.15, 1.15, 0.6, 5.6, '#ffffff', { n: 18 }); S.dome(x, -1, 1.15, 5.6, 0.7, '#ffffff', 18); S.round(x, -1, 1.18, 1.18, 3.6, 4.1, '#1c5fa8', { n: 18, foot: false }); }
  // Parking under solar roofs; the gate and the fence.
  carport(S, -32, -92, 0, 15, r); carport(S, -32, -113, 0, 15, r, 0.6);
  S.stand(20.5, -120, 0, 2); S.box(-2, -2, 2, 2, -3, 3, '#f3e2c2', { side: 'homes', floor: 3, top: null }); S.hip(-2.2, -2.2, 2.2, 2.2, 3, 1.5, '#b0503c', 0.7);
  S.stand(8, -124, 0, 3); for (const x of [-7.5, 7.5]) S.box(x - 0.5, -0.5, x + 0.5, 0.5, -4, 5.2, CLAY, { top: '#e9e2d2' }); S.sign('Lopital', -7, -0.12, 7, -0.12, 4.0, 5.3, { bg: '#14507a' }); S.sign('Lopital', 7, 0.12, -7, 0.12, 4.0, 5.3, { bg: '#14507a' });
  fence(S, [[8, -124], [-118, -124], [-118, 112], [94, 112], [94, -124], [8, -124]], { open: (u, v) => v < -120 && Math.abs(u - 8) < 7.6 });
  // Trees, palms, benches, lamps.
  const clear = (u, v) => (Math.abs(u) < 48 && v > -48 && v < 58) || Math.hypot(u, v - 88) < 25 || (u < -46 && u > -100 && v > -44 && v < -8) || Math.hypot(u + 86, v + 92) < 21 || (Math.abs(u + 32) < 25 && v > -124 && v < -80) || Math.abs(u - 8) < 9 && v < -40 || Math.hypot(u - 8, v + 62) < 22 || (v < -34 && v > -52) || (u > 46 && u < 84 && v > 0 && v < 48) || (u > -14 && u < 14 && v < -76) || (u < -46 && u > -112 && v < -44 && v > -78 && Math.abs(v + 60) < 7);
  for (let i = 0; i < 330; i++) { const u = r.in(-122, 98), v = r.in(-152, 116); if (!clear(u, v) && !(v < -121 && v > -147)) S.tree(u, v, r.in(0.7, 1.4)); }
  for (const u of [-17, 17]) for (let v = -2; v < 48; v += 12) S.palms.push([u, v, r.in(0.8, 1.05)]); for (let v = -114; v < -80; v += 13) for (const s of [-1, 1]) S.palms.push([8 + s * 8.6, v, r.in(0.9, 1.15)]);
  for (const [u, v] of [[-8, 10], [9, 8], [-10, 36], [10, 38], [0, 44]]) S.tree(u, v, r.in(0.8, 1.15));
  for (const [u, v, a] of [[-8.5, 20, -Math.PI / 2], [8.5, 26, Math.PI / 2], [-8.5, 26, -Math.PI / 2], [8.5, 20, Math.PI / 2], [-14, -49, Math.PI], [28, -49, Math.PI], [-22, -34, Math.PI], [22, -34, Math.PI], [-12, 66, 0.6], [12, 66, -0.6]]) S.prop('bench', u, v, a);
  for (const u of [-34, -14, 28, 46]) S.prop('lamp', u, -47.6, Math.PI / 2); for (let v = -116; v < -80; v += 24) S.prop('lamp', 1.2, v, 0); for (let u = -106; u < 100; u += 28) if (Math.abs(u - 8) > 8) S.prop('lamp', u, -129, -Math.PI / 2); for (const [u, v] of [[-14, 14], [14, 32], [-14, 42], [14, 4]]) S.prop('lamp', u, v, u < 0 ? 0 : Math.PI);
  for (const x of [-34, -29, -24, -19, 14, 19, 24, 29, 34]) S.prop('bush', x, -32.4, x, 0.95); for (const x of [-12.5, 12.5]) S.prop('planter', x, -34); for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; S.prop('bush', 8 + Math.cos(a) * 8.4, -62 + Math.sin(a) * 8.4, a, 0.8); } for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; S.prop('bush', Math.cos(a) * 5.4, 23 + Math.sin(a) * 5.4, a, 0.75); }
  S.stand(0, 23); S.round(0, 0, 3.4, 3.4, -0.6, 0.55, '#dcd3c0', { n: 28, foot: false }); S.round(0, 0, 3.4, 3.0, 0.55, 0.55, '#efe8d8', { n: 28, foot: false }); S.round(0, 0, 0.01, 3.0, 0.42, 0.42, '#4d93a3', { n: 28, mat: 'water', foot: false, dark: 1 }); S.round(0, 0, 0.35, 0.25, 0, 1.3, '#dcd3c0', { n: 12, foot: false }); S.round(0, 0, 0.2, 0.95, 1.3, 1.5, '#efe8d8', { n: 16, lid: '#4d93a3', lidMat: 'water', foot: false });
  S.stand(8, -62); S.round(0, 0, 3.2, 3.2, -1, 0.8, '#d8d1c1', { n: 24, lid: '#5d7a3a' }); S.pipe([0, 0, 0.7], [0, 0, 11], 0.07, '#f4f2ec', 8); for (const [k, c] of [[0, '#00209f'], [1, '#d21034']]) for (let i = 0; i < 6; i++) { const f = (x) => Math.sin(x * 2.1) * 0.12 * x; S.quad('plain', [[i * 0.45, f(i * 0.45), 10.8 - k * 0.8], [(i + 1) * 0.45, f((i + 1) * 0.45), 10.8 - k * 0.8], [(i + 1) * 0.45, f((i + 1) * 0.45), 10 - k * 0.8], [i * 0.45, f(i * 0.45), 10 - k * 0.8]], c); } for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 2; S.palms.push([8 + Math.cos(a) * 5.4, -62 + Math.sin(a) * 5.4, 0.7 + i * 0.08]); }
  // People: visitors, families, staff in white and green.
  for (const p of [[[-20, -36], [6, -36], [6, -33.6]], [[30, -36], [10, -36], [10, -33.6]], [[1.6, -127.6], [2.2, -84]], [[-60, -128], [1.6, -128]], [[84, -128], [15, -128]], [[-30, -80], [-5, -50], [-1.8, -41], [-1.8, -36.2]], [[-16, 0], [-16, 46]], [[15.6, 44], [15.6, 2]], [[0, 52], [0, 68]], [[-6, 14], [6, 14], [6, 32], [-6, 32], [-6, 14]], [[-40, -30.6], [-52, -31]]]) { S.person(...p); S.person(...p.map(([a, b]) => [a + 0.9, b + 0.7]).reverse()); }
  for (const p of [[[-26, -8], [-26, 47]], [[26, 47], [26, -8]], [[-25, 50], [25, 50]], [[-44.6, -21.6], [-49.6, -21.6]], [[-66, -32], [-84, -78]], [[0, 54], [0, 69]]]) S.staff(r.pick(['#ffffff', '#6fb7a8', '#5fb3c4']), ...p);
  for (const [u, v, a, c] of [[-3, -33.8, -1.4], [-2.2, -34.6, 1.8], [5, -35, 2.8], [-68, -33.4, -1.5, '#6fb7a8'], [-64, -33.2, -2, '#ffffff'], [-9.6, 21, 0.2], [9.6, 25, 3], [-84, -106, 1.7, '#e8602c'], [4, 69, 1.2], [5, 69.6, 4], [22, -48, 1.6], [-13, -47.4, 1.4], [17, -118, 2.6, '#2f5d8a'], [31, -127.4, -1.5], [33, -127.2, -1.8], [35.4, -127.6, 2.6]]) c ? S.staff(c, [u, v, a]) : S.person([u, v, a]);
  for (const [u, v, a, c] of [[24, -40.4, 0, 0], [31, -40.4, 0, 1], [-20, -40.4, 0, 4], [2, -37.6, 0, 3]]) S.car(u, v, a, CARS[c]); S.prop('taptap', 38.5, -40.5, 0); for (let i = 0; i < 4; i++) S.prop('moto', 50 + i * 1.1, -35.2, 1.3);
  const paths = (g) => { g.strokeStyle = '#d9cba9'; g.lineWidth = 2.6; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-26, 23); g.lineTo(26, 23); g.moveTo(0, -12); g.lineTo(0, 52); g.moveTo(-26, 0); g.lineTo(26, 46); g.moveTo(26, 0); g.lineTo(-26, 46); g.stroke(); g.fillStyle = '#d9cba9'; g.beginPath(); g.arc(0, 23, 9.6, 0, TAU); g.fill(); };
  const painted = S.paint('m3d-clinic-ground', [-128, -156, 104, 122], 3.2, 12, (g) => {
    lawn(g, r, -128, -156, 104, 122, '#5c6438', ['#3b4a24', '#7b7a48', '#4f5f2f', '#8a8355', '#465428']);
    R(g, '#cbc3b2', -100, -52, 54, -29); R(g, '#cbc3b2', -52, -30, -40, -14); R(g, '#d6cbb4', -32, -14, 32, 54); lawn(g, r, -24, -10, 24, 47, '#4a6a30'); paths(g);
    R(g, '#cbc3b2', 0.6, -131, 15.4, -44); R(g, '#c2b28d', -128, -142.6, 104, -126.4); speckle(g, r, -128, -142.6, 104, -126.4, 420, ['#a99a74', '#d3c5a0', '#8f8362'], 1.2); R(g, '#cbc3b2', -128, -129.6, 104, -126.6); g.fillStyle = '#cbc3b2'; g.beginPath(); g.arc(8, -62, 21, 0, TAU); g.fill();
    const road = (f) => { g.strokeStyle = '#4b4e52'; g.fillStyle = '#4b4e52'; f(); };
    road(() => { R(g, '#4b4e52', -128, -139.6, 104, -131.6); R(g, '#4b4e52', 3.6, -134, 12.4, -76); R(g, '#4b4e52', 24, -132, 46, -129); g.beginPath(); g.arc(8, -62, 18.4, 0, TAU); g.fill(); R(g, '#4b4e52', -98, -46.4, 50, -36.2); g.lineWidth = 7; g.beginPath(); g.moveTo(3.6, -98); g.lineTo(-58, -102.5); g.moveTo(-58, -102.5); g.lineTo(-58, -44); g.stroke(); R(g, '#565a5d', -56, -121, -7, -84); R(g, '#4b4e52', -96, -44, -84, -22); });
    lawn(g, r, -1.4, -71.4, 17.4, -52.6, '#4a6a30'); g.strokeStyle = '#4b4e52'; g.lineWidth = 9; g.beginPath(); g.arc(8, -62, 14, 0, TAU); g.stroke(); g.strokeStyle = '#e4dfd0'; g.lineWidth = 0.35; g.beginPath(); g.arc(8, -62, 9.6, 0, TAU); g.stroke();
    dash(g, 8, -128, 8, -82, 0.18); dash(g, -128, -135.6, 104, -135.6, 0.18); for (const v of [-139.1, -132.1]) dash(g, -128, v, v < -135 ? 104 : 3, v, 0.14, 0); for (let i = 0; i < 9; i++) R(g, '#e4e1d6', 15.6, -139.2 + i * 0.84, 18.2, -138.75 + i * 0.84); dash(g, -82, -41.3, 46, -41.3, 0.18); for (let i = 0; i <= 15; i++) for (const v of [-92, -113]) dash(g, -53 + i * 2.8, v - 5, -53 + i * 2.8, v + 5, 0.12, 0);
    for (let i = 0; i < 9; i++) R(g, '#e4e1d6', -4 + i * 1.1, -46, -3.4 + i * 1.1, -42.6); g.fillStyle = '#c8102e'; for (let i = 0; i < 3; i++) { R(g, '#b9352f', -76 + i * 10, -44, -68 + i * 10, -43.4); }
    g.strokeStyle = '#cfc6b2'; g.lineWidth = 3; g.beginPath(); g.moveTo(-84, -79); g.lineTo(-76, -48); g.moveTo(-26, -52); g.lineTo(-30, -84); g.moveTo(20, -26); g.moveTo(44, -28); g.lineTo(60, 28); g.stroke(); g.fillStyle = '#cfc6b2'; g.beginPath(); g.arc(0, 88, 22, 0, TAU); g.fill(); R(g, '#b8ae98', 48, 28, 80, 46); speckle(g, r, 48, 28, 80, 46, 90, ['#8f8672', '#d6cbb0']);
    for (let i = 0; i < 9; i++) R(g, ['#6b5539', '#5c7a36', '#6d8c3c'][i % 3], 48, 60 + i * 4, 84, 62.8 + i * 4); // the kitchen garden
  });
  S.start = [8, -84, Math.PI / 2]; S.edge = [-122, -150, 98, 111];
  await painted;
  // The bus stop, and the road's traffic.
  S.stand(34, -126, 0, 1); S.box(-4, 0.5, 4, 0.6, 0, 2.4, '#7fa09a', { ...N8, side: 'glass' }); S.box(-4.3, -1.3, 4.3, 0.8, 2.4, 2.55, TEAL, N8); for (const x of [-4, 4]) S.pipe([x, 0.55, 0], [x, 0.55, 2.4], 0.06, '#e9ecec', 6); S.prop('bench', 34, -125.8, Math.PI);
  const lane = S.route([[-124, -135.6], [100, -135.6], [-124, -135.6]]), van = mover(S, (s) => PROPS.taptap.build(s), [5.4, 2.3]);
  const drive = traffic(S, [{ go: van, l: lane, s: 60, v: 7, long: 1 }, { go: drivenCar(S, CARS[4]), l: lane, s: 190, v: 8 }, { go: drivenCar(S, CARS[0]), l: lane, s: 330, v: 7.4 }]);
  return S.finish({ move: (t) => { spin(t); drive(t); } });
}
// A small helicopter, white with a red band; its blades turn slowly.
function heli(S, u, v, h) {
  const body = mover(S, (s) => {
    const col = (j, a) => (a > 0.1 && a < 0.4 && j < 4 ? '#22313a' : j > 5 ? '#c8102e' : '#f7f5ee');
    s.loft([[2.55, 0, 1.35, 0.05, 0.05], [2.35, 0, 1.4, 0.55, 0.45], [1.7, 0, 1.55, 0.85, 0.8], [0.6, 0, 1.65, 0.95, 0.98], [-0.9, 0, 1.65, 0.92, 0.95], [-1.9, 0, 1.85, 0.6, 0.62], [-2.6, 0, 2.05, 0.28, 0.3], [-5.6, 0, 2.3, 0.13, 0.15], [-5.8, 0, 2.3, 0.02, 0.02]], col, { n: 16 });
    s.loft([[0.9, 0, 2.62, 0.05, 0.05], [0.5, 0, 2.68, 0.4, 0.24], [-0.8, 0, 2.7, 0.42, 0.28], [-1.7, 0, 2.5, 0.1, 0.1]], '#c8102e', { n: 12 }); s.round(0, 0, 0.09, 0.07, 2.8, 3.32, '#5a6368', { n: 8, foot: false });
    s.quad('plain', [[-5.1, 0, 2.3], [-5.7, 0, 2.3], [-6.2, 0, 3.4], [-5.8, 0, 3.4]], '#c8102e'); s.box(-5.2, -0.8, -4.8, 0.8, 2.28, 2.33, '#f7f5ee', N8);
    for (const k of [-1, 1]) { s.pipe([1.7, k * 1.05, 0.12], [-1.6, k * 1.05, 0.12], 0.05, '#5a6368', 6); s.pipe([1.7, k * 1.05, 0.12], [2.05, k * 1.05, 0.3], 0.05, '#5a6368', 6); for (const x of [0.9, -0.9]) s.pipe([x, k * 1.05, 0.12], [x, k * 0.6, 0.9], 0.04, '#5a6368', 5); }
  });
  const blades = mover(S, (s) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU, c = Math.cos(a), k = Math.sin(a), w = 0.13; s.quad('plain', [[-k * w, c * w, 0], [k * w, -c * w, 0], [c * 5.1 + k * w, k * 5.1 - c * w, -0.12], [c * 5.1 - k * w, k * 5.1 + c * w, -0.12]], '#33393d'); } });
  const tail = mover(S, (s) => { for (let i = 0; i < 2; i++) { const a = (i / 2) * TAU, c = Math.cos(a), k = Math.sin(a); s.quad('plain', [[-0.05 * k, 0, 0.05 * c], [0.05 * k, 0, -0.05 * c], [c * 0.8 + 0.05 * k, 0, k * 0.8 - 0.05 * c], [c * 0.8 - 0.05 * k, 0, k * 0.8 + 0.05 * c]], '#33393d'); } });
  const a0 = 0.7; if (S.walk) S.solid.push([[-6, -1.2], [2.6, -1.2], [2.6, 1.2], [-6, 1.2]].map(([x, y]) => [u + x * Math.cos(a0) - y * Math.sin(a0), v + x * Math.sin(a0) + y * Math.cos(a0)]));
  return (t) => { const z = Math.max(S.ground(u, v), ...[[-5.6, -5.6], [5.6, -5.6], [5.6, 5.6], [-5.6, 5.6]].map(([p, q]) => S.ground(u + p, v + q))) + h; body(u, v, z, a0); blades(u, v, z + 3.34, t * 2.2); tail(u - Math.cos(a0) * 5.8 + Math.sin(a0) * 0.2, v - Math.sin(a0) * 5.8 - Math.cos(a0) * 0.2, z + 2.6, a0); };
}

// ---------------------------------------------------------------------------
// Drinking water plant on its hilltop. The town lies to the west (-u).
// ---------------------------------------------------------------------------
async function drink({ brg }, ctx, K) {
  const S = new Place(ctx, K, brg), r = (S.r = dice(61)), W = '#f6f3ea', BLUE = '#1f6fae', DEEP = '#18507f'; S.r2 = dice(62); S.wild = '#8a7f57';
  // 1. The river water comes up in a pipe and falls down a round cascade, to take in air.
  S.hose([[128, 96], [112, 86], [96, 76], [80, 63], [66, 53]], 0.42, 0.75, BLUE, 12);
  for (const [u, v, a] of [[128.6, 96.4, 0.56], [-139, -7.3, 2.82], [-139, -13.3, 2.82]]) { S.stand(u, v, a, 1.6); S.box(-0.9, -1.7, 1.3, 1.7, -4, a < 1 ? 1.7 : 2, '#d5d1c6', { top: '#e2ded3' }); } // where the pipes go into the ground
  S.stand(60, 48, 0, 6, [9, 9, true]); [[9, 1.2], [7.2, 1.95], [5.4, 2.7], [3.6, 3.45], [1.8, 4.2]].forEach(([q, h], i) => { S.round(0, 0, q, q, i ? h - 0.95 : -4, h, i ? '#ffffff' : '#d5d1c6', { n: 44, mat: i ? 'falls' : 'plain', turns: q * 1.6, foot: !i, dark: 1 }); S.round(0, 0, q, q - 0.25, h, h, '#ece7da', { n: 44, foot: false, dark: 1 }); S.round(0, 0, 0.01, q - 0.25, h - 0.08, h - 0.08, i < 1 ? '#3f8a96' : '#6fb3bb', { n: 44, mat: 'water', foot: false, dark: 1 }); }); S.round(0, 0, 0.5, 0.5, 4, 5.0, BLUE, { n: 16, lid: '#dff1f3', foot: false });
  // 2. Three long settling basins, each lower than the last; slanting plates at the clean end.
  for (const [i, v] of [51, 38, 25].entries()) { S.stand(10, v, 0, 7, [23, 5]); basin(S, -23, -5, 23, 5, 1.0, ['#6f8f7c', '#5a9594', '#4a9aa6'][i], 1); for (let x = 9; x < 22; x += 0.9) S.quad('plain', [[x, -4.4, 0.15], [x, 4.4, 0.15], [x + 0.5, 4.4, 0.65], [x + 0.5, -4.4, 0.65]], '#d3dcdc'); for (const x of [-15, 0, 7.5]) { S.box(x - 0.6, -5, x + 0.6, 5, 0.95, 1.1, '#dedacf', N8); for (const k of [-0.6, 0.6]) { S.box(x + k - 0.03, -5, x + k + 0.03, 5, 2.05, 2.11, '#e3b23c', N8); for (let y = -5; y <= 5; y += 2) S.box(x + k - 0.03, y - 0.03, x + k + 0.03, y + 0.03, 1.1, 2.1, '#e3b23c', N8); } } S.box(-24.6, -1.4, -23, 1.4, -3, 1.2, '#d5d1c6', N8); S.round(-24, 0, 0.45, 0.45, 1.2, 2.2, BLUE, { n: 14, foot: false }); S.round(-24, 0, 0.6, 0.6, 2.2, 2.32, DEEP, { n: 14, lid: DEEP, foot: false }); S.block([[-24.6, -5], [23, -5], [23, 5], [-24.6, 5]], 0, 2); }
  S.hose([[52, 47], [42, 50.5], [31.6, 51]], 0.4, 1.5, BLUE, 12); S.hose([[31.6, 25], [42, 23.5], [49, 13.3]], 0.4, 1.5, BLUE, 12); for (const [u, v, q] of [[42, 50.5, 0], [36.4, 50.8, 0], [47.6, 48.4, 0.3], [42, 23.5, 0], [36.4, 24.4, 0], [45.6, 18.3, -0.95]]) { S.stand(u, v, q, 0); S.box(-0.25, -0.6, 0.25, 0.6, -2, 1.3, '#d5d1c6', N8); }
  // 3. The filter hall: white ribs and a curved roof, glass to the south.
  S.stand(58, 4, 0, 10); { const X = 24, Y = 9.5, n = 14, z = (y) => 4.4 + Math.sqrt(Math.max(0, 1 - (y / 11.2) ** 2)) * 4.6 - 2.2, t = (2 * X) / 2.4; S.plinth(-X, -Y, X, Y, 0.5); S.box(-X, -Y, X, Y, 0.5, z(Y), W, { side: 'curtain', floor: 3.6, top: null, sides: 'S' }); S.box(-X, -Y, X, Y, 0.5, z(Y), '#dfe6e4', { side: 'ribs', bay: 1.2, tiles: 1, floor: 6, top: null, sides: 'N', foot: false }); for (let i = 0; i < n; i++) { const a = -Y * 1.12 + (2.24 * Y * i) / n, b = -Y * 1.12 + (2.24 * Y * (i + 1)) / n; S.quad('ribs', [[-X - 0.9, a, z(a) + 0.15], [X + 0.9, a, z(a) + 0.15], [X + 0.9, b, z(b) + 0.15], [-X - 0.9, b, z(b) + 0.15]], '#e9f0f1', [[0, 0], [t, 0], [t, 0.2], [0, 0.2]]); for (const x of [-X, X]) if (Math.abs(a + b) / 2 < Y) { const c = clamp(a, -Y, Y), d = clamp(b, -Y, Y); S.quad('curtain', [[x, c, 0.5], [x, d, 0.5], [x, d, z(d)], [x, c, z(c)]], '#ffffff', [[c / 14.4, 0], [d / 14.4, 0], [d / 14.4, z(d) / 3.6], [c / 14.4, z(c) / 3.6]]); } for (let x = -X; x <= X; x += 6) S.pipe([x, a, z(a) + 0.32], [x, b, z(b) + 0.32], 0.17, '#ffffff', 6); } for (let x = -X; x <= X; x += 6) for (const k of x ? [-1, 1] : [1]) S.pipe([x, k * 13.2, -4], [x, k * Y * 1.12, z(Y * 1.12) + 0.3], 0.2, '#ffffff', 8); S.foot([[-X, -Y], [X, -Y], [X, Y], [-X, Y]], 7); S.box(-5.4, -Y * 1.12 - 0.3, 5.4, -Y * 1.12 - 0.12, 3.75, 5.05, DEEP, N8); S.sign('Dlo pwòp', -5.4, -Y * 1.12 - 0.32, 5.4, -Y * 1.12 - 0.32, 3.75, 5.05, { bg: DEEP }); S.box(-2, -Y - 0.14, 2, -Y, 0.5, 3.4, '#ffffff', N8); S.box(-1.8, -Y - 0.2, 1.8, -Y - 0.05, 0.5, 3.2, '#54707d', { ...N8, side: 'glass' }); stairs(S, -4, 4, -Y, 0.5, 1.4, 9); }
  // 4. Two covered reservoirs of clean water.
  for (const [u, v] of [[-34, -34], [6, -46]]) { S.stand(u, v, 0, 11); const q = 16; S.round(0, 0, q, q, -7, 5.4, W, { n: 56 }); for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; S.stand(u, v, a, 0); S.owners[S.owners.length - 1][2] = 11; S.box(q - 0.05, -0.22, q + 0.35, 0.22, -7, 5.4, '#ffffff', N8); } S.stand(u, v, 0, 11); S.round(0, 0, q + 0.06, q + 0.06, 3.4, 4.6, BLUE, { n: 56, foot: false, dark: 1 }); S.round(0, 0, q + 0.6, q + 0.6, 5.4, 5.85, '#ffffff', { n: 56, foot: false, dark: 1 }); S.dome(0, 0, q + 0.6, 5.85, 2.6, '#e3e9e8', 56); S.round(0, 0, 0.9, 0.9, 8.3, 9.2, '#ffffff', { n: 14, foot: false }); S.round(0, 0, 1.3, 0.1, 9.2, 9.8, BLUE, { n: 14, foot: false }); for (let i = 0; i < 28; i++) { const p = (k, z) => [Math.cos((k / 28) * TAU) * (q + 0.4), Math.sin((k / 28) * TAU) * (q + 0.4), z]; S.pipe(p(i, 5.8), p(i, 6.85), 0.035, '#e3b23c', 4); S.pipe(p(i, 6.85), p(i + 1, 6.85), 0.035, '#e3b23c', 4); } for (const k of [-0.3, 0.3]) S.pipe([k, -q - 0.45, -3], [k, -q - 0.45, 6.8], 0.04, '#8d979c', 5); for (let h = -1; h < 6.4; h += 0.4) S.pipe([-0.3, -q - 0.45, h], [0.3, -q - 0.45, h], 0.025, '#8d979c', 4); }
  // 5. Pump house, its blue pipework, and the two mains running down to the town.
  S.stand(-50, 6, 0, 7); S.plinth(-8, -6, 8, 6, 0.4); S.box(-8, -6, 8, 6, 0.4, 5, '#f1dcb6', { side: 'ribbon', floor: 4.6, top: null }); S.hip(-8, -6, 8, 6, 5, 2.4, '#5f7f86', 0.9); door(S, 0, -6, DEEP, { w: 2.4, h: 3, z: 0.4 });
  for (const y of [-3, 3]) { S.stand(-61, 6 + y, 0, 2); S.pipe([5, 0, 1.2], [2.4, 0, 1.2], 0.42, BLUE, 14); S.round(2.2, 0, 0.7, 0.7, 0.4, 2.0, DEEP, { n: 16, lid: DEEP, foot: false }); S.pipe([2.2, 0, 1.2], [-3, 0, 1.2], 0.42, BLUE, 14); for (const x of [3.6, 0.6, -1.4]) S.pipe([x, 0, 1.2], [x + 0.16, 0, 1.2], 0.6, DEEP, 14); S.pipe([-0.4, 0, 1.2], [-0.4, 0, 2.5], 0.12, '#8d979c', 8); S.round(-0.4, 0, 0.42, 0.42, 2.45, 2.55, '#c8102e', { n: 14, lid: '#c8102e', foot: false }); }
  for (const k of [-3, 3]) { const line = [[-64, 6 + k], [-72, 5 + k], [-80, 4 + k], [-88, 2.5 + k], [-96, 1 + k], [-104, -1 + k], [-112, -3 + k], [-120, -5 + k], [-128, -7 + k], [-138, -10 + k]]; S.hose(line, 0.42, 1.0, BLUE, 12); for (const [u, v] of line) { S.stand(u, v, 0, 0); S.box(-0.35, -0.75, 0.35, 0.75, -1.5, 0.75, '#cfcabd', N8); } }
  // 6. Offices and laboratory, the store, the filling point for water lorries.
  S.stand(2, 2, 0, 8); gallery(S, 32.4, 8, 2, { wall: '#d6e6e4', roof: '#4f7f94', solar: true }); S.sign('Laboratwa', -4, -6.55, 4, -6.55, 3.05, 3.65, { bg: DEEP });
  S.stand(72, -34, 0, 5); S.plinth(-6, -4, 6, 4, 0.4); S.box(-6, -4, 6, 4, 0.4, 3.8, '#f3e2c2', { side: 'rooms', floor: 3.4, top: null }); S.gable(-6, -4, 6, 4, 3.8, 1.6, '#b0503c', { over: 0.8, wall: '#f3e2c2' });
  S.stand(42, -26, 0, 4); for (const x of [-7, 0, 7]) S.pipe([x, 0, -3], [x, 0, 5], 0.16, '#ffffff', 10); S.box(-9, -5, 9, 5, 5, 5.3, '#ffffff', { top: '#dfe6e6' }); S.box(-9.05, -5.05, 9.05, -4.95, 4.85, 5.45, BLUE, N8); S.pipe([-8, 0, 4.6], [8, 0, 4.6], 0.18, BLUE, 10); for (const x of [-3.6, 3.6]) for (const k of [-1, 1]) { S.pipe([x, 0, 4.6], [x, k * 2.7, 4.5], 0.11, BLUE, 8); S.pipe([x, k * 2.7, 4.5], [x, k * 2.7, 3.3], 0.11, BLUE, 8); }
  for (const [u, v, a, c] of [[43.5, -28.7, 0, BLUE], [40.5, -23.3, Math.PI, '#5fb3c4'], [28, -27, Math.PI / 2, BLUE]]) { S.stand(u, v, a, 0); tanker(S, c); }
  for (let i = 0; i < 7; i++) if (i !== 3) S.car(-14 + i * 3, -13.6, Math.PI / 2, r.pick(CARS));
  // Panels on the southern slope.
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) { S.stand(34 + i * 11, -52 - j * 7, 0, 4); for (const x of [-4, 0, 4]) S.pipe([x, 0.4, -4], [x, 0.4, 1.6], 0.08, '#aeb6ba', 5); S.quad('panel', [[-5, -1.9, 0.9], [5, -1.9, 0.9], [5, 1.9, 2.3], [-5, 1.9, 2.3]], '#ffffff', [[0, 0], [3, 0], [3, 2], [0, 2]]); S.foot([[-5, -1.9], [5, -1.9], [5, 1.9], [-5, 1.9]], 2.2); S.block([[-5, -1.9], [5, -1.9], [5, 1.9], [-5, 1.9]], 0, 2.3); }
  const gate = (u, v) => Math.hypot(u - 88, v + 14) < 6 || Math.abs(u + 76) < 4 && Math.abs(v - 4) < 9;
  fence(S, [[88, -74], [88, 62], [-20, 62], [-76, 40], [-76, -56], [24, -74], [88, -74]], { h: 1.9, c: '#c9cfce', open: gate });
  S.stand(88, -14, Math.PI / 2, 2); for (const x of [-5.6, 5.6]) S.box(x - 0.45, -0.45, x + 0.45, 0.45, -4, 3.4, DEEP, { top: '#ffffff' }); S.stand(89, -2.4, -Math.PI / 2, 1); S.box(-4.5, -0.2, 4.5, 0.2, -3, 2.2, W, { top: '#e9e2d2' }); S.sign('Dlo pwòp', 4.2, 0.24, -4.2, 0.24, 0.9, 2.0, { bg: DEEP }); S.sign('Dlo pwòp', -4.2, -0.24, 4.2, -0.24, 0.9, 2.0, { bg: DEEP });
  // Dry-hill plants: cactus, agave, a few hardy trees; a small green garden by the offices.
  const works = (u, v) => u > -80 && u < 92 && v > -78 && v < 66;
  for (let i = 0; i < 300; i++) { const u = r.in(-150, 140), v = r.in(-118, 118); if (works(u, v) || (u < -60 && Math.abs(v - 2) < 14) || (u > 80 && Math.abs(v + 14) < 9) || (u > 60 && v > 40 && Math.abs(v - 0.7 * u - 4) < 8)) continue; const q = r(); q < 0.3 ? S.prop('cactus', u, v, r() * TAU, r.in(0.7, 1.25)) : q < 0.72 ? S.prop('agave', u, v, r() * TAU, r.in(0.8, 1.6)) : S.tree(u, v, r.in(0.35, 0.8)); }
  for (const [u, v] of [[-20, -10], [23, -9], [24, 10], [-22, 14], [-62, 26], [-66, -14], [80, 30], [-30, 54], [-52, 34], [36, 56]]) S.tree(u, v, r.in(0.7, 1.05)); for (const u of [-15, 19]) S.palms.push([u, -7.5, 0.9]);
  for (const u of [-13, -8, -3, 7, 12, 17]) S.prop('bush', u, -8.2, u, 0.8); for (const [u, v, a] of [[-18, -4, Math.PI / 2], [22, 0, -Math.PI / 2]]) S.prop('bench', u, v, a); for (const [u, v, a] of [[-24, -9.4, -Math.PI / 2], [27, -11.0, -Math.PI / 2], [-20, 16, 0], [36, 12, Math.PI], [80, -20, Math.PI / 2], [-40, -3.6, -Math.PI / 2], [61, -20, Math.PI]]) S.prop('lamp', u, v, a);
  for (const [c, ...p] of [['#e8b83a', [-20, 18], [34, 18]], ['#2f6fb0', [34, 31.5], [-14, 31.5]], ['#ffffff', [2, -9], [40, -14], [56, -9.6]], ['#e8b83a', [-44, -4], [-20, -12], [0, -10]], ['#2f6fb0', [-14, 44.5], [34, 44.5]]]) S.staff(c, ...p); for (const [u, v, a, c] of [[46, -31, 1.4, '#e8b83a'], [38, -21, -1, '#2f6fb0'], [51, -9, 1.2, '#ffffff'], [52, -9.8, 3.5, '#5fb3c4'], [-46, -4, 1.3, '#e8b83a'], [48, 40, 0.6, '#ffffff'], [47.2, 41, 5.4, '#e07b4a'], [-6, -9, 2, '#ffffff']]) S.staff(c, [u, v, a]);
  const M = materials();
  const painted = S.paint('m3d-drink-ground', [-148, -112, 134, 116], 3.4, 16, (g) => {
    lawn(g, r, -148, -112, 134, 116, '#877c54', DRY); speckle(g, r, -148, -112, 134, 116, 900, ['#a99c72', '#6c6240', '#b8ab82'], 3);
    // The works stand on graded, paler ground with a ragged edge.
    const blot = (u, v, z, c, a) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.ellipse(u, v, z, z * r.in(0.5, 0.9), r() * 3, 0, TAU); g.fill(); g.globalAlpha = 1; };
    g.fillStyle = '#b3a57f'; g.beginPath(); [[-76, -56], [24, -74], [88, -74], [88, 62], [-20, 62], [-76, 40]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.fill(); [[-76, -56, 24, -74], [24, -74, 88, -74], [88, -74, 88, 62], [88, 62, -20, 62], [-20, 62, -76, 40], [-76, 40, -76, -56]].forEach(([a, b, c, d]) => { for (let i = 0; i < 46; i++) { const t = r(); blot(a + (c - a) * t + r.in(-3, 3), b + (d - b) * t + r.in(-3, 3), r.in(1, 4.4), r.pick(['#b3a57f', '#877c54', '#a4966c']), r.in(0.3, 0.8)); } }); speckle(g, r, -74, -60, 86, 60, 1500, ['#978a65', '#cdbf98', '#8d8160'], 1.6);
    const road = (l, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); l.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); g.lineCap = 'butt'; };
    const A = [[134, -2], [112, -10], [88, -14], [60, -15], [-22, -15.5], [-42, -8], [-58, -6]], B = [[56, -15], [56, -34], [28, -34], [26, -16]]; for (const l of [A, B]) road(l, 9, '#c6bb9c'); for (const l of [A, B]) road(l, 7, '#5a5c5f'); R(g, '#5a5c5f', 30, -31, 55, -20.5); R(g, '#5a5c5f', -17, -18, 8, -10.8); for (let i = 0; i <= 7; i++) dash(g, -15.5 + i * 3, -16, -15.5 + i * 3, -11, 0.12, 0); road(A.slice(0, 5), 0.18, 'rgba(233,230,218,0.8)');
    R(g, '#cfc6b2', -16, 18, 36, 57.5); R(g, '#cfc6b2', 30, -9.5, 86, 18); g.fillStyle = '#cfc6b2'; g.beginPath(); g.arc(60, 48, 12, 0, TAU); g.fill(); lawn(g, r, -18, -10, 22, -6, '#5a7238'); R(g, '#cfc6b2', -1, -11, 5, -5.8); lawn(g, r, -18, 8.5, 22, 15, '#5a7238'); g.fillStyle = '#cfc6b2'; for (const [u, v] of [[-34, -34], [6, -46]]) { g.beginPath(); g.arc(u, v, 18.6, 0, TAU); g.fill(); } R(g, '#cfc6b2', -60, -2, -40, 14); road([[-64, 6], [-96, 1], [-138, -10]], 11, 'rgba(176,162,124,0.7)');
  });
  S.start = [82, -15, 2.95]; S.edge = [-140, -106, 128, 110];
  await painted;
  return S.finish({ move: (t) => { M.falls.map.offset.y = (t * 0.55) % 1; } });
}

// ---------------------------------------------------------------------------
// Research and training campus in the rice fields. v = away from the farm road.
// ---------------------------------------------------------------------------
async function campus({ brg }, ctx, K) {
  const S = new Place(ctx, K, brg), r = (S.r = dice(71)), W = '#f6f1e6'; S.r2 = dice(72); S.wild = '#56672f';
  // Lecture blocks with open galleries, two on each side of the green.
  for (const [u, rot, c] of [[-47, Math.PI / 2, 0], [47, -Math.PI / 2, 1]]) for (const [i, v] of [52, 101].entries()) { S.stand(u, v, rot, 9); gallery(S, 39.6, 9, 2, { wall: [['#f1c79b', '#f3e2c2'], ['#f3e2c2', '#e9b48c']][c][i], roof: '#b0503c', solar: u > 0 }); }
  covered(S, [-41, 73], [-41, 81], 2.6); covered(S, [41, 73], [41, 81], 2.6);
  // The library at the head of the green: a glass drum under a wide round roof.
  S.stand(0, 152, 0, 10); S.round(0, 0, 21, 21, -4, 0.7, '#cfc8b8', { n: 56, lid: '#ddd2bd', foot: false }); S.round(0, 0, 14.5, 14.5, 0.7, 8.6, '#ffffff', { n: 52, mat: 'curtain', turns: 6.4 }); S.round(0, 0, 14.8, 14.8, 4.4, 5.0, '#b0503c', { n: 52, foot: false, dark: 1 }); for (let i = 0; i < 26; i++) { const a = ((i + 0.5) / 26) * TAU, c = Math.cos(a), k = Math.sin(a); S.pipe([c * 19.2, k * 19.2, 0.6], [c * 19.2, k * 19.2, 8.4], 0.16, '#ffffff', 10); S.quad('plain', [[c * 15.2 - k * 0.5, k * 15.2 + c * 0.5, 0.7], [c * 16.4 + k * 0.1, k * 16.4 - c * 0.1, 0.7], [c * 16.4 + k * 0.1, k * 16.4 - c * 0.1, 8.5], [c * 15.2 - k * 0.5, k * 15.2 + c * 0.5, 8.5]], i % 2 ? '#c08a55' : '#a9743f'); }
  S.round(0, 0, 21.5, 21.5, 8.4, 9.0, '#ffffff', { n: 56, dark: 1 }); S.round(0, 0, 21.5, 0.1, 8.4, 8.4, '#e9dcc4', { n: 56, foot: false, dark: 1 }); S.round(0, 0, 21.5, 7, 9.0, 11.6, '#c98a62', { n: 56, mat: 'ribs', turns: 48, dark: 1, foot: false }); S.round(0, 0, 7, 7, 11.5, 13.4, '#ffffff', { n: 32, mat: 'curtain', turns: 3, foot: false }); S.round(0, 0, 8.2, 0.1, 13.4, 15.2, '#c98a62', { n: 32, mat: 'ribs', turns: 20, dark: 1, foot: false });
  stairs(S, -6, 6, -20.4, 0.7, 0.8, 8); S.sign('Bibliyotèk', -5.5, -21.62, 5.5, -21.62, 8.5, 9.7, { bg: '#f6f1e6', ink: '#8c3f2a' }); S.box(-1.9, -14.75, 1.9, -14.4, 0.7, 3.6, '#ffffff', N8); S.box(-1.7, -14.85, 1.7, -14.5, 0.7, 3.4, '#54707d', { ...N8, side: 'glass' });
  // Laboratories: two floors, saw-tooth roof that brings in north light, green shades.
  for (const [i, v] of [38, 74].entries()) { S.stand(104, v, -Math.PI / 2, 9); const X = 15, Y = 9; S.plinth(-X, -Y, X, Y, 0.5); S.box(-X, -Y, X, Y, 0.5, 7.7, W, { side: 'ribbon', floor: 3.6, top: null }); for (let k = 0; k < 6; k++) { const x = -X + k * 5; S.quad('panel', [[x, -Y - 0.4, 7.7], [x + 5, -Y - 0.4, 9.7], [x + 5, Y + 0.4, 9.7], [x, Y + 0.4, 7.7]], '#ffffff', [[0, 0], [2, 0], [2, 5], [0, 5]]); S.quad('curtain', [[x + 5, -Y, 7.7], [x + 5, Y, 7.7], [x + 5, Y, 9.65], [x + 5, -Y, 9.65]], '#ffffff', [[0, 0], [1.4, 0], [1.4, 0.5], [0, 0.5]]); for (const y of [-Y, Y]) S.quad('plain', [[x, y, 7.7], [x + 5, y, 7.7], [x + 5, y, 9.65]], W); } for (let f = 0; f < 2; f++) { S.box(-X, -Y - 1.2, X, -Y, 0.5 + f * 3.6 + 3.3, 0.5 + f * 3.6 + 3.45, '#ffffff', N8); for (let x = -X + 0.6; x < X; x += 1.2) if (r() < 0.6) S.box(x - 0.05, -Y - 1.1, x + 0.05, -Y - 0.1, 0.5 + f * 3.6, 0.5 + f * 3.6 + 3.3, r.pick(['#5c8c43', '#7ba648', '#ffffff']), { ...N8, top: null }); } S.foot([[-X, -Y], [X, -Y], [X, Y], [-X, Y]], 9); if (!i) S.sign('Laboratwa', -5, -Y - 1.26, 5, -Y - 1.26, 6.9, 8.1, { bg: '#3f6e3a' }); door(S, 0, -Y, '#3f6e3a', { w: 2, h: 2.7, z: 0.5, step: 0 }); stairs(S, -3, 3, -Y, 0.5, 1.4, 8); }
  covered(S, [54.5, 56], [92, 56], 3);
  // Greenhouses, the trial plots, a tractor.
  for (let i = 0; i < 5; i++) greenhouse(S, 72 + i * 13, 142, 26);
  // Homes for students, the round thatched places to sit and eat, the court.
  for (const [i, v] of [62, 98].entries()) { S.seat(-104, v, i ? Math.PI : 0, 19.8, 5.5); flats(S, 39.6, 11, 3, ['#a6cfc3', '#f5d77f'][i], r, false); }
  for (const [u, v] of [[-19, 14], [19, 14]]) { S.stand(u, v, 0, 4); S.round(0, 0, 6.4, 6.4, -2, 0.3, '#cfc8b8', { n: 28, lid: '#ddd2bd', foot: false }); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; S.pipe([Math.cos(a) * 5.6, Math.sin(a) * 5.6, 0.2], [Math.cos(a) * 5.6, Math.sin(a) * 5.6, 3.1], 0.12, '#7a5b38', 7); } S.round(0, 0, 7.3, 0.2, 2.7, 7.0, '#b59a62', { n: 28, mat: 'ribs', turns: 40, dark: 1 }); S.round(0, 0, 7.3, 6.6, 2.7, 2.45, '#8f7748', { n: 28, foot: false }); S.round(0, 0, 0.9, 0.1, 6.6, 7.5, '#8f7748', { n: 12, foot: false }); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.6; S.round(Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0.6, 0.6, 1.0, 1.06, '#a9743f', { n: 14, lid: '#b98352', foot: false }); S.pipe([Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0.2], [Math.cos(a) * 3.2, Math.sin(a) * 3.2, 1.0], 0.06, '#7a5b38', 6); if (S.walk) for (let k = 0; k < 4; k++) { const b = (k / 4) * TAU; S.round(Math.cos(a) * 3.2 + Math.cos(b) * 1.05, Math.sin(a) * 3.2 + Math.sin(b) * 1.05, 0.2, 0.2, 0.3, 0.76, '#a9743f', { n: 9, lid: '#b98352', foot: false }); } } }
  for (const s of [-1, 1]) { S.stand(-104 + s * 13.4, 16, s > 0 ? Math.PI : 0); S.pipe([-0.6, 0, 0], [-0.6, 0, 3.2], 0.09, '#4a555c', 8); S.pipe([-0.6, 0, 3.2], [0.5, 0, 3.5], 0.07, '#4a555c', 6); S.box(0.5, -0.9, 0.56, 0.9, 2.9, 4.0, '#ffffff', N8); S.box(0.57, -0.3, 0.6, 0.3, 3.1, 3.6, '#c8102e', N8); for (let i = 0; i < 12; i++) { const p = (k) => [0.85 + Math.cos((k / 12) * TAU) * 0.23, Math.sin((k / 12) * TAU) * 0.23, 3.05]; S.pipe(p(i), p(i + 1), 0.018, '#e8602c', 4); } }
  // The gate, the solar parking, water tower.
  S.stand(0, -30, 0, 2); for (const x of [-9, 9]) { S.box(x - 0.9, -0.7, x + 0.9, 0.7, -3, 6.2, '#b0503c', { top: '#e9e2d2' }); S.box(x - 1.1, -0.9, x + 1.1, 0.9, 6.2, 6.5, '#e9e2d2', N8); } S.box(-8.2, -0.25, 8.2, 0.25, 5.0, 6.1, '#f6f1e6', N8); S.sign('Kanpis Agrikòl', -7.6, -0.3, 7.6, -0.3, 5.05, 6.05, { bg: '#f6f1e6', ink: '#3f6e3a' }); S.sign('Kanpis Agrikòl', 7.6, 0.3, -7.6, 0.3, 5.05, 6.05, { bg: '#f6f1e6', ink: '#3f6e3a' });
  carport(S, 62, -14, 0, 18, r, 0.7); S.stand(132, 8, 0, 3); for (const [x, y] of [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.6], [-2.6, 2.6]]) S.pipe([x, y, -2], [x * 0.75, y * 0.75, 12], 0.2, '#e9ecec', 8); for (const h of [4, 8]) for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { const q = 2.6 * (1 - h / 48); S.pipe([a[0] * q, a[1] * q, h], [b[0] * q, b[1] * q, h], 0.07, '#e9ecec', 5); } S.round(0, 0, 0.4, 3.7, 10.8, 12.4, '#dfe3e0', { n: 24, dark: 1, foot: false }); S.round(0, 0, 3.7, 3.7, 12.4, 16, W, { n: 24, dark: 1 }); S.round(0, 0, 3.74, 3.74, 13.6, 14.6, '#3f6e3a', { n: 24, foot: false, dark: 1 }); S.round(0, 0, 4, 0.2, 16, 17.6, '#b0503c', { n: 24, mat: 'ribs', dark: 1 });
  fence(S, [[9, -31], [146, -31], [146, 232], [-146, 232], [-146, -31], [-9, -31]], { h: 1.3, c: '#e9e4d6', open: () => false });
  // Trial plots: rows of different crops, plantains, a weather mast.
  const plots = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) plots.push([-142 + i * 20, 126 + j * 26, (i * 3 + j) % 6]);
  for (const [u, v, k] of plots) { if (k === 1) for (let x = 2; x < 17; x += 3) for (let y = 2; y < 23; y += 3.2) S.prop('banana', u + x + r.in(-0.4, 0.4), v + y, r() * TAU, r.in(0.85, 1.25)); if (k === 3) for (let x = 1.4; x < 17; x += 2.1) for (let y = 1.4; y < 23; y += S.walk ? 1.1 : 1.6) S.prop('corn', u + x, v + y, 0.1 * r(), r.in(0.85, 1.05)); if (k === 5) for (let x = 2.5; x < 17; x += 4) for (let y = 2.5; y < 23; y += 4) S.tree(u + x, v + y, 0.42); S.stand(u + 8.8, v - 0.9); S.box(-0.03, -0.03, 0.03, 0.03, 0, 1, '#a9743f', N8); S.sign(`${'ABCD'[(u + 142) / 20]}${(v - 126) / 26 + 1}`, -0.45, -0.05, 0.45, -0.05, 0.75, 1.15, { bg: '#f6f1e6', ink: '#3f6e3a' }); }
  S.stand(-58, 150); S.pipe([0, 0, 0], [0, 0, 9], 0.06, '#e9ecec', 6); S.pipe([-0.9, 0, 8.6], [0.9, 0, 8.6], 0.03, '#e9ecec', 5); for (const x of [-0.9, 0.9]) S.round(x, 0, 0.12, 0.12, 8.6, 8.8, '#4a5358', { n: 8, lid: '#4a5358', foot: false }); S.quad('panel', [[-0.4, -0.3, 3], [0.4, -0.3, 3], [0.4, 0.3, 3.5], [-0.4, 0.3, 3.5]], '#ffffff', [[0, 0], [0.5, 0], [0.5, 1], [0, 1]]);
  // Trees: a few great old ones on the green, rows along the paths and the edge.
  for (const [u, v, s] of [[-15, 46, 2.0], [16, 66, 2.3], [-14, 92, 2.1], [15, 110, 1.8], [-24, 118, 1.3], [24, 40, 1.3]]) S.tree(u, v, s);
  for (let u = -140; u <= 140; u += 11) { if (Math.abs(u) > 14) S.tree(u, -25.5 + r.in(-1, 1), r.in(0.7, 1.1)); S.tree(u, 228 + r.in(-1, 1), r.in(0.8, 1.3)); } for (let v = -14; v < 224; v += 12) { S.tree(141 + r.in(-1, 1), v, r.in(0.8, 1.3)); if (v < 116) S.tree(-141 + r.in(-1, 1), v, r.in(0.8, 1.2)); }
  for (let i = 0; i < 46; i++) { const u = r.in(66, 134), v = r.in(178, 222); S.tree(u, v, r.in(0.5, 0.8)); } for (const [u, v] of [[-74, 34], [-74, 80], [-80, 112], [-124, 40], [-70, 8], [70, 22], [128, 96], [78, 100], [-30, 178], [30, 178], [-14, 188], [16, 190], [-52, 128], [50, 130]]) S.tree(u, v, r.in(0.9, 1.4));
  for (let v = -2; v < 22; v += 8) for (const s of [-1, 1]) S.palms.push([s * 8.4, v, r.in(0.9, 1.1)]); for (const a of [-0.9, -0.5, 0.5, 0.9]) S.palms.push([Math.sin(a) * 26, 152 - Math.cos(a) * 26, 0.95]);
  for (const v of [40, 62, 84, 106]) for (const s of [-1, 1]) { S.prop('bench', s * 31, v, (s * Math.PI) / 2); S.prop('lamp', s * 32.6, v + 10, s < 0 ? 0 : Math.PI); } for (const s of [-1, 1]) { S.prop('planter', s * 8, 128); S.prop('lamp', s * 8.4, 2, s < 0 ? 0 : Math.PI); S.prop('bin', s * 31, 73); } for (let u = 12; u < 24; u += 1.1) S.prop('moto', u, -20.4, Math.PI / 2); for (let v = 34; v < 118; v += 5) for (const s of [-1, 1]) if (Math.abs(v - 77) > 5) S.prop('bush', s * 37.2, v, v, 0.75);
  // Students and staff.
  for (const p of [[[0, -26], [0, 32], [0, 122]], [[-33, 34], [-33, 120]], [[33, 118], [33, 36]], [[-32, 36], [32, 120]], [[32, 36], [-32, 120]], [[-34, 77], [34, 77]], [[-80, 40], [-60, 28], [-12, 28]], [[60, 56], [90, 56]], [[-6, 124], [0, 128], [6, 126]], [[56, 57], [92, 57]]]) { S.person(...p); S.person(...p.map(([a, b]) => [a + 0.8, b + 0.6])); S.person(...[...p].reverse().map(([a, b]) => [a - 0.9, b - 0.5])); }
  for (let i = 0; i < 24; i++) { const u = r.in(-26, 26), v = r.in(38, 118), a = r() * TAU; S.person([u, v, a]); if (r() < 0.7) S.person([u + Math.cos(a), v + Math.sin(a), a + Math.PI]); } for (let i = 0; i < 7; i++) S.person([-104 + r.in(-11, 11), 16 + r.in(-6, 6)], [-104 + r.in(-11, 11), 16 + r.in(-6, 6)], [-104 + r.in(-11, 11), 16 + r.in(-6, 6)]);
  for (const [u, v, a] of [[-60, 140, 1], [-59, 141, 4], [-103, 150.6, 2], [-83, 176.8, 0], [67, 112, 1.6], [92, 113, 1.6]]) S.staff('#ffffff', [u, v, a]); S.staff('#ffffff', [-62.5, 124], [-62.5, 222]);
  const bus = S.walk || !matchMedia('(max-width: 760px)').matches; if (bus) S.model('city-bus', -24, -7.4, Math.PI / 2);
  S.stand(-24, -4.4, 0, 1); S.box(-4, 1.0, 4, 1.1, 0, 2.4, '#7fa09a', { ...N8, side: 'glass' }); S.box(-4.3, -0.7, 4.3, 1.4, 2.4, 2.55, '#3f6e3a', N8); for (const x of [-4, 4]) S.pipe([x, 1.05, 0], [x, 1.05, 2.4], 0.06, '#e9ecec', 6); S.prop('bench', -24, -4.0, Math.PI);
  const tractor = mover(S, (s) => { const c = '#c8102e'; s.box(0.1, -0.42, 1.75, 0.42, 0.85, 1.5, c, N8); s.box(1.75, -0.36, 1.82, 0.36, 0.9, 1.42, '#26313a', N8); s.box(-1.0, -0.62, 0.1, 0.62, 0.75, 1.1, c, N8); s.box(-0.95, -0.6, 0.05, 0.6, 1.1, 2.3, '#3b4f59', { ...N8, side: 'glass', top: c }); s.box(-1.05, -0.72, 0.15, 0.72, 2.3, 2.4, c, N8); s.pipe([1.2, 0.3, 1.5], [1.2, 0.3, 2.4], 0.05, '#33393d', 6); for (const [x, q, w] of [[-0.7, 0.78, 0.34], [1.35, 0.46, 0.2]]) for (const k of [-1, 1]) { const y = k * 0.86; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, b = ((i + 1) / 16) * TAU, p = (t, z, f) => [x + Math.cos(t) * z, y + f, q + Math.sin(t) * z]; s.quad('plain', [p(a, q, -w / 2), p(b, q, -w / 2), p(b, q, w / 2), p(a, q, w / 2)], i % 2 ? '#1a1b1d' : '#292b2e'); for (const f of [-w / 2, w / 2]) { s.quad('plain', [p(a, q, f), p(b, q, f), p(b, q * 0.6, f), p(a, q * 0.6, f)], '#202123'); s.quad('plain', [p(a, q * 0.6, f), p(b, q * 0.6, f), [x, y + f, q]], '#e3b23c'); } } } s.box(-2.3, -1.3, -1.1, 1.3, 0.35, 0.6, '#3f6e3a', N8); }, [4.6, 2.6]);
  const tour = S.route([[-61, 122], [-61, 229], [-61, 122.5]]);
  const painted = S.paint('m3d-campus-ground', [-150, -38, 150, 238], matchMedia('(max-width: 760px)').matches ? 2.6 : 3, 10, (g) => {
    lawn(g, r, -150, -38, 150, 238, '#52652f'); const path = (l, w, c = '#d9cba9') => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); l.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); };
    // Drive, parking, bus lane, square.
    R(g, '#cbc3b2', -46, -24, 96, -4); R(g, '#565a5d', -44, -22.4, 94, -5.6); R(g, '#565a5d', -5, -38, 5, -20); dash(g, 0, -38, 0, -23, 0.16); for (let i = 0; i <= 18; i++) dash(g, 36.8 + i * 2.8, -19.4, 36.8 + i * 2.8, -8.6, 0.12, 0); dash(g, -42, -14, 32, -14, 0.16);
    R(g, '#d8c7a6', -34, -4, 34, 32); g.strokeStyle = 'rgba(160,120,80,0.35)'; g.lineWidth = 0.18; for (let i = -34; i <= 34; i += 3.4) { g.beginPath(); g.moveTo(i, -4); g.lineTo(i, 32); g.stroke(); } for (let i = -4; i <= 32; i += 3.6) { g.beginPath(); g.moveTo(-34, i); g.lineTo(34, i); g.stroke(); } for (let i = 0; i < 9; i++) R(g, '#e4e1d6', -4.6 + i * 1.05, -8.4, -4.05 + i * 1.05, -5.6);
    R(g, '#d9cba9', -39.5, 30, 39.5, 126); lawn(g, r, -35.4, 34, 35.4, 122, '#476b2e'); path([[0, 32], [0, 126]], 4); path([[-35, 34], [35, 122]], 2.2); path([[35, 34], [-35, 122]], 2.2); path([[-36, 78], [36, 78]], 3); g.fillStyle = '#d9cba9'; g.beginPath(); g.arc(0, 78, 8, 0, TAU); g.fill(); g.fillStyle = '#c26a4a'; g.beginPath(); g.arc(0, 78, 3.2, 0, TAU); g.fill(); g.beginPath(); g.fillStyle = '#d9cba9'; g.arc(0, 152, 27, 0, TAU); g.fill();
    path([[54, 56], [92, 56]], 4); path([[92, 20], [92, 112], [140, 112]], 3.4); path([[-54, 30], [-78, 42], [-128, 42]], 3); path([[-78, 42], [-78, 118]], 3); path([[-34, 28], [-54, 30]], 3); path([[-84, 80], [-126, 80]], 2.4); R(g, '#b7ab8c', 65, 113, 131, 171);
    // The court.
    R(g, '#b7654a', -120, 6, -88, 26); R(g, '#3f7f86', -118, 8, -90, 24); g.strokeStyle = '#f2efe4'; g.lineWidth = 0.12; g.strokeRect(-117.5, 8.5, 27, 15); g.beginPath(); g.moveTo(-104, 8.5); g.lineTo(-104, 23.5); g.stroke(); g.beginPath(); g.arc(-104, 16, 1.9, 0, TAU); g.stroke(); for (const [x, s] of [[-117.5, 1], [-90.5, -1]]) { g.strokeRect(Math.min(x, x + s * 5.8), 13.6, 5.8, 4.8); g.beginPath(); g.arc(x + s * 1.5, 16, 6.4, s > 0 ? -1.45 : Math.PI - 1.45, s > 0 ? 1.45 : Math.PI + 1.45); g.stroke(); }
    // Plots.
    R(g, '#a8946a', -145, 122, -56, 230); for (const [u, v, k] of plots) { const [soil, a, b] = [['#4d7f86', '#7fae4e', '#93bf5c'], ['#6d5638', '#5f8a3a', '#6f9a44'], ['#7a5f42', '#46743a', '#5c8c43'], ['#77603f', '#6a5233', '#8a7048'], ['#5b8f97', '#89b557', '#a3c868'], ['#6f5a3c', '#7c6746', '#5f4b30']][k]; R(g, soil, u, v, u + 17.6, v + 23.4); speckle(g, r, u, v, u + 17.6, v + 23.4, 40, ['#574229', '#9a8059'], 1); for (let y = v + 0.7; y < v + 23; y += k === 0 || k === 4 ? 0.7 : 1.4) dash(g, u + 0.6, y, u + 17, y, k === 0 || k === 4 ? 0.3 : 0.75, 0.5 + r() * 0.3, 0.22, r() < 0.5 ? a : b); }
    R(g, '#6d5638', 62, 176, 138, 224); speckle(g, r, 62, 176, 138, 224, 220, ['#574229', '#8a7048', '#5f7a3a'], 1.4);
  });
  S.start = [0, -8, Math.PI / 2]; S.edge = [-145, -29, 145, 231];
  await painted;
  return S.finish({ move: (t) => { const [u, v, a] = tour(Math.abs(((t * 1.6) % 210) - 105) + 3); tractor(u, v, S.ground(u, v) + 0.03, ((t * 1.6) % 210) < 105 ? -Math.PI / 2 : Math.PI / 2); } });
}

// For the tour's film (film3d.js): the trees and painted country around the places that have none of their own.
// ---------------------------------------------------------------------------
// Airport (user's yes to the shape: 2026-12-23). A typical example, not a design.
// A Haitian look: one wide flared roof in clay red with a white fretwork edge, steep gingerbread gables over the doors,
// open two-storey galleries, a glass hall behind, covered walkways to the planes. Tower, hangars, cargo, fire station.
// Everything is laid out from the runway's line: u along it (0 = its middle), v away from it (0 = its centre line).
// To move the airport: change the runway in data/airports.geojson. `side`: which side of the runway (-1 = left when
// looking from its first point to its second), `mid`: where along it the terminal stands, `v`: how far from it.
// ---------------------------------------------------------------------------
export const AIR = { side: -1, mid: 300, v: 305, half: 430, back: 205, taxi: 150, gates: [-66, -22, 22, 66], plane: -58.8 };
const soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// An airliner of our own, 37.6 m long: round smooth body with windows, doors and a painted tail, swept wings with
// tips turned up, engines with fans, wheels. Points along +x, stands on the ground at 0.
const LIVERY = [['#14407e', '#c8102e'], ['#c8102e', '#14407e'], ['#0f7a78', '#f2b632']];
export function airliner(k = 0) {
  const id = `plane${k}`;
  if (!shapes.has(id)) {
    const [A, B] = LIVERY[k], CH = 3.75;
    const body = { p: [], t: [], ix: [] }, rest = { p: [], c: [], ix: [] };
    const X = [[18.8, 0.04, -0.5], [18.62, 0.36, -0.48], [18.2, 0.72, -0.42], [17.4, 1.12, -0.31], [16.4, 1.46, -0.19], [15.2, 1.74, -0.08], [13.8, 1.92, -0.01], [12.2, 1.98, 0], [6, 1.98, 0], [0, 1.98, 0], [-7.5, 1.98, 0], [-10, 1.9, 0.1], [-12.5, 1.62, 0.36], [-14.8, 1.22, 0.72], [-16.8, 0.8, 1.02], [-18.2, 0.44, 1.22], [-18.8, 0.14, 1.3]], N = 28;
    // Around from the belly up the left side, over the top and down the right side; the picture has one half for each side.
    X.forEach(([x, q, dh], j) => { for (let i = 0; i <= N + 1; i++) { const right = i > N / 2, n = right ? i - 1 : i, a = -Math.PI / 2 - (n / N) * TAU, h = (1 - Math.sin(a)) / 2; body.p.push(x, CH + dh + Math.sin(a) * q * 1.04, Math.cos(a) * q); body.t.push(right ? 0.5 + (0.5 * (x + 18.8)) / 37.6 : 0.5 - (0.5 * (x + 18.8)) / 37.6, 1 - (Math.acos(clamp(Math.sin(a), -1, 1)) / Math.PI)); if (j && i && i !== N / 2 + 1) { const o = (N + 2) * j + i, w = N + 2; body.ix.push(o, o - 1, o - w - 1, o, o - w - 1, o - w); } } });
    const put = (pts, col) => { const f = rest.p.length / 3, c = rgb(col); for (const q of pts) { rest.p.push(...q); rest.c.push(...c); } return f; };
    const quad = (pts, col) => { const f = put(pts, col); rest.ix.push(f, f + 1, f + 2, f, f + 2, f + 3); };
    // Wings from sections: [span, front edge x, chord, height, thickness]; `up`: sections stacked upwards (fin).
    const wing = (sec, col, side, up) => { const M = 9, prof = (t) => 0.62 * (Math.sqrt(t) * 1.5 - 0.65 * t - 0.85 * t * t), rows = sec.map(([y, x, c, h, th], j) => { const l = []; for (let i = 0; i < 2 * M; i++) { const top = i < M, t = top ? i / (M - 1) : 1 - (i - M) / (M - 1), z = (top ? 1 : -0.55) * Math.max(0, prof(t)) * th; l.push(up ? [x - t * c, y, z * side] : [x - t * c, h + z, -y * side]); } return put(l, typeof col === 'function' ? col(j) : col); }); for (let j = 1; j < rows.length; j++) for (let i = 0; i < 2 * M - 1; i++) { const a = rows[j - 1] + i, b = rows[j] + i; rest.ix.push(a, b, b + 1, a, b + 1, a + 1); } const e = rows.at(-1); for (let i = 1; i < 2 * M - 1; i++) rest.ix.push(e, e + i, e + i + 1); };
    const lathe = (cx, cy, ch, rings, col, n = 22) => { const rows = rings.map(([x, q], j) => put(Array.from({ length: n + 1 }, (_, i) => [cx + x, ch + Math.sin((i / n) * TAU) * q, cy + Math.cos((i / n) * TAU) * q]), typeof col === 'function' ? col(j) : col)); for (let j = 1; j < rows.length; j++) for (let i = 0; i < n; i++) { const a = rows[j - 1] + i, b = rows[j] + i; rest.ix.push(a, b, b + 1, a, b + 1, a + 1); } };
    for (const s of [-1, 1]) {
      wing([[1.2, 4.1, 7.6, 2.75, 0.95], [6.2, 1.3, 4.7, 3.1, 0.6], [16.2, -4.1, 1.75, 3.85, 0.22], [16.8, -4.5, 1.45, 4.0, 0.16]], '#c9cfd3', s);
      wing([[16.8, -4.5, 1.45, 4.0, 0.16], [17.15, -4.9, 1.2, 4.6, 0.13], [17.4, -5.7, 0.7, 6.1, 0.08]], A, s);
      wing([[0.5, -13.3, 4.0, 4.85, 0.42], [6.2, -16.6, 1.5, 5.3, 0.14]], '#d6dbde', s);
      const y = s * 5.75, z = 2.02; lathe(5.6, y, z, [[0, 0.9], [-0.05, 1.05], [-0.45, 1.13]], '#e4e8ea'); lathe(5.6, y, z, [[-0.45, 1.13], [-1.6, 1.17], [-2.9, 1.06], [-3.7, 0.88]], A); lathe(5.6, y, z, [[0, 0.9], [-0.9, 0.86], [-0.9, 0.3]], (j) => (j ? '#22262a' : '#aeb5b9')); lathe(5.6, y, z, [[-0.86, 0.3], [-0.55, 0.16], [-0.42, 0.02]], '#dfe3e5', 12); lathe(5.6, y, z, [[-3.4, 0.62], [-4.2, 0.5], [-4.8, 0.05]], '#6f777c', 14);
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, b = a + 0.2, f = (t, q, dx) => [4.78 + dx, z + Math.sin(t) * q, y + Math.cos(t) * q]; quad([f(a, 0.28, 0), f(b, 0.28, 0), f(b + 0.12, 0.84, 0.06), f(a + 0.12, 0.84, -0.04)], '#4b5359'); }
      quad([[4.2, 3.0, y - 0.1], [-0.4, 3.35, y - 0.1], [-0.4, 2.75, y - 0.1], [3.4, 2.75, y - 0.1]], '#c9cfd3'); quad([[4.2, 3.0, y + 0.1], [-0.4, 3.35, y + 0.1], [-0.4, 2.75, y + 0.1], [3.4, 2.75, y + 0.1]], '#c9cfd3');
      quad([[4.2, 3.0, y - 0.1], [4.2, 3.0, y + 0.1], [-0.4, 3.35, y + 0.1], [-0.4, 3.35, y - 0.1]], '#c9cfd3');
    }
    wing([[5.35, -10.3, 7.2, 0, 0.36], [6.2, -11.6, 6.1, 0, 0.34], [9, -13.9, 4.2, 0, 0.26], [11.7, -16.1, 2.3, 0, 0.16]], (j) => (j < 2 ? A : B), 1, true); wing([[5.35, -10.3, 7.2, 0, 0.36], [6.2, -11.6, 6.1, 0, 0.34], [9, -13.9, 4.2, 0, 0.26], [11.7, -16.1, 2.3, 0, 0.16]], (j) => (j < 2 ? A : B), -1, true);
    // Wheels.
    const wheel = (x, y, q, w) => { const n = 14, c = (t, e) => [x + Math.cos(t) * q, q + Math.sin(t) * q, y + e]; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; quad([c(a, -w), c(b, -w), c(b, w), c(a, w)], '#1b1c1e'); for (const e of [-w, w]) { quad([[x, q, y + e], c(a, e), c(b, e), [x, q, y + e]], '#2b2d30'); quad([[x, q, y + e * 1.05], [x + Math.cos(a) * q * 0.5, q + Math.sin(a) * q * 0.5, y + e * 1.05], [x + Math.cos(b) * q * 0.5, q + Math.sin(b) * q * 0.5, y + e * 1.05], [x, q, y + e * 1.05]], '#b9c0c4'); } } };
    const leg = (x, y, top, w) => { for (const [a, b] of [[-w, -w], [w, w]]) { quad([[x + a, 0.4, y - w], [x + b, 0.4, y + w], [x + b, top, y + w], [x + a, top, y - w]], '#d3d8da'); quad([[x - a, 0.4, y - w], [x - b, 0.4, y + w], [x - b, top, y + w], [x - a, top, y - w]], '#d3d8da'); } };
    for (const e of [-0.24, 0.24]) wheel(12.7, e, 0.38, 0.12); leg(12.7, 0, 2.1, 0.09); for (const s of [-1, 1]) { for (const e of [-0.42, 0.42]) wheel(-0.7, s * 3.8 + e, 0.58, 0.2); leg(-0.7, s * 3.8, 2.8, 0.13); }
    const geo = (b) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); if (b.t) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.t, 2)); if (b.c) g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.ix); g.computeVertexNormals(); return g; };
    // The paint: left half of the picture is the left side (nose at its left end), right half the right side.
    const map = picture(2048, 256, (g, W, H) => {
      const half = W / 2, px = half / 37.6;
      for (const right of [0, 1]) {
        g.save(); if (right) { g.translate(half, 0); } g.beginPath(); g.rect(0, 0, half, H); g.clip();
        const x = (m) => (right ? (m + 18.8) * px : (18.8 - m) * px), box = (a, b, y0, y1, c) => { g.fillStyle = c; g.fillRect(Math.min(x(a), x(b)), y0, Math.abs(b - a) * px, y1 - y0); };
        g.fillStyle = '#fbfbf9'; g.fillRect(0, 0, half, H); g.fillStyle = '#c4cbd0'; g.fillRect(0, H * 0.74, half, H);
        const sweep = (c, d) => { g.fillStyle = c; g.beginPath(); g.moveTo(x(-7 + d), H); g.quadraticCurveTo(x(-10.5 + d), H * 0.5, x(-13.5 + d), 0); g.lineTo(x(-19), 0); g.lineTo(x(-19), H); g.fill(); }; sweep(B, 1.1); sweep(A, 0);
        for (let m = -12.6; m < 14; m += 0.53) if (Math.abs(m - 13.2) > 0.9) { box(m - 0.13, m + 0.13, H * 0.36, H * 0.425, '#23303a'); }
        for (const m of [14.1, -14.2]) { g.strokeStyle = '#8b959b'; g.lineWidth = 1.6; g.strokeRect(Math.min(x(m - 0.42), x(m + 0.42)), H * 0.33, 0.84 * px, H * 0.26); } for (const m of [1.2, 2.2]) { g.strokeStyle = '#b4bcc0'; g.lineWidth = 1.2; g.strokeRect(Math.min(x(m - 0.28), x(m + 0.28)), H * 0.34, 0.56 * px, H * 0.17); }
        box(9.5, 7.6, H * 0.66, H * 0.8, '#aeb6bb'); box(-6.4, -8.2, H * 0.66, H * 0.8, '#aeb6bb');
        g.fillStyle = '#1d2830'; g.beginPath(); g.moveTo(x(17.35), H * 0.06); g.lineTo(x(17.6), H * 0.3); g.lineTo(x(16.2), H * 0.36); g.lineTo(x(15.7), H * 0.24); g.lineTo(x(16.3), H * 0.06); g.fill(); g.fillStyle = '#fbfbf9'; for (const m of [16.9, 16.35]) g.fillRect(x(m) - 1, 0, 2, H * 0.36);
        g.fillStyle = A; g.font = '800 50px Archivo, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(x(7.6), H * 0.215); g.scale(1, 0.95); g.fillText('AYITI', 0, 0); g.restore(); g.restore();
      }
    }, { repeat: false, sharp: matchMedia('(max-width: 760px)').matches ? 1 : 2 });
    shapes.set(id, [[geo(body), new THREE.MeshStandardMaterial({ map, roughness: 0.38, side: THREE.DoubleSide })], [geo(rest), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })]]);
  }
  const g = new THREE.Group(); for (const [q, m] of shapes.get(id)) { const o = new THREE.Mesh(q, m); o.frustumCulled = false; g.add(o); }
  return g;
}

// The airport's own level: the runway and the platform as smooth planes just above the bumps of the height map, with
// grass slopes down to the land. `level(u, v)` is the finished ground, `ground` the same with the land around it.
function grading(S, ctx, len) {
  const { mid, v: T, half: HW, back } = AIR, HL = len / 2 + 45, STEP = 10, n = Math.ceil((HL + 60) / STEP), SLOPE = 0.27, DROP = 2.2;
  const raw = (u, v) => ctx.ground(S.en(u, v)), drop = (v) => DROP * soft((v - (T + 19)) / 8);
  let key = null, prof = null;
  const line = () => {
    const now = `${ctx.scale()}/${raw(0, 0).toFixed(2)}`;
    if (now === key) return prof;
    key = now; let p = [];
    for (let i = -n; i <= n; i++) { const u = i * STEP; let m = -1e9; for (let v = -40; v <= 40; v += 10) m = Math.max(m, raw(u, v)); if (Math.abs(u - mid) < HW + 10) for (let v = 50; v <= T + back; v += 10) m = Math.max(m, raw(u, v) + drop(v)); p.push(m); }
    const over = (l, w, f) => l.map((_, i) => f(l.slice(Math.max(0, i - w), i + w + 1)));
    p = over(p, 30, (l) => Math.max(...l)); for (let k = 0; k < 3; k++) p = over(p, 10, (l) => l.reduce((a, b) => a + b, 0) / l.length);
    return (prof = p.map((h) => h + 0.3));
  };
  const along = (u) => { const p = line(), x = clamp(u / STEP + n, 0, 2 * n - 0.001), i = Math.floor(x); return p[i] + (p[i + 1] - p[i]) * (x - i); };
  const gap = (u, v, a, b, c, d) => Math.hypot(Math.max(a - u, 0, u - c), Math.max(b - v, 0, v - d));
  const out = (u, v) => Math.min(gap(u, v, -HL, -38, HL, 38), gap(u, v, mid - HW, 38, mid + HW, T + back));
  const level = (u, v) => along(u) - drop(v) - SLOPE * out(u, v);
  const inv = ([e, q]) => [e * S.U[0] + q * S.U[1], e * S.V[0] + q * S.V[1]];
  const ground = (en) => { const [u, v] = inv(en), d = out(u, v); return d <= 0 ? along(u) - drop(v) : d > 90 ? ctx.ground(en) : Math.max(ctx.ground(en), level(u, v)); };
  // All heights have to be there first: the runway is longer than the part of the map in view.
  const ready = async () => { for (let k = 0; k < 40; k++) { let ok = true; for (let u = -n * STEP; u <= n * STEP; u += 150) for (const v of [-90, 60, 300, 600]) if (ctx.height(S.en(u, v)) === null) ok = false; if (ok) return; await new Promise((q) => setTimeout(q, 200)); } };
  // How much of the painted surface shows: it melts away where its slope runs into the land.
  const show = (u, v) => (out(u, v) <= 0 ? clamp((T + back - v) / 16, 0, 1) : clamp((level(u, v) - raw(u, v)) / 2.5, 0, 1));
  return { level, ground, ready, HL, show };
}

async function airport({ brg, len }, ctx0, K) {
  const S = new Place(ctx0, K, brg), r = (S.r = dice(61)), CLAY = '#b5523a', WHITE = '#fbf7ee', WOOD = '#c08a55', SUNNY = '#f2c66d', CORAL = '#e58a6a', SEA = '#3f8a8c', CREAM = '#f7ead0'; S.wild = '#5a6238';
  const lay = grading(S, ctx0, len), ctx = (S.ctx = { ...ctx0, ground: lay.ground, heights: lay.ready }); await lay.ready();
  const { mid } = AIR, T = AIR.v, HW = AIR.half, AV = AIR.back, small = !S.walk && matchMedia('(max-width: 760px)').matches, at = (x, y) => [mid + x, T + y];
  const Z = 0.5, F2 = 5.6, EAVE = 10.6, XE = 97, bump = (x) => Math.exp(-((x / 36) ** 2)), ridge = (x) => 17.6 + 4.6 * bump(x), deep = (x) => 33 + 5 * bump(x), flare = (s) => s ** 1.28;
  S.seat(mid, T, 0, 88, 14); S.tufts = []; S.litePalms = small;
  // The hall: floor, glass between warm piers, solid coloured ends.
  S.plinth(-88, -30, 88, 28, Z, '#cfc3ab');
  S.box(-66, -20, 66, 18, Z, EAVE + 2, WHITE, { side: 'curtain', floor: 3.4, top: null });
  for (const k of [-1, 1]) { S.box(k < 0 ? -86 : 66, -20, k < 0 ? -66 : 86, 18, Z, EAVE + 1, k < 0 ? SUNNY : CORAL, { side: 'rooms', floor: 5, top: null }); }
  for (let i = 0; i <= 10; i++) { const x = -66 + i * 13.2, c = [SUNNY, CORAL, CREAM, SEA][i % 4]; for (const [a, b] of [[-20.5, -19.6], [17.6, 18.5]]) S.box(x - 0.9, a, x + 0.9, b, Z, EAVE + 1.5, c, { ...N8, top: null }); }
  // Galleries on both long sides: an upper deck, slim white posts with curved brackets, railings.
  const arch = (x, y, z, k, w = 2.3, h = 1.7) => { let p = [0, -h]; for (let i = 1; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2), q = [w * (1 - Math.cos(a)), -h * (1 - Math.sin(a))]; S.quad('plain', [[x + k * p[0], y, z + p[1]], [x + k * q[0], y, z + q[1]], [x + k * q[0], y, z], [x + k * p[0], y, z]], WHITE); p = q; } };
  const N = 26, step = 172 / N;
  for (const [y, wall] of [[27, 18], [-29, -20]]) {
    S.box(-86, Math.min(y, wall), 86, Math.max(y, wall), F2 - 0.45, F2, '#efe4cb', N8); rail(S, -86, 86, y, F2, WHITE);
    for (let i = 0; i <= N; i++) { const x = -86 + i * step; S.box(x - 0.2, y - 0.2, x + 0.2, y + 0.2, Z, EAVE + 0.1, WHITE, { ...N8, top: null }); for (const k of [-1, 1]) if (i + k >= 0 && i + k <= N) { arch(x, y, F2 - 0.4, k); arch(x, y, EAVE - 0.3, k); } }
    S.box(-86, y - 0.16, 86, y + 0.16, EAVE - 0.3, EAVE + 0.1, WHITE, N8);
  }
  await S.breathe();
  // Doors: departures on the left as you arrive, arrivals on the right. Wide sliding doors, a sign over each.
  const DOORS = [[-62, 6], [-32, 6], [0, 12], [32, 6], [62, 6]];
  for (const [x, w] of DOORS) for (const s of w > 6 ? [-4.4, 4.4] : [0]) { S.box(x + s - 2.5, 18.02, x + s + 2.5, 18.2, Z, Z + 3, '#7fa3b0', { ...N8, side: 'glass' }); S.box(x + s - 2.8, 18, x + s + 2.8, 18.4, Z + 3, Z + 3.3, SEA, N8); for (const d of [-2.65, -1.25, 0, 1.25, 2.65]) S.box(x + s + d - 0.06, 18.05, x + s + d + 0.06, 18.32, Z, Z + 3, WHITE, { ...N8, top: null }); }
  for (const [x, text, bg] of [[62, 'Depa', '#14507a'], [32, 'Depa', '#14507a'], [-32, 'Arive', '#2c7a55'], [-62, 'Arive', '#2c7a55']]) { S.sign(text, x + 3.4, 27.35, x - 3.4, 27.35, F2 - 1.9, F2 - 0.55, { bg }); S.sign(text, x - 3.4, 27.2, x + 3.4, 27.2, F2 - 1.9, F2 - 0.55, { bg }); }
  // The floor is level, the town side lies 2 m lower: a planted bank in front, wide steps up to the doors, a long
  // ramp at each end for wheelchairs, prams and trolleys.
  { const edges = [-68, ...DOORS.flatMap(([x, w]) => [x - w, x + w]), 68], LOW = Z - 2.3;
    for (let i = 0; i < edges.length; i += 2) { const [a, b] = [edges[i], edges[i + 1]], n = Math.ceil((b - a) / 6); if (b - a < 1) continue; for (let j = 0; j < n; j++) { const x0 = a + ((b - a) * j) / n, x1 = a + ((b - a) * (j + 1)) / n; S.quad('plain', [[x0, 28.3, Z - 0.05], [x1, 28.3, Z - 0.05], [x1, 32.4, LOW], [x0, 32.4, LOW]], j % 2 ? '#5f8038' : '#567534', null, [1, 1, 0.8, 0.8]); for (let q = 0; q < 7; q++) S.tufts.push([x0 + (x1 - x0) * r(), 28.6 + r() * 3]); } S.block([[a, 28], [b, 28], [b, 32.2], [a, 32.2]], 0, 1.6); }
    for (const [x, w] of DOORS) { for (let i = 0; i < 13; i++) { const y = 28.35 + i * 0.34, z = Z - (i + 1) * 0.17; S.box(x - w, 28, x + w, y, -6, z, i % 2 ? '#d8cbb0' : '#e2d6bd', { ...N8, sides: 'NEW' }); S.floor(x - w, y - 0.34, x + w, y, z); } for (const s of w > 6 ? [-1, 0, 1] : [-1, 1]) { const q = x + s * (w - 0.3); S.pipe([q, 28.1, Z + 0.95], [q, 32.3, LOW + 1], 0.035, '#8f979c', 6); for (const [y, z] of [[28.1, Z], [30.2, Z - 1.05], [32.3, LOW]]) S.pipe([q, y, z - 0.2], [q, y, z + 0.97], 0.03, '#8f979c', 5); } }
    for (const k of [-1, 1]) { const n = 34, l = 21 / n; for (let i = 0; i < n; i++) { const a = k * (68 + i * l), b = k * (68 + (i + 1) * l), z = Z - ((i + 0.5) / n) * 2.25; S.floor(Math.min(a, b), 28, Math.max(a, b), 30.6, z); } const p = (x, y, z) => [k * x, y, z]; S.quad('plain', [p(68, 28, Z), p(89, 28, LOW + 0.03), p(89, 30.6, LOW + 0.03), p(68, 30.6, Z)], '#d8cbb0'); S.quad('plain', [p(68, 30.6, Z), p(89, 30.6, LOW), p(89, 30.6, LOW - 2), p(68, 30.6, LOW - 2)], '#cfc3ab'); S.quad('plain', [p(68, 28, LOW - 2), p(68, 30.6, LOW - 2), p(68, 30.6, Z), p(68, 28, Z)], '#cfc3ab'); for (const y of [28.1, 30.5]) { S.pipe(p(68, y, Z + 0.95), p(89, y, LOW + 1), 0.035, '#8f979c', 6); for (let i = 0; i <= 7; i++) { const z = Z - (i / 7) * 2.27; S.pipe(p(68 + i * 3, y, z), p(68 + i * 3, y, z + 0.97), 0.03, '#8f979c', 5); } } S.block([p(68, 30.5, 0), p(88, 30.5, 0), p(88, 30.7, 0), p(68, 30.7, 0)].map((q) => q.slice(0, 2)), 0, 2); }
    for (const [x, y] of S.tufts) { const z = Z - ((y - 28.3) / 4.1) * 2.3; for (let k = 0; k < (S.walk ? 11 : 2); k++) {
        const c = r.pick(['#d6453d', '#e8a92e', '#e27a9c', '#f4ead0', '#d6453d']), a = r() * TAU, X = x + (S.walk ? r.in(-0.9, 0.9) : 0), Yy = y + (S.walk ? r.in(-0.35, 0.35) : 0), zz = Z - ((Yy - 28.3) / 4.1) * 2.3;
        if (!S.walk) { const C = Math.cos(a) * r.in(0.4, 0.7), D = Math.sin(a) * 0.5; S.quad('plain', [[X - C * 0.4, Yy - D * 0.4, z - 0.15], [X + C * 0.4, Yy + D * 0.4, z - 0.15], [X + C, Yy + D, z + 0.6], [X - C, Yy - D, z + 0.5]], k ? '#6d9440' : c); continue; }
        const h = r.in(0.28, 0.5); for (let b = 0; b < 4; b++) { const q = a + b * 1.6, l = r.in(0.12, 0.24), C = Math.cos(q), D = Math.sin(q); S.quad('plain', [[X - D * 0.025, Yy + C * 0.025, zz - 0.05], [X + D * 0.025, Yy - C * 0.025, zz - 0.05], [X + C * l + D * 0.045, Yy + D * l - C * 0.045, zz + h * 0.62], [X + C * l * 1.5, Yy + D * l * 1.5, zz + h * 0.8]], b % 2 ? '#5d8438' : '#7ba648'); }
        for (let b = 0; b < 2; b++) { const q = a + b * 1.57, C = Math.cos(q) * 0.07, D = Math.sin(q) * 0.07; S.quad('plain', [[X - C, Yy - D, zz + h], [X, Yy, zz + h - 0.06], [X + C, Yy + D, zz + h], [X, Yy, zz + h + 0.05]], c); } } } }
  // The roof: four flared slopes, a wooden ceiling under the eaves, and a white fretwork edge.
  const long = (k) => (t, s, d = 0) => { const x = t * (XE - 24 * s); return [x, k * deep(x) * (1 - s), EAVE + (ridge(x) - EAVE) * flare(s) + d]; };
  const end = (k) => (t, s, d = 0) => { const x = k * (XE - 24 * s); return [x, t * deep(x) * (1 - s), EAVE + (ridge(x) - EAVE) * flare(s) + d]; };
  for (const [f, n, len] of [[long(1), 36, 194], [long(-1), 36, 194], [end(1), 12, 66], [end(-1), 12, 66]]) {
    const M = 7, q = (i, j, d) => f(-1 + (2 * i) / n, j / M, d);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < M; j++) { const a = (i / n) * (len / 2.4), b = ((i + 1) / n) * (len / 2.4); S.quad('ribs', [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], CLAY, [[a, j / 3], [b, j / 3], [b, (j + 1) / 3], [a, (j + 1) / 3]]); if (j < 3) S.quad('plain', [q(i, j, -0.6), q(i + 1, j, -0.6), q(i + 1, j + 1, -0.6), q(i, j + 1, -0.6)], WOOD); }
      S.quad('plain', [q(i, 0, -0.75), q(i + 1, 0, -0.75), q(i + 1, 0, 0.12), q(i, 0, 0.12)], WHITE);
      const m = Math.round(len / n / 1.35), A = q(i, 0, -0.7), B = q(i + 1, 0, -0.7), at = (t, d) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t + d];
      for (let k = 0; k < m; k++) S.quad('plain', [at(k / m, 0), at((k + 1) / m, 0), at((k + 0.72) / m, -0.55), at((k + 0.28) / m, -0.55)], WHITE);
    }
  }
  S.foot([[-XE, -34], [XE, -34], [XE, 34], [-XE, 34]], EAVE); S.foot([[-60, -4], [60, -4], [60, 4], [-60, 4]], 21);
  // The raised lantern along the ridge lets the heat out and daylight in.
  for (let i = 0; i < 14; i++) { const a = -63 + i * 9, b = a + 9, za = ridge(a), zb = ridge(b), t = i / 2; for (const k of [-1, 1]) { S.quad('curtain', [[a, k * 3.4, za - 2], [b, k * 3.4, zb - 2], [b, k * 3.4, zb + 1.9], [a, k * 3.4, za + 1.9]], WHITE, [[t, 0], [t + 0.5, 0], [t + 0.5, 1], [t, 1]]); S.quad('ribs', [[a, k * 5, za + 1.6], [b, k * 5, zb + 1.6], [b, 0, zb + 3.7], [a, 0, za + 3.7]], CLAY, [[0, 0], [3.7, 0], [3.7, 1], [0, 1]]); S.quad('plain', [[a, k * 5, za + 1.35], [b, k * 5, zb + 1.35], [b, k * 5, zb + 1.72], [a, k * 5, za + 1.72]], WHITE); } }
  for (const x of [-63, 63]) S.quad('plain', [[x, -3.4, ridge(x) - 2], [x, 3.4, ridge(x) - 2], [x, 3.4, ridge(x) + 2.3], [x, 0, ridge(x) + 3.6]], CREAM), S.quad('plain', [[x, -3.4, ridge(x) - 2], [x, 0, ridge(x) + 3.6], [x, -3.4, ridge(x) + 2.3]], CREAM);
  // Steep gables over the doors, like the gingerbread houses: painted face, sunburst, white fretwork boards, a finial.
  const gable = (x, w, rise, c, k) => {
    const y = k * (deep(x) + 0.6), z = EAVE + 0.1, back = k * 4, o = 1.3, e = (o * rise) / w, front = y + k * 1.1;
    S.quad('plain', [[x - w, y, z], [x + w, y, z], [x, y, z + rise]], c); S.quad('plain', [[x - w, y - k * 0.3, z - 0.7], [x + w, y - k * 0.3, z - 0.7], [x + w, y - k * 0.3, z + 0.1], [x - w, y - k * 0.3, z + 0.1]], WHITE);
    for (const s of [-1, 1]) {
      // Each strip ends where the main roof takes over, so nothing hangs below the ceiling.
      const L = 9, edge = (t) => { const X = x + s * (w + o) * (1 - t), h = z - e + (rise + e + 0.15) * t, q = (h - EAVE) / (ridge(X) - EAVE), y = q <= 0 ? deep(X) - 0.4 : Math.max(4, deep(X) * (1 - Math.min(1, q) ** (1 / 1.28)) - 0.9); return [[X, front, h], [X, k * Math.abs(y), h]]; };
      for (let i = 0; i < L; i++) { const [a, b] = edge(i / L), [d, c] = edge((i + 1) / L), l = (p) => Math.abs(front - p[1]) / 2.4; S.quad('ribs', [a, b, c, d], CLAY, [[0, (i * 1.6) / L], [l(b), (i * 1.6) / L], [l(c), ((i + 1) * 1.6) / L], [0, ((i + 1) * 1.6) / L]]); }
      const P = (t, d) => [x + s * (w + o) * (1 - t), front + k * 0.05, z - e + (rise + e) * t + d], n = Math.round(w * 1.6); S.quad('plain', [P(0, -0.75), P(1, -0.75), P(1, 0.2), P(0, 0.2)], WHITE);
      for (let i = 0; i < n; i++) S.quad('plain', [P(i / n, -0.72), P((i + 1) / n, -0.72), P((i + 0.75) / n, -1.35), P((i + 0.25) / n, -1.35)], WHITE);
    }
    const R = w * 0.5, cy = y + k * 0.08, cz = z + rise * 0.12; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI, u = [Math.cos(a), Math.sin(a)], m = [-u[1] * 0.11, u[0] * 0.11]; S.quad('plain', [[x + m[0], cy, cz + m[1]], [x - m[0], cy, cz - m[1]], [x + u[0] * R - m[0], cy, cz + u[1] * R - m[1]], [x + u[0] * R + m[0], cy, cz + u[1] * R + m[1]]], WHITE); if (i) { const b = ((i - 1) / 10) * Math.PI, q = (t, d) => [x + Math.cos(t) * d, cy, cz + Math.sin(t) * d]; S.quad('plain', [q(b, R), q(a, R), q(a, R + 0.3), q(b, R + 0.3)], WHITE); S.quad('glass', [[x, cy - k * 0.04, cz], [q(b, R)[0], cy - k * 0.04, q(b, R)[2]], [q(a, R)[0], cy - k * 0.04, q(a, R)[2]]], '#5f8694'); } }
    S.pipe([x, front, z + rise - 1.2], [x, front, z + rise + 2.2], 0.12, WHITE, 6);
    for (const s of [-1, 1]) for (const d of [0, 1.1]) S.pipe([x + s * (w - 0.5 - d), y - k * 0.4, -7], [x + s * (w - 0.5 - d), y - k * 0.4, z], 0.2, WHITE, 8);
  };
  gable(0, 13, 12.4, SUNNY, 1); for (const [x, c] of [[-62, SEA], [-32, CORAL], [32, SEA], [62, CORAL]]) gable(x, 7.2, 8, c, 1);
  gable(0, 10, 10, SUNNY, -1);
  { const y = deep(0) + 0.8; S.sign('Ayewopò', 6.5, y, -6.5, y, EAVE - 1.6, EAVE + 0.4, { bg: '#14507a' }); S.sign('Ayewopò', -6, -y, 6, -y, EAVE - 1.6, EAVE + 0.4, { bg: '#14507a' }); }
  await S.breathe();
  if (S.walk) { // the gallery up close: ceiling, lamps, boards with flights, benches, planters
    S.quad('plain', [[-86, 18.5, F2 - 0.46], [86, 18.5, F2 - 0.46], [86, 27, F2 - 0.46], [-86, 27, F2 - 0.46]], WOOD); for (let x = -79; x < 82; x += 6.6) { S.pipe([x, 22.6, F2 - 0.45], [x, 22.6, F2 - 0.95], 0.02, '#3d474d', 4); S.round(x, 22.6, 0.24, 0.08, F2 - 1.15, F2 - 0.92, '#33505c', { n: 10, foot: false }); S.round(x, 22.6, 0.01, 0.2, F2 - 1.13, F2 - 1.13, '#fff3cf', { n: 10, foot: false, dark: 1 }); }
    for (const [x, l] of [[44, ['Okap  08:10', 'Okay  09:25', 'Jeremi  10:40', 'Jakmèl  11:15']], [-46, ['Pòdepè  08:30', 'Okap  09:05', 'Okay  10:20', 'Jeremi  11:50']]]) { S.box(x - 2.3, 18.5, x + 2.3, 18.7, Z + 1.1, Z + 3.5, '#1d2b35', N8); l.forEach((q, i) => S.sign(q, x + 2.15, 18.74, x - 2.15, 18.74, Z + 2.85 - i * 0.55, Z + 3.35 - i * 0.55, { bg: '#1d2b35', ink: '#ffd35c' })); }
  }
  for (const x of [-52, -42, -20, 20, 40, 52]) S.prop('bench', ...at(x, 20.2), Math.PI);
  for (const x of [-56, -38, -14, 14, 38, 56]) S.prop('planter', ...at(x, 24.8));
  // Covered walkways from the upper deck down to the door of each plane, open at the sides.
  for (const g of AIR.gates) {
    const x = g - 8.6, y0 = -29, y1 = -45.2, n = 4, zf = (t) => F2 - (F2 - 3.4) * t, P = (t) => y0 + (y1 - y0) * t;
    const span = (A, B, za, zb, w) => { const d = Math.hypot(B[0] - A[0], B[1] - A[1]), s = [(-(B[1] - A[1]) / d) * w, ((B[0] - A[0]) / d) * w], q = (p, k, z) => [p[0] + s[0] * k, p[1] + s[1] * k, z]; S.quad('plain', [q(A, -1, za), q(B, -1, zb), q(B, 1, zb), q(A, 1, za)], '#d8c9a6'); for (const k of [-1, 1]) { S.quad('plain', [q(A, k, za - 0.4), q(B, k, zb - 0.4), q(B, k, zb + 0.95), q(A, k, za + 0.95)], CREAM); S.quad('ribs', [q(A, k * 1.45, za + 2.7), q(B, k * 1.45, zb + 2.7), q(B, 0, zb + 3.6), q(A, 0, za + 3.6)], CLAY, [[0, 0], [d / 2.4, 0], [d / 2.4, 1], [0, 1]]); S.quad('plain', [q(A, k * 1.46, za + 2.4), q(B, k * 1.46, zb + 2.4), q(B, k * 1.46, zb + 2.8), q(A, k * 1.46, za + 2.8)], WHITE); for (const [p, z] of [[A, za], [B, zb]]) S.pipe(q(p, k, z), q(p, k, z + 2.8), 0.07, WHITE, 6); } };
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; span([x, P(a)], [x, P(b)], zf(a), zf(b), 1.5); if (i) S.pipe([x, P(a), -3], [x, P(a), zf(a) - 0.3], 0.28, WHITE, 8); }
    span([x - 1.5, y1 + 0.2], [g - 2.3, y1 + 0.2], 3.4, 3.4, 1.4); S.pipe([x, y1, -3], [x, y1, 3.1], 0.34, WHITE, 8);
    S.foot([[x - 1.8, y1], [x + 1.8, y1], [x + 1.8, y0], [x - 1.8, y0]], 7);
  }
  // Control tower: a tapering cream shaft with coloured bands in a round gallery, a glass room under a wide shady roof.
  const tx = mid + 127, ty = T + 14; S.stand(tx, ty, 0, 8);
  S.round(0, 0, 11, 11, -4, 0.45, '#cfc3ab', { n: 36, lid: '#dccfb4', foot: false }); S.round(0, 0, 7, 7, 0.45, 4.2, SUNNY, { n: 28, mat: 'rooms', turns: 3 }); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; S.pipe([Math.cos(a) * 10, Math.sin(a) * 10, 0], [Math.cos(a) * 10, Math.sin(a) * 10, 4.1], 0.14, WHITE, 6); } S.round(0, 0, 11.6, 3.6, 4, 6.6, CLAY, { n: 32, mat: 'ribs', turns: 26, dark: 1 });
  S.round(0, 0, 4.1, 3, 5, 29, CREAM, { n: 28 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), k = Math.sin(a); S.pipe([c * 4.2, k * 4.2, 6], [c * 3.1, k * 3.1, 29], 0.17, i % 3 ? WHITE : CORAL, 5); }
  S.round(0, 0, 3, 6.6, 28.4, 31.6, CREAM, { n: 32 }); S.round(0, 0, 7.4, 7.4, 31.6, 32, WHITE, { n: 32, lid: '#e4d9c0', foot: false }); for (const h of [32.6, 33.1]) S.round(0, 0, 7.3, 7.3, h, h + 0.07, WHITE, { n: 32, foot: false }); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; S.pipe([Math.cos(a) * 7.3, Math.sin(a) * 7.3, 32], [Math.cos(a) * 7.3, Math.sin(a) * 7.3, 33.1], 0.04, WHITE, 4); }
  S.round(0, 0, 5, 5.9, 32, 36, '#7fa8b8', { n: 16, mat: 'glass', dark: 0.75 }); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; S.pipe([Math.cos(a) * 5.05, Math.sin(a) * 5.05, 32], [Math.cos(a) * 5.95, Math.sin(a) * 5.95, 36], 0.09, WHITE, 5); }
  S.round(0, 0, 9.2, 9.2, 35.7, 36.2, WHITE, { n: 32, foot: false }); S.round(0, 0, 9.2, 5.2, 36.2, 37.5, CLAY, { n: 32, mat: 'ribs', turns: 24, dark: 1 }); S.round(0, 0, 5.2, 0.3, 37.5, 41.5, CLAY, { n: 32, mat: 'ribs', turns: 14, dark: 1 }); S.round(0, 0, 5.8, 9.2, 35.9, 35.7, WOOD, { n: 32, foot: false, dark: 1 }); S.pipe([0, 0, 41], [0, 0, 47], 0.1, WHITE, 6);
  await S.breathe();
  // Hangars: tall arched halls, open to the apron.
  for (const [i, x] of [-222, -276].entries()) {
    S.seat(...at(x, -8), 0, 25, 24); const W = 24, D = 23, H = 9.5, RISE = 7.5, n = 14, arc = (t) => [-W + 2 * W * t, H + Math.sin(t * Math.PI) * RISE]; S.plinth(-W - 0.6, -D - 1, W + 0.6, D + 0.6, 0.25, '#bdb6a6');
    S.box(-W, D - 0.3, W, D, 0.25, H, CREAM, { side: 'ribs', bay: 1.2, tiles: 1, floor: 9, top: null }); for (const k of [-1, 1]) S.box(k < 0 ? -W : W - 0.3, -D, k < 0 ? -W + 0.3 : W, D, 0.25, H, i ? '#f1c79b' : CREAM, { side: 'ribs', bay: 1.2, tiles: 1, floor: 9, top: null });
    for (let j = 0; j < n; j++) { const [a, za] = arc(j / n), [b, zb] = arc((j + 1) / n); S.quad('ribs', [[a * 1.03, -D - 1.6, za], [b * 1.03, -D - 1.6, zb], [b * 1.03, D + 0.8, zb], [a * 1.03, D + 0.8, za]], CLAY, [[0, j / 3], [0, (j + 1) / 3], [20, (j + 1) / 3], [20, j / 3]]); S.quad('plain', [[a, D - 0.1, H], [b, D - 0.1, H], [b, D - 0.1, zb], [a, D - 0.1, za]], CREAM); S.quad('plain', [[a * 1.03, -D - 1.62, za - 1.1], [b * 1.03, -D - 1.62, zb - 1.1], [b * 1.03, -D - 1.62, zb + 0.1], [a * 1.03, -D - 1.62, za + 0.1]], WHITE); }
    for (const k of [-1, 1]) for (let j = 0; j < 2; j++) { const a = k * (W - 0.4 - j * 1.2), b = a - k * 7.4, y = -D - 0.3 - j * 0.35; S.box(Math.min(a, b), y - 0.12, Math.max(a, b), y + 0.12, 0.3, H + 1.2, j ? '#7fa9a8' : SEA, { ...N8, side: 'ribs', bay: 0.9, tiles: 1, floor: 9 }); }
    S.box(-W, -D - 0.8, W, -D - 0.2, H + 0.8, H + 1.5, WHITE, N8); S.sign(`Anga ${i + 1}`, -5, -D - 1.7, 5, -D - 1.7, H + 3, H + 5.2, { bg: '#f7f3ea', ink: '#14507a' }); S.sign(`Anga ${i + 1}`, 5, D + 0.1, -5, D + 0.1, 6, 8, { bg: '#f7f3ea', ink: '#14507a' });
    for (let j = 0; j < 4; j++) S.box(-W + 3 + j * 4.5, D - 4, -W + 6 + j * 4.5, D - 1, 0.25, 1.6 + (j % 2), ['#8a6b45', '#5f7f86', '#b9c0c2', '#c79a3a'][j], N8);
    S.foot([[-W, -D], [W, -D], [W, D], [-W, D]], H + 4);
  }
  // Cargo hall: doors for lorries on the town side, containers on the apron side.
  S.seat(...at(238, -14), 0, 42, 17); S.plinth(-41, -16, 41, 16, 0.9, '#b8b2a4'); S.box(-40, -15, 40, 15, 0.9, 9, '#ece2cb', { side: 'ribs', bay: 1.2, tiles: 1, floor: 8, top: null }); S.box(-40.1, -15.1, 40.1, 15.1, 7.4, 8.2, SEA, N8); S.gable(-40, -15, 40, 15, 9, 3.6, CLAY, { over: 1.8, wall: '#ece2cb' });
  for (let i = 0; i < 9; i++) { const x = -34 + i * 8.5; for (const [y, c] of [[15.1, '#dfe5e6'], [-15.1, CORAL]]) { S.box(x - 1.9, y - 0.12, x + 1.9, y + 0.12, 0.95, 4.9, c, { ...N8, side: 'ribs', bay: 0.6, tiles: 1, floor: 1 }); S.box(x - 2.15, y - 0.08, x + 2.15, y + 0.08, 4.9, 5.2, '#33505c', N8); } }
  for (const y of [18, -18]) S.box(-39, Math.min(y, y * 0.84), 39, Math.max(y, y * 0.84), 5.6, 5.85, WHITE, N8); S.sign('Kago', 5, 15.2, -5, 15.2, 6.2, 8.4, { bg: '#14507a' }); S.sign('Kago', -5, -15.2, 5, -15.2, 6.2, 8.4, { bg: '#14507a' });
  for (const [x, c] of [[-25.5, '#c8102e'], [0, '#1c5fa8'], [17, '#2c7a55']]) { S.stand(...at(238 + x, 24.2), -Math.PI / 2, 1); S.feet.push([[[-1.3, -8.2], [1.3, -8.2]].flatMap(([a, b]) => [at(238 + x + a, 16.5), at(238 + x + a, 28.5)]), 3.9]); truckBody2(S, c); }
  for (const [x, y] of [[210, -36], [214, -36], [218, -36], [210, -39.5], [262, -36], [266, -36], [266, -39.5], [270, -36]]) S.prop('uld', ...at(x, y));
  // Fire station beside the taxiway, red doors to the runway.
  S.seat(...at(384, -72), 0, 20, 10); S.plinth(-20, -10, 23, 10, 0.2, '#bdb6a6'); S.box(-19, -9, 13, 9, 0.2, 6.2, CREAM, { top: null }); S.hip(-19, -9, 13, 9, 6.2, 3.4, CLAY, 1.6); S.box(13, -4, 21.5, 4, 0.2, 13, SUNNY, { side: 'rooms', floor: 4.2, top: null }); S.hip(13, -4, 21.5, 4, 13, 2.8, CLAY, 1.1);
  for (let i = 0; i < 4; i++) { const x = -15 + i * 8; S.box(x - 2.9, -9.15, x + 2.9, -8.95, 0.25, 4.7, '#c8102e', { ...N8, side: 'ribs', bay: 0.8, tiles: 1, floor: 1 }); S.box(x - 2.4, -9.2, x + 2.4, -9.1, 2.9, 3.6, '#2a3942', { ...N8, side: 'glass' }); for (const e of [-3.3, 3.3]) S.box(x + e - 0.2, -9.3, x + e + 0.2, -9, 0.2, 5.2, WHITE, N8); } S.sign('Ponpye', -8, -9.42, 2, -9.42, 4.95, 6.15, { bg: '#f7f3ea', ink: '#c8102e' });
  for (const x of [369, 377]) S.prop('firetruck', ...at(x, -90.5), -Math.PI / 2);
  // Planes and what serves them.
  const jet = (x, y, a, k) => { const [u, v] = at(x, y), g = airliner(k); g.position.set(u, 0, -v); g.rotation.y = a; S.root.add(g); S.skins.push(() => { g.position.y = S.ground(u, v); }); if (S.walk) g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = o.frustumCulled = true; }); S.stand(u, v, a); S.foot([[-18, -1], [18, -1], [18, 1], [-18, 1]], 4.6); for (const s of [-1, 1]) S.foot([[3, s * 1.5], [-3.5, s * 1.5], [-5.6, s * 17], [-4.2, s * 17]], 1.2); S.foot([[-13, -5.5], [-16, -5.5], [-16, 5.5], [-13, 5.5]], 2); };
  AIR.gates.forEach((g, i) => jet(g, AIR.plane, Math.PI / 2, [0, 2, 1, 0][i])); jet(238, -74, Math.PI / 2, 1); jet(-249, -86, Math.PI / 2, 2);
  const fuel = (x, y, a) => { S.stand(...at(x, y), a, 1); tanker(S, '#f2b632'); S.foot([[-7.2, -1.2], [4.4, -1.2], [4.4, 1.2], [-7.2, 1.2]], 3); };
  AIR.gates.forEach((g, i) => {
    const y = AIR.plane; if (i % 2 === 0) { S.prop('belt', ...at(g + 5.6, y - 7.4), Math.PI); S.prop('bagcart', ...at(g + 11, y - 9.6), 0.1); S.prop('bagcart', ...at(g + 14.5, y - 9.3), 0.1); S.prop('tug', ...at(g + 18, y - 9), 0.1); fuel(g + 13, y + 6.5, 0.2); } else { S.prop('belt', ...at(g + 5.6, y + 8.6), Math.PI); S.prop('catering', ...at(g + 6.2, y - 14.1), Math.PI); S.prop('uld', ...at(g + 12, y + 8.4)); S.prop('uld', ...at(g + 15.6, y + 8.4)); S.prop('gpu', ...at(g + 4, y + 17), 0.3); }
    for (const [x, dy] of [[-18.5, -5], [18.5, -5], [-3, 20.5], [3, 20.5], [0, -20.5], [6, 4.8], [-6, 4.8]]) S.prop('cone', ...at(g + x, y + dy));
    for (const [x, dy, a] of [[8, -8.8, 2.9], [8.6, 5.4, 1.2], [-3.2, 15, 0.4]]) S.staff(r.pick(['#e8602c', '#f6e04a']), [...at(g + x, y + dy), a]);
  });
  S.prop('belt', ...at(243.8, -66), Math.PI); S.prop('uld', ...at(250, -66)); S.prop('tug', ...at(-249, -62), Math.PI / 2); S.prop('gpu', ...at(-243, -68), 0.4);
  // Town side: drop-off, taxis, buses, a round garden, the palm avenue, parking under solar roofs.
  for (const k of [-1, 1]) for (const y of [96, 124]) { carport(S, ...at(k * 66, y), 0, 24, r, small ? 0.5 : 0.72); }
  for (let y = 100; y < AV - 4; y += 13) for (const x of [-15.5, 0, 15.5]) S.palms.push([...at(x, y), r.in(0.95, 1.25)]);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; S.palms.push([...at(Math.cos(a) * 7.5, 74 + Math.sin(a) * 7.5), r.in(0.9, 1.15)]); } for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; S.prop('bush', ...at(Math.cos(a) * 11, 74 + Math.sin(a) * 11), a, 0.9); }
  for (let x = -96; x <= 96; x += 12) if (Math.abs(x) > 20 && Math.abs(Math.abs(x) - 60) > 3) { S.palms.push([...at(x, 60), r.in(0.8, 1.1)]); S.prop('bush', ...at(x + 4, 60), x, 0.9); S.prop('bush', ...at(x + 8, 60.6), x + 1, 0.8); }
  for (const x of [-50, -46, -18, -14, 14, 18, 46, 50]) S.prop('planter', ...at(x, 36.4)); for (let x = -75; x <= 90; x += 30) S.prop('lamp', ...at(x, 55.4), -Math.PI / 2); for (const x of [-102, -66, -30, 30, 66, 102]) for (const y of [81.5, 140.5]) S.prop('lamp', ...at(x, y), y < 100 ? Math.PI / 2 : -Math.PI / 2); for (let y = 100; y < AV; y += 26) for (const k of [-1, 1]) S.prop('lamp', ...at(k * 13.6, y + 6), k < 0 ? 0 : Math.PI);
  for (const x of [-94, -88, -82, -76, -70, -52, -46]) S.car(...at(x, 43), 0, '#e3b23c'); // the taxi rank
  for (const [x, c] of [[11, 1], [17, 3], [52, 0], [70, 4]]) S.car(...at(x, 43), 0, CARS[c]); for (const x of [39, 45.5]) S.prop('taptap', ...at(x, 43), 0); for (const x of [84, 98]) S.model('city-bus', ...at(x, 43.3), Math.PI / 2);
  const post = (x, y, text, bg) => { S.stand(...at(x, y)); for (const e of [-1.2, 1.2]) S.pipe([e, 0, -0.5], [e, 0, 3.1], 0.05, '#3d474d', 6); S.sign(text, 1.4, 0.07, -1.4, 0.07, 2.4, 3.15, { bg }); S.sign(text, -1.4, -0.07, 1.4, -0.07, 2.4, 3.15, { bg }); };
  post(-90, 39.4, 'Taksi', '#c98a12'); post(78, 39.4, 'Otobis', '#14507a'); post(-22, 83, 'Paking', '#14507a'); post(22, 83, 'Paking', '#14507a');
  S.stand(...at(91, 38), 0, 3); S.box(-11, -1.7, 11, 1.7, 3, 3.25, CLAY, { ...N8, topMat: 'ribs' }); S.box(-11.05, -1.75, 11.05, 1.75, 2.85, 3.02, WHITE, N8); for (const x of [-10, -3.4, 3.4, 10]) S.pipe([x, -1.3, -1], [x, -1.3, 3], 0.09, WHITE, 8); S.foot([[-11, -1.7], [11, -1.7], [11, 1.7], [-11, 1.7]], 3); for (const x of [84, 90, 96]) S.prop('bench', ...at(x, 37), 0);
  // The entrance arch over the avenue.
  S.stand(...at(0, 188), 0, 14); for (const x of [-14, 14]) { S.box(x - 0.8, -0.8, x + 0.8, 0.8, -4, 6.6, SUNNY, { top: null }); S.hip(x - 0.9, -0.9, x + 0.9, 0.9, 6.6, 1.4, CLAY, 0.6); } S.box(-13.2, -0.35, 13.2, 0.35, 5.2, 6.4, WHITE, N8); S.sign('Ayewopò', 7, 0.4, -7, 0.4, 5.25, 6.35, { bg: '#14507a' }); S.sign('Bon vwayaj', -7, -0.4, 7, -0.4, 5.25, 6.35, { bg: '#14507a' });
  const keep = (x, y) => (y < 66 && Math.abs(x) < 142) || Math.abs(x) < 25 || (Math.abs(x) < 126 && y > 40 && y < 82) || (Math.abs(x) < 112 && y > 78 && y < 144) || y < 62;
  for (let i = 0; i < (small ? 300 : 620); i++) { const x = r.in(-HW + 6, HW - 6), y = r.in(20, AV - 4); if (!keep(x, y)) S.tree(...at(x, y), r.in(0.75, 1.5)); }
  // People: travellers with bags, families waiting, staff.
  for (const p of [[[-60, 88], [-60, 56], [-60, 36], [-62, 33], [-62, 24]], [[60, 88], [60, 56], [60, 36], [62, 33], [62, 24]], [[-30, 40], [-32, 33], [-32, 22]], [[6, 39], [4, 33], [4, 22]], [[-4, 22], [-5, 33], [-8, 39]], [[36, 38], [33, 33], [33, 21]], [[-80, 23], [-10, 23]], [[78, 22.6], [14, 22.6]], [[-78, 38.6], [70, 38.6]], [[64, 37.6], [-40, 37.6]], [[-20, 88], [-24, 80], [-32, 56], [-32, 40]], [[-78, -25], [70, -25]], [[90, 29.2], [68, 29.2]], [[-96, 110], [-30, 110], [-20, 84]], [[34, 110], [98, 110]]]) { S.person(...p.map(([x, y]) => at(x, y))); if (!small) S.person(...p.map(([x, y]) => at(x + 0.9, y + 0.4)).reverse()); }
  for (let i = 0; i < (small ? 14 : 34); i++) { const g = r.pick([-56, -42, -26, -10, 12, 26, 42, 56]) + r.in(-3, 3), y = r() < 0.55 ? r.in(20.5, 26) : r.in(35, 39.5), a = r() * TAU; S.person([...at(g, y), a]); if (r() < 0.6) S.person([...at(g + Math.cos(a) * 1, y + Math.sin(a) * 1), a + Math.PI]); if (y > 34 && r() < 0.8) S.prop(r.pick(['bag', 'bagRed', 'trolley']), ...at(g + Math.cos(a + 1.5) * 0.6, y + Math.sin(a + 1.5) * 0.6), a); }
  for (const x of [-68, 28, 68, -26]) S.prop('trolley', ...at(x, 34.5), 0.3 + x); for (const [x, y, a] of [[-6, 20.6, 1.5], [6, 20.6, 1.6], [-92, 38.6, 1.4], [82, 39, 1.2]]) S.staff('#14507a', [...at(x, y), a]);

  // The painted ground, one drawing for the map and the walk.
  const B0 = S.walk ? [mid - HW, -40, mid + HW, T + AV] : [mid - HW - 45, 38, mid + HW + 45, T + AV + 45], ROAD = '#4b4e52', PAVE = '#d3c6a8', TX = AIR.taxi, LINK = HW - 12;
  const strip = (g, u0, u1) => { // the runway, between two points along it
    const HL = len / 2, clip = (a, b, c, d, col) => { const x0 = Math.max(a, u0), x1 = Math.min(c, u1); if (x1 > x0) R(g, col, x0, b, x1, d); };
    clip(-HL - 45, -30, HL + 45, 30, '#57595c'); clip(-HL - 20, -22.5, HL + 20, 22.5, '#3a3d42'); const W = '#ececec';
    for (const v of [-21.5, 21.5]) clip(-HL, v - 0.45, HL, v + 0.45, W); for (let u = -HL + 80; u < HL - 80; u += 50) clip(u, -0.45, u + 30, 0.45, W);
    for (const s of [-1, 1]) { const X = (a, b, c, d) => (s < 0 ? clip(-HL + a, b, -HL + c, d, W) : clip(HL - c, b, HL - a, d, W)); for (const v of [-15, -9, -3, 3, 9, 15]) X(0, v - 1.5, 30, v + 1.5); for (const u of [150, 300, 600]) for (const k of [-1, 1]) for (const v of [5, 8, 11]) X(u, Math.min(k * v, k * (v + 1.8)), u + 22.5, Math.max(k * v, k * (v + 1.8))); for (const k of [-1, 1]) X(400, Math.min(k * 6, k * 13), 445, Math.max(k * 6, k * 13)); }
  };
  if (!S.walk) S.skin = (c) => skin(S, c, B0, (u, v) => lay.level(u, v), [28, 34], null, null, lay.show);
  const painted = S.paint('m3d-airport-terminal', B0, 2.2, 34, (g) => {
    const B = (c, x0, y0, x1, y1) => R(g, c, mid + x0, T + y0, mid + x1, T + y1), line = (w, pts, c = ROAD) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](...at(x, y))); g.stroke(); };
    R(g, '#56652f', ...B0); speckle(g, r, ...B0, 26000, ['#3b4a24', '#77784a', '#4f5f2f', '#6a7a3c', '#465428'], 2);
    // Airfield: runway, taxiway, apron.
    if (S.walk) strip(g, mid - HW, mid + HW);
    const y0 = TX + 11.5 - T, YB = '#e0b83a'; R(g, '#46494e', mid - LINK - 11.5, TX - 11.5, mid + LINK + 11.5, TX + 11.5); for (const k of [-1, 1]) R(g, '#46494e', mid + k * LINK - 11.5, 22.5, mid + k * LINK + 11.5, TX);
    B('#5d6064', -330, y0, 330, -34); B('#54575b', 352, y0, 416, -82); B('#5d6064', -330, -34, -170, -30); if (!S.walk || !VIEW || VIEW[1] < T - 30) { speckle(g, r, mid - 330, T + y0, mid + 330, T - 34, 1500, ['#54575a', '#666a6d', '#6f7275'], 1.6); for (let x = -330; x <= 330; x += 7.5) dash(g, mid + x, T + y0, mid + x, T - 34, 0.08, 0, 0, '#4c4f52'); for (let y = y0; y < -34; y += 7.5) dash(g, mid - 330, T + y, mid + 330, T + y, 0.08, 0, 0, '#4c4f52'); }
    line(0.5, [[-LINK, 30 - T], [-LINK, TX - T], [LINK, TX - T], [LINK, 30 - T]], YB); for (const x of [...AIR.gates, 238, -249]) { line(0.4, [[x, TX - T], [x, x === 238 ? -56 : x < -200 ? -66 : -41]], YB); if (Math.abs(x) < 100) for (const k of [-1, 1]) line(0.25, [[x + k * 20.5, -84], [x + k * 20.5, -44]], '#c8402e'); line(0.4, [[x - 3, -40.4], [x + 3, -40.4]], YB); }
    for (const y of [-41.8, -34.6]) line(0.18, [[-150, y], [150, y]], '#ececec'); line(0.2, [[-330, -100], [330, -100]], '#c8402e');
    // Terminal's paving, the tower's yard, the service road to the hangars and the cargo hall.
    B(PAVE, -108, -34, 108, 41); if (!VIEW || VIEW[3] > T + 28) for (let x = -108; x < 108; x += 2) dash(g, mid + x, T + 28, mid + x, T + 41, 0.05, 0, 0, '#b7a988'); for (let y = 30; y < 41; y += 2) dash(g, mid - 108, T + y, mid + 108, T + y, 0.05, 0, 0, '#b7a988'); g.fillStyle = PAVE; g.beginPath(); g.arc(...at(127, 14), 17, 0, TAU); g.fill(); B(PAVE, 104, 8, 116, 20);
    B('#565a5d', 192, 2, 284, 47); line(8, [[118, 52], [180, 52], [LINK, 52], [LINK, -34], [384, -58]]); line(8, [[-118, 52], [-160, 52], [-306, 52], [-306, -30]]); B('#6a6d70', -304, 16, -194, 50);
    // The one-way loop in front, the round garden and the avenue.
    line(13, [[-112, 47], [112, 47]]); line(8, [[-112, 47], [-120, 54], [-120, 66], [-110, 74], [-24, 74]]); line(8, [[112, 47], [120, 54], [120, 66], [110, 74], [24, 74]]);
    g.fillStyle = ROAD; g.beginPath(); g.arc(...at(0, 74), 22, 0, TAU); g.fill(); B(ROAD, -12.4, 90, -3, AV); B(ROAD, 3, 90, 12.4, AV); if (!S.walk) { B(ROAD, -12.4, AV, -3, AV + 45); B(ROAD, 3, AV, 12.4, AV + 45); } B('#4a6a30', -3, 96, 3, AV); g.fillStyle = '#4f7032'; g.beginPath(); g.arc(...at(0, 74), 13, 0, TAU); g.fill(); g.strokeStyle = '#e4dfd0'; g.lineWidth = 0.4; g.stroke();
    B('#565a5d', -106, 84, -26, 138); B('#565a5d', 26, 84, 106, 138); for (const k of [-1, 1]) { line(6, [[k * 12, 110], [k * 28, 110]]); for (const y of [96, 124]) for (let i = 0; i <= 24; i++) dash(g, mid + k * 66 - 33.6 + i * 2.8, T + y - 5, mid + k * 66 - 33.6 + i * 2.8, T + y + 5, 0.12, 0); }
    dash(g, mid - 112, T + 47, mid + 112, T + 47, 0.2); for (const x of [-7.7, 7.7]) dash(g, mid + x, T + 96, mid + x, T + AV, 0.18); for (const y of [40.7, 53.3]) dash(g, mid - 108, T + y, mid + 108, T + y, 0.16, 0);
    for (const k of [-1, 1]) { line(3, [[k * 60, 84], [k * 60, 78]], PAVE); line(3, [[k * 60, 70], [k * 60, 53.5]], PAVE); for (let i = 0; i < 7; i++) B('#e4e1d6', k * 60 - 1.6, 70.4 + i * 1.1, k * 60 + 1.6, 71 + i * 1.1); } for (const x of [-60, -32, 0, 32, 60]) for (let i = 0; i < 6; i++) B('#e4e1d6', x - 3 + i * 1.1, 40.8, x - 2.4 + i * 1.1, 53.4);
  });
  // On the map the runway is a strip of its own with its own picture; in the walk only the parts beyond the drawing.
  { const HL = lay.HL + 40, c = document.createElement('canvas'), W = (c.width = 4096), H = (c.height = 256), g = c.getContext('2d'), ku = W / (2 * HL), kv = H / 150; g.setTransform(ku, 0, 0, -kv, HL * ku, 75 * kv); R(g, '#56652f', -HL, -75, HL, 75); speckle(g, r, -HL, -75, HL, 75, 5000, GRASS, 4); strip(g, -HL, HL); for (const k of [-1, 1]) R(g, '#46494e', mid + k * LINK - 11.5, 22.5, mid + k * LINK + 11.5, 38);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; for (const [x, y, w, h, a, b, d, e] of [[0, 0, W, 34, 0, 0, 0, 34], [0, H - 34, W, 34, 0, H, 0, H - 34], [0, 0, 44, H, 0, 0, 44, 0], [W - 44, 0, 44, H, W, 0, W - 44, 0]]) { const q = g.createLinearGradient(a, b, d, e); q.addColorStop(0, '#000'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(x, y, w, h); }
    const lev = (u, v) => lay.level(u, v) - (Math.abs(u - mid) < HW + 60 && v > 38 ? (v - 38) * 0.4 : 0); // sinks away under the platform
    if (!S.walk) await skin(S, c, [-HL, -75, HL, 75], lev, [Math.round(HL / 12), 0], [-75, -62, -50, -38, 0, 38, 50, 62, 75], null, lay.show); else await skin(S, c, [-HL, -75, HL, 75], (u, v) => lev(u, v) + 0.12, [Math.round(HL / 12), 0], [-75, -38, 0, 38, 75], [mid - HW + 4, mid + HW - 4]); }
  S.start = [...at(-60, 87), -Math.PI / 2]; S.edge = [mid - 125, T + 14, mid + 125, T + AV - 6];
  await painted;
  // What drives: cars, a tap-tap and a bus round the loop, a baggage train between the planes.
  const loop = S.route([[-7.7, 196], [-7.7, 98], [-15, 89], [-21, 78], [-30, 74], [-108, 74], [-118, 67], [-118, 56], [-108, 49], [108, 49], [118, 56], [118, 67], [108, 74], [30, 74], [21, 78], [15, 89], [7.7, 98], [7.7, 196], [-7.7, 196]].map(([x, y]) => at(x, y)));
  const belt = S.route([[-140, -37.2], [140, -37.2], [-140, -37.2]].map(([x, y]) => at(x, y))), train = mover(S, (q) => { PROPS.tug.build(q); }, null), carts = [1, 2, 3].map(() => mover(S, (q) => PROPS.bagcart.build(q), null));
  const cars = [{ go: drivenCar(S, CARS[4]), l: loop, s: 40, v: 7 }, { go: drivenCar(S, '#e3b23c'), l: loop, s: 230, v: 6.6 }, { go: mover(S, (q) => PROPS.taptap.build(q), [5.4, 2.3]), l: loop, s: 420, v: 6.2, long: 1 }, { go: drivenCar(S, CARS[0]), l: loop, s: 590, v: 7.2 }];
  const drive = traffic(S, cars), air = (t) => { [train, ...carts].forEach((go, i) => { const [u, v, a] = belt(t * 4.2 + 200 - i * 3.45); go(u, v, S.ground(u, v) + 0.02, a); }); };
  const done = await S.finish({ move: (t) => { drive(t); air(t); } });
  return { ...done, ctx };
}
// A lorry seen from its own frame, as a building part (cab at +x).
function truckBody2(S, c) { truckBody(S, c); }
// A picture laid on a graded surface of its own instead of on the map's ground: `level(u, v)` gives its height.
async function skin(S, c, [u0, v0, u1, v1], level, [nu, nv], rows = null, hole = null, show = null) {
  const file = await new Promise((ok) => c.toBlob(ok)), img = new Image(), url = URL.createObjectURL(file); img.src = url; await img.decode(); c.width = 1;
  const map = new THREE.Texture(img); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.needsUpdate = true;
  const T = AIR.v, us = Array.from({ length: nu * 2 + 1 }, (_, i) => u0 + ((u1 - u0) * i) / (nu * 2)), vs = rows ?? [...new Set([v0, 60, 110, 170, 230, 280, T + 18, T + 20, T + 22, T + 24, T + 26, T + 28, 380, 440, 480, T + AIR.back - 16, T + AIR.back - 8, T + AIR.back, v1])];
  const P = [], uv = [], N = [], ix = [], w = us.length; vs.forEach((v, j) => us.forEach((u, i) => { P.push(u, 0, -v); N.push(0, 1, 0); uv.push((u - u0) / (u1 - u0), (v - v0) / (v1 - v0)); if (i && j && !(hole && us[i - 1] > hole[0] && u < hole[1])) { const k = j * w + i; ix.push(k - w - 1, k - w, k, k - w - 1, k, k - 1); } }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  if (show) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 4).fill(1), 4));
  const m = new THREE.Mesh(g, S.walk ? new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.96 }) : new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, vertexColors: !!show })); m.frustumCulled = false; m.renderOrder = -3; S.root.add(m);
  S.skins.push(() => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const u = a.getX(i), v = -a.getZ(i); a.setY(i, level(u, v)); if (show) g.attributes.color.setW(i, show(u, v)); } a.needsUpdate = true; if (show) g.attributes.color.needsUpdate = true; });
  const before = S.drop; S.drop = () => { before?.(); map.dispose(); m.material.dispose(); URL.revokeObjectURL(url); };
}

// ---------------------------------------------------------------------------
// The port at Port-au-Prince, on the quay that is already there: u runs along the quay's edge (west to east), v = 0 is
// the edge itself, v > 0 is land. Nothing is built in the sea and no mapped building stands under the drawing. The gate, the
// garden and the road stop before the ring highway (its middle runs at u = 173 beside the gate). East of u = 61 the quay
// is open to everyone: a dock for local boats on the small pier that is already there, reached by a path beside the sheds that
// does not pass the lorries. Kept free for later: the sheds' south roofs.
// ---------------------------------------------------------------------------
const PORT = { x0: -155, x1: 160, deep: 100, back: [20, 255, 150], gate: 140, road: [114, 134, 160], h: 3,
  way: [[122, 122.5], [17, 122.5], [10, 114], [10, 57], [3, 50], [-143, 50], [-150, 57], [-150, 74], [-143, 80.6], [2, 80.6], [10, 88], [10, 108], [17, 115.5], [122, 115.5], [127, 119]] }; // the lorries' way round // metres; h = the quay above the sea
// Soft ground round the port, laid where no mapped building stands: [u, v, radius] one after the other; and trees, [u, v].
const RIM = [-154,3,24,-157,8,15,-161,13,19,-157,18,22,-161,23,20,-160,28,21,-161,33,16,-157,38,22,-160,43,13,-160,48,19,-162,53,23,-155,58,19,-162,63,21,-160,68,20,-162,73,24,-157,78,17,-162,83,17,-155,88,16,-158,93,14,-162,98,7,-155,106,12,-150,100,16,-145,104,19,-140,103,15,-135,107,13,-130,102,17,-125,105,25,-120,104,15,-115,103,16,-110,102,18,-105,102,19,-100,105,16,-95,107,18,-90,107,21,-85,105,19,-80,104,21,-75,107,18,-70,105,16,-65,104,17,-60,102,18,-55,106,16,-50,100,19,-45,100,18,-40,100,14,-35,108,9,-30,105,12,-25,103,10,-20,100,8,0,99,7,5,100,6,1,100,6,7,130,7,5,140,16,11,135,12,16,137,14,16,137,14,19,142,15,19,147,20,21,152,23,15,157,22,17,162,13,20,167,24,20,172,21,13,177,13,13,182,24,12,187,25,14,192,18,19,197,22,13,202,18,19,207,18,13,212,20,18,217,21,14,222,17,14,227,18,19,232,17,12,237,25,15,242,24,13,247,15,15,252,14,20,258,20,25,261,25,30,258,15,35,258,15,40,260,19,45,259,19,50,261,17,55,261,13,60,257,20,65,256,22,70,257,16,75,260,18,80,255,23,85,261,22,90,262,17,95,263,12,100,261,9,105,261,6,110,254,11,115,255,11,120,255,13,125,259,10,130,256,10,135,256,9,140,256,8,155,255,9,153,250,12,150,245,15,156,240,8,150,235,14,154,230,11,151,225,14,151,220,14,151,215,13,154,210,10,158,205,7,153,200,12,149,195,13,153,190,12,151,185,13,156,180,9,153,175,12,158,170,7,155,165,10,152,160,12,153,155,11,154,150,10,155,145,10,158,4,8,157,8,8,158,12,6,157,16,8,158,20,5,158,24,7,158,28,7,157,32,8,159,36,5,157,40,5,157,44,8,158,48,7,158,52,6,157,56,7,157,60,6,158,64,6,158,68,5,158,72,5,157,76,8,158,80,7,157,84,5,158,88,7,159,92,5,158,96,5,158,100,8,155,104,5,153,108,7], RIM_TREES = [-131,109,38,261,14,221,97,259,-49,105,9,166,101,265,-1,103,73,265,123,259,85,265,-31,104,-137,105,-117,103,12,156,-71,105,-143,104,-49,112,-30,109,-60,106,8,148,-92,106,-44,104,-150,111,28,265,-84,111,23,267,-122,110,53,266,62,262,-108,111,107,262,125,265,43,266,14,212,10,197,15,205,-124,103,-117,108,14,230,95,267,-99,111,16,175,145,261,47,260];
const BOXES = ['#b5442f', '#1f5f8b', '#2c7a55', '#e0a526', '#e9e6dc', '#3f8a8c', '#d9713a', '#8d3f57', '#23405a'];
// A 40-foot container: ribbed walls, a frame with its eight corner blocks, doors with their lock rods. White: each copy brings its colour.
function shippingBox(S) {
  const L = 6.05, W = 1.2, H = 2.59, F = '#d9d9d9', rib = { ...N8, side: 'ribs', bay: 1.1, tiles: 1, floor: 2.6 };
  S.box(-L, -W, L, W, 0.12, H - 0.06, '#ffffff', { ...rib, topMat: 'ribs' });
  for (const y of [-W, W]) { S.box(-L, y - 0.05, L, y + 0.05, 0, 0.16, F, N8); S.box(-L, y - 0.05, L, y + 0.05, H - 0.12, H, F, N8); for (const x of [-L, L]) S.box(x - 0.08, y - 0.07, x + 0.08, y + 0.07, 0, H + 0.02, '#c4c4c4', N8); }
  S.box(L + 0.01, -W, L + 0.05, W, 0.1, H - 0.05, '#efefef', N8); for (const y of [-0.85, -0.3, 0.3, 0.85]) S.box(L + 0.05, y - 0.03, L + 0.11, y + 0.03, 0.15, H - 0.1, '#8f8f8f', N8); S.box(L + 0.05, -0.02, L + 0.07, 0.02, 0.1, H - 0.05, '#555555', N8);
}
// Copies of it: [u, v, height above the ground, angle, colour].
function boxStacks(S, list) {
  const X = new THREE.Matrix4(), tint = new THREE.Color(), ims = parts(S, shippingBox).map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, list.length); im.frustumCulled = im.castShadow = im.receiveShadow = false; list.forEach((b, i) => im.setColorAt(i, tint.set(b[4]))); S.root.add(im); return im; });
  S.skins.push(() => { list.forEach(([u, v, h, a], i) => { X.makeRotationY(a); X.setPosition(u, S.ground(u, v) + h, -v); for (const im of ims) im.setMatrixAt(i, X); }); for (const im of ims) im.instanceMatrix.needsUpdate = true; });
}
// One container on its own, to be carried about: put(u, v, height, angle).
function loose(S, color) {
  const g = new THREE.Group(), tint = new THREE.Color(color); for (const [k, m] of parts(S, shippingBox)) { const q = m.clone(); q.color.copy(tint); const o = new THREE.Mesh(k, q); o.frustumCulled = false; g.add(o); }
  S.root.add(g); return (u, v, h, a = 0) => { g.position.set(u, h, -v); g.rotation.y = a; };
}
const between = (K, t) => { let i = 1; while (i < K.length - 1 && K[i][0] < t) i++; const [a, x] = K[i - 1], [b, y] = K[i]; return x + (y - x) * soft((t - a) / (b - a)); };
// The cables of a crane: four lines from (u, v, top) down to the lifting frame.
function cables(S, dx, dy) {
  const l = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3)), new THREE.LineBasicMaterial({ color: '#2a2f33' })); l.frustumCulled = false; S.root.add(l);
  return (u, v, h0, h1) => { const p = l.geometry.attributes.position; [[-dx, -dy], [dx, -dy], [dx, dy], [-dx, dy]].forEach(([a, b], i) => { p.setXYZ(i * 2, u + a, h1, -v - b); p.setXYZ(i * 2 + 1, u + a, h0, -v - b); }); p.needsUpdate = true; };
}
// A lattice girder along y between two heights.
const lattice = (S, x, y0, y1, h0, h1, c, n, t = 0.16) => { for (const h of [h0, h1]) S.box(x - t * 1.4, y0, x + t * 1.4, y1, h - t * 1.6, h + t * 1.6, c, N8); for (let i = 0; i < n; i++) { const a = y0 + ((y1 - y0) * i) / n, b = y0 + ((y1 - y0) * (i + 1)) / n; S.pipe([x, a, i % 2 ? h1 : h0], [x, b, i % 2 ? h0 : h1], t * 0.8, c, 5); S.pipe([x, b, h0], [x, b, h1], t * 0.6, c, 5); } };
// A quay crane: four legs on rails, a long arm over the ship held by a mast, a machine house, a cab under the arm.
function quayCrane(S, u) {
  const B = '#14507a', W = '#f7f3ea', C = '#c8102e', Y0 = 3.5, Y1 = 21.5, A = 28, box = (a, b, c, d, e, f, k, o = N8) => S.box(a, b, c, d, e, f, k, o);
  S.stand(u, 12);
  const y = (v) => v - 12, P = (a, b, h0, h1, r, c) => S.pipe([a[0], y(a[1]), h0], [b[0], y(b[1]), h1], r, c, 8);
  for (const v of [Y0, Y1]) {
    box(-9.5, y(v) - 0.75, 9.5, y(v) + 0.75, 1.3, 2.7, B); for (const x of [-8, 8]) { box(x - 2.6, y(v) - 0.6, x + 2.6, y(v) + 0.6, 0.55, 1.4, '#e0a526'); for (const k of [-1.9, -0.7, 0.7, 1.9]) S.round(x + k, y(v), 0.42, 0.42, 0.06, 0.62, '#2a2f33', { n: 8, foot: false }); }
    for (const x of [-8, 8]) { const t = x < 0 ? 1 : -1; for (let i = 0; i < 6; i++) { const a = 2.6 + ((A - 2.6) * i) / 6, b = 2.6 + ((A - 2.6) * (i + 1)) / 6, w = 0.75 - i * 0.035, sx = x + t * i * 0.35; S.quad('plain', [[sx - w, y(v) - w, a], [sx + w, y(v) - w, a], [sx + w + t * 0.35, y(v) - w, b], [sx - w + t * 0.35, y(v) - w, b]], B); S.quad('plain', [[sx + w, y(v) + w, a], [sx - w, y(v) + w, a], [sx - w + t * 0.35, y(v) + w, b], [sx + w + t * 0.35, y(v) + w, b]], B); for (const k of [-1, 1]) S.quad('plain', [[sx + k * w, y(v) - w, a], [sx + k * w, y(v) + w, a], [sx + k * w + t * 0.35, y(v) + w, b], [sx + k * w + t * 0.35, y(v) - w, b]], B, null, [0.82, 0.82, 0.9, 0.9]); } }
    box(-6.6, y(v) - 0.7, 6.6, y(v) + 0.7, A - 0.8, A + 0.9, B); box(-7.4, y(v) - 0.45, 7.4, y(v) + 0.45, 12.6, 13.7, B);
  }
  for (const x of [-6.8, 6.8]) { box(x - 0.45, y(Y0), x + 0.45, y(Y1), 12.6, 13.8, B); P([x, Y0], [x, Y1], 13.6, A - 0.5, 0.3, B); P([x, Y1], [x, 12.5], 2.8, 12.6, 0.24, B); P([x, Y0], [x, 12.5], 2.8, 12.6, 0.24, B); }
  // The arm: two lattice girders, white over the water with red bands, blue over the quay.
  for (const x of [-2.5, 2.5]) { lattice(S, x, y(-31), y(1), A + 1.2, A + 3.4, W, 10, 0.2); lattice(S, x, y(1), y(35), A + 1.2, A + 3.4, B, 10, 0.2); }
  for (let i = 0; i <= 11; i++) { const v = -31 + i * 6; box(-2.7, y(v) - 0.16, 2.7, y(v) + 0.16, A + 3.2, A + 3.6, v < 1 ? W : B); } for (const v of [-31, -29.4, -27.8]) for (const x of [-2.5, 2.5]) box(x - 0.36, y(v) - 0.4, x + 0.36, y(v) + 0.4, A + 0.8, A + 3.85, C);
  S.quad('plain', [[2.9, y(-31), A + 3.62], [3.9, y(-31), A + 3.62], [3.9, y(35), A + 3.62], [2.9, y(35), A + 3.62]], '#aeb6ba'); for (const h of [0.55, 1.05]) S.pipe([3.9, y(-31), A + 3.6 + h], [3.9, y(35), A + 3.6 + h], 0.05, '#e0a526', 4);
  // Mast and stays.
  const M = A + 18; for (const x of [-1, 1]) { P([x * 5.6, Y0], [x * 1.2, Y0 + 1], A + 0.8, M, 0.42, B); P([x * 5.6, Y1], [x * 1.2, Y0 + 1.6], A + 0.8, M, 0.28, B); for (const v of [-12, -28]) P([x * 1.1, Y0 + 1], [x * 2.5, v], M, A + 3.6, 0.13, W); P([x * 1.1, Y0 + 1], [x * 2.5, 33], M, A + 3.6, 0.13, B); }
  box(-1.9, y(Y0) + 0.2, 1.9, y(Y0) + 2, M - 0.5, M + 0.7, C); box(-3.4, y(Y0) + 0.6, 3.4, y(Y0) + 1.4, A + 9.6, A + 10.3, B); S.pipe([0, y(4.5), M], [0, y(4.5), M + 3], 0.07, W, 5);
  // Machine house with a small pitched roof, its sign, stairs up one leg.
  box(-3.6, y(23), 3.6, y(33), A + 3.7, A + 7.4, W, { ...N8, side: 'ribs', bay: 1.2, tiles: 1, floor: 4, top: null }); S.gable(-3.6, y(23), 3.6, y(33), A + 7.4, 1.3, C, { along: 'y', over: 0.5, wall: W });
  box(-2.86, y(4), 2.86, y(20), A + 0.95, A + 3.55, W); for (const k of [-1, 1]) S.sign('Pò Pòtoprens', k * 2.95, y(k < 0 ? 20 : 4), k * 2.95, y(k < 0 ? 4 : 20), A + 1.0, A + 3.5, { bg: '#f7f3ea', ink: '#14507a' });
  for (let i = 0; i < 7; i++) { const a = 2.8 + i * 3.5, k = i % 2; S.pipe([-9.4, y(Y1) + (k ? 2.6 : -2.6), a], [-9.4, y(Y1) + (k ? -2.6 : 2.6), a + 3.5], 0.14, '#e0a526', 4); box(-10, y(Y1) + (k ? -3.6 : 2.6), -8.6, y(Y1) + (k ? -2.6 : 3.6), a + 3.4, a + 3.55, '#aeb6ba'); }
  S.foot([[-9.5, y(Y0) - 1], [9.5, y(Y0) - 1], [9.5, y(Y0) + 1], [-9.5, y(Y0) + 1]], 3); S.foot([[-9.5, y(Y1) - 1], [9.5, y(Y1) - 1], [9.5, y(Y1) + 1], [-9.5, y(Y1) + 1]], 3); for (const x of [-7, 7]) for (const v of [Y0, Y1]) S.foot([[x - 0.5, y(v) - 0.5], [x + 0.5, y(v) - 0.5], [x + 0.5, y(v) + 0.5], [x - 0.5, y(v) + 0.5]], A);
  // What runs along the arm: trolley, driver's cab, cables, the lifting frame, and sometimes a container.
  const trolley = mover(S, (q) => { slab(q, -2.4, -2, 2.4, 2, -0.5, 0, '#e0a526'); q.box(-3.4, 2.2, -1.2, 5, -3.1, -0.4, '#7fa8b8', { ...N8, side: 'glass', top: '#f7f3ea' }); slab(q, -3.5, 2.1, -1.1, 5.1, -3.3, -3.05, '#f7f3ea'); for (const x of [-3.4, -1.2]) for (const v of [2.2, 5]) q.pipe([x, v, -3.1], [x, v, -0.3], 0.06, '#f7f3ea', 4); });
  const spread = mover(S, (q) => { slab(q, -6, -0.35, 6, 0.35, 0.1, 0.5, '#e0a526'); for (const x of [-5.9, 5.9]) slab(q, x - 0.2, -1.2, x + 0.2, 1.2, -0.05, 0.35, '#e0a526'); slab(q, -1.6, -0.9, 1.6, 0.9, 0.5, 1.1, '#c98a12'); });
  const put = loose(S, BOXES[u > 0 ? 6 : 0]), line = cables(S, 1.4, 0.8), haul = mover(S, lorry(u > 0 ? '#1c5fa8' : '#f4f2ec', null), [15, 2.8]);
  // One turn, 104 s: a container goes from the ship onto a lorry, the lorry takes it round the quay (customs look at it), and
  // the crane puts it back on board. So nothing appears or disappears. The two cranes take turns.
  const SHIP = -11, LAND = 29.5, HI = 19, ship = 10, land = 1.15, V = [[0, SHIP], [10, SHIP], [19, LAND], [88, LAND], [97, SHIP], [104, SHIP]], H = [[0, ship], [5, ship], [11, HI], [18, HI], [25, land], [28, land], [33, HI], [75, HI], [81, land], [84, land], [90, HI], [97, HI], [103, ship], [104, ship]];
  // The lorry's way: an oval, 66 m long, 11.5 m wide, driven to the west along v = 29.5.
  const RR = 5.75, SL = 66, LOOP = SL * 2 + TAU * RR, way = (d) => { d = ((d % LOOP) + LOOP) % LOOP; const x1 = u + 36, x0 = x1 - SL, m = LAND + RR; if (d < SL) return [x1 - d, LAND]; d -= SL; if (d < Math.PI * RR) { const a = d / RR; return [x0 - Math.sin(a) * RR, m - Math.cos(a) * RR]; } d -= Math.PI * RR; if (d < SL) return [x0 + d, m + RR]; const a = (d - SL) / RR; return [x1 + Math.sin(a) * RR, m + Math.cos(a) * RR]; };
  return (t) => {
    const s = (((t + (u > 0 ? 52 : 0)) % 104) + 104) % 104, v = between(V, s), h = between(H, s), g = S.ground(u, 12);
    trolley(u, v, g + A + 1, 0); spread(u, v, g + h + 2.7, 0); line(u, v, g + h + 3.7, g + A + 0.6);
    // The lorry stands so that the middle of its trailer (3.6 m behind) is under the crane.
    const d = 39.6 + LOOP * soft((s - 30) / 43), p = way(d - 4.5), q = way(d + 4.5), an = Math.atan2(q[1] - p[1], q[0] - p[0]), lu = (p[0] + q[0]) / 2, lv = (p[1] + q[1]) / 2; haul(lu, lv, g + 0.02, an);
    if (s > 26 && s < 82.5) put(lu - Math.cos(an) * 3.6, lv - Math.sin(an) * 3.6, g + land, an); else put(u, v, g + h, Math.PI);
  };
}
// A container lorry; without a load it is an open trailer.
const lorry = (cab, load) => (q) => { q.box(3.2, -1.2, 5.5, 1.2, 0.6, 2.0, cab, N8); q.box(3.25, -1.15, 5.2, 1.15, 2.0, 2.95, '#26313a', { ...N8, side: 'glass', top: cab }); q.box(5.48, -1.0, 5.58, 1.0, 0.55, 0.95, '#3b4146', N8); for (const y of [-0.85, 0.85]) q.box(5.5, y - 0.18, 5.6, y + 0.18, 1.05, 1.3, '#fff7dd', N8); q.box(-9.6, -0.5, 5, 0.5, 0.75, 1.1, '#2a2c2f', N8); for (const x of [-9.2, -3.6, 2]) q.box(x - 0.2, -1.2, x + 0.2, 1.2, 0.95, 1.12, '#2a2c2f', N8); wheels(q, [-8.7, -7.5, -6.3, 2.0, 4.5], 1.0, 0.5); if (load) { q.box(-9.6, -1.22, 2.4, 1.22, 1.15, 3.75, load, { ...N8, side: 'ribs', topMat: 'ribs', bay: 1.1, tiles: 1, floor: 2.6 }); for (const x of [-9.6, 2.4]) for (const y of [-1.2, 1.2]) q.box(x - 0.1, y - 0.08, x + 0.1, y + 0.08, 1.12, 3.8, '#c9c4b8', N8); } };
// A forklift with its driver, carrying a pallet of sacks.
const forklift = (S) => {
  const Y = '#e0a526', D = '#2a2f33'; S.box(-1.25, -0.6, 0.55, 0.6, 0.3, 0.95, Y, N8); S.loft([[-1.5, 0, 0.75, 0.45, 0.3], [-1.35, 0, 0.8, 0.58, 0.45], [-0.75, 0, 0.8, 0.58, 0.45]], D, { n: 8 }); wheels(S, [-0.95, 0.45], 0.55, 0.3);
  for (const x of [-0.75, 0.5]) for (const y of [-0.52, 0.52]) S.pipe([x, y, 0.95], [x * 0.85, y * 0.95, 2.15], 0.04, D, 5); slab(S, -0.72, -0.56, 0.5, 0.56, 2.13, 2.2, Y); for (const y of [-0.3, 0.3]) { S.box(0.72, y - 0.06, 0.86, y + 0.06, 0.12, 2.5, D, N8); S.box(0.86, y - 0.07, 2.0, y + 0.07, 0.1, 0.17, '#6b7378', N8); } S.box(0.74, -0.36, 0.84, 0.36, 2.42, 2.52, D, N8);
  S.box(-0.35, -0.24, 0.15, 0.24, 0.95, 1.5, '#f08a24', N8); S.round(-0.1, 0, 0.12, 0.12, 1.52, 1.74, '#5a3a28', { n: 8, foot: false }); S.round(-0.1, 0, 0.17, 0.07, 1.72, 1.88, '#f4f2ec', { n: 8, foot: false, lid: '#f4f2ec' }); goods(S, 1.45, 0, 0.17, 3);
};
// A pallet of sacks: rice, coffee, cement, whatever comes and goes.
const goods = (S, x, y, z, layers = 4) => { for (const k of [-0.45, 0, 0.45]) S.box(x - 0.55, y + k - 0.05, x + 0.55, y + k + 0.05, z, z + 0.1, '#8a6a44', N8); slab(S, x - 0.58, y - 0.55, x + 0.58, y + 0.55, z + 0.1, z + 0.14, '#a9834f'); for (let k = 0; k < layers; k++) for (const j of [-0.36, 0, 0.36]) { const h = z + 0.27 + k * 0.24, c = (k + (j > 0 ? 1 : 0)) % 2 ? '#e9dfc6' : '#dccfae', q = [[-0.55, 0.06, 0.03], [-0.42, 0.17, 0.13], [0.42, 0.17, 0.13], [0.55, 0.06, 0.03]]; S.loft(q.map(([a, w, t]) => [x + a, y + j, h, w, t]), c, { n: 6 }); } };
// A yard crane on rubber wheels, over the stacks from v0 to v1. It moves one container between the places `a` and `b` ([v, height]).
function yardCrane(S, u, v0, v1, a, b, color, late) {
  const c = '#e0a526', H = 15.5, m = (v0 + v1) / 2, w = (v1 - v0) / 2; S.stand(u, m);
  for (const y of [-w, w]) { S.box(-6, y - 0.6, 6, y + 0.6, 1.3, 2.3, c, N8); for (const x of [-4.8, 4.8]) for (const k of [-0.75, 0.75]) wheels({ walk: false, box: (a, b, e, f, g, h, col, o) => S.box(a, b * 0.3 + y, e, f * 0.3 + y, g, h, col, o) }, [x + k], 1, 0.62); for (const x of [-3.6, 3.6]) S.box(x - 0.45, y - 0.45, x + 0.45, y + 0.45, 2.2, H, c, N8); S.box(-3.6, y - 0.35, 3.6, y + 0.35, H - 1.1, H - 0.1, c, N8); S.pipe([-3.6, y, 2.4], [3.6, y, 8.8], 0.16, c, 5); S.pipe([3.6, y, 8.8], [-3.6, y, H - 1], 0.16, c, 5); S.foot([[-6, y - 0.6], [6, y - 0.6], [6, y + 0.6], [-6, y + 0.6]], 2.4); }
  for (const x of [-3.2, 3.2]) { S.box(x - 0.4, -w - 1.4, x + 0.4, w + 1.4, H, H + 1.5, c, N8); S.foot([[x - 0.5, -w], [x + 0.5, -w], [x + 0.5, w], [x - 0.5, w]], H); } S.box(-3.4, -w - 1.6, 3.4, -w - 1.2, H, H + 1.5, '#f7f3ea', N8); S.box(-3.4, w + 1.2, 3.4, w + 1.6, H, H + 1.5, '#f7f3ea', N8);
  for (const k of [-1, 1]) S.pipe([-4.2, w * k, 0.9], [-4.2, w * k, 1.6], 0.16, '#f08a24', 6); for (let i = 0; i < 9; i++) for (const k of [-0.25, 0.25]) if (!(i % 1)) S.pipe([-3.6 + k, -w - 0.52, 2.4 + i * 1.4], [-3.6 + k, -w - 0.52, 3.8 + i * 1.4], 0.035, '#f7f3ea', 4);
  const trolley = mover(S, (q) => { q.box(-2.8, -1.6, 2.8, 1.6, 1.5, 2.7, '#f7f3ea', N8); slab(q, -3.6, -1.7, 3.6, 1.7, 1.2, 1.5, '#c98a12'); q.box(-3, -4.2, -0.8, -1.8, -2.5, 0, '#7fa8b8', { ...N8, side: 'glass', top: '#f7f3ea' }); slab(q, -3.1, -4.3, -0.7, -1.7, -2.7, -2.45, '#f7f3ea'); }), spread = mover(S, (q) => { slab(q, -6, -0.35, 6, 0.35, 0.1, 0.45, '#c98a12'); for (const x of [-5.9, 5.9]) slab(q, x - 0.2, -1.2, x + 0.2, 1.2, -0.05, 0.35, '#c98a12'); });
  const line = cables(S, 1.5, 0.6), put = loose(S, color), UP = H - 3.9;
  // 40 s there, 40 s back: down, lift, across, down, up again.
  const V = [[0, a[0]], [11, a[0]], [18, b[0]], [51, b[0]], [58, a[0]], [80, a[0]]], Z = [[0, UP], [5, a[1]], [7, a[1]], [12, UP], [18, UP], [23, b[1]], [25, b[1]], [30, UP], [40, UP], [45, b[1]], [47, b[1]], [52, UP], [58, UP], [63, a[1]], [65, a[1]], [70, UP], [80, UP]];
  return (t) => { const s = (((t + late) % 80) + 80) % 80, v = between(V, s), h = between(Z, s), g = S.ground(u, m); trolley(u, v, g + H, 0); spread(u, v, g + h + 2.6, 0); line(u, v, g + h + 3.05, g + H + 1.3); const held = (s > 6 && s < 24) || (s > 46 && s < 64), at = s <= 6 || s >= 64 ? a : b; if (held) put(u, v, g + h); else put(u, at[0], g + at[1]); };
}
// A long house in the way of the gingerbread houses: open galleries on two floors, a flared red roof, painted gables with
// white fretwork, a clock tower. Front to -y. The airport's terminal is its big sister.
function harbourHouse(S, small) {
  const CLAY = '#b5523a', WHITE = '#fbf7ee', WOOD = '#c08a55', SUNNY = '#f2c66d', CORAL = '#e58a6a', SEA = '#3f8a8c', CREAM = '#f7ead0', HX = 42, D = 9, G = 13.4, Z = 0.6, F2 = 5, E = 9.2, RIDGE = 6.6;
  S.plinth(-HX - 1, -G - 0.6, HX + 1, G + 0.6, Z, '#cfc3ab');
  for (const [a, b, c] of [[-HX, -15, CORAL], [-15, 15, SUNNY], [15, HX, SEA]]) S.box(a, -D, b, D, Z, E + 0.6, c, { side: 'rooms', floor: 4.4, top: null });
  const N = 24, st = (2 * HX) / N, arch = (x, y, z, k) => { let p = [0, -1.3]; for (let i = 1; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2), q = [1.7 * (1 - Math.cos(a)), -1.3 * (1 - Math.sin(a))]; S.quad('plain', [[x + k * p[0], y, z + p[1]], [x + k * q[0], y, z + q[1]], [x + k * q[0], y, z], [x + k * p[0], y, z]], WHITE); p = q; } };
  for (const s of [-1, 1]) {
    const y = s * (G - 0.3); S.box(-HX, Math.min(y, s * D), HX, Math.max(y, s * D), F2 - 0.4, F2, '#efe4cb', N8); rail(S, -HX, HX, y, F2, WHITE); S.box(-HX, y - 0.14, HX, y + 0.14, E - 0.3, E + 0.1, WHITE, N8);
    for (let i = 0; i <= N; i++) { const x = -HX + i * st; S.box(x - 0.17, y - 0.17, x + 0.17, y + 0.17, Z, E, WHITE, { ...N8, top: null }); for (const k of [-1, 1]) if (i + k >= 0 && i + k <= N) { arch(x, y, F2 - 0.35, k); arch(x, y, E - 0.25, k); } }
    for (const [x, w] of [[0, 5], [-28, 3], [28, 3]]) for (let i = 0; i < 4; i++) S.box(x - w, Math.min(s * (G + 0.5), s * (G + 2.1 - i * 0.4)), x + w, Math.max(s * (G + 0.5), s * (G + 2.1 - i * 0.4)), -1, 0.15 * (i + 1), i % 2 ? '#d8cbb0' : '#e2d6bd', N8), S.floor(x - w, Math.min(s * (G + 0.5), s * (G + 2.1 - i * 0.4)), x + w, Math.max(s * (G + 0.5), s * (G + 2.1 - i * 0.4)), 0.15 * (i + 1));
  }
  // Four flared slopes with a wooden underside and a white fretwork edge.
  const XE = HX + 3.4, YE = G + 2.4, fl = (s) => s ** 1.25, long = (k) => (t, s, d = 0) => [t * (XE - 15 * s), k * YE * (1 - s), E + RIDGE * fl(s) + d], end = (k) => (t, s, d = 0) => [k * (XE - 15 * s), t * YE * (1 - s), E + RIDGE * fl(s) + d];
  for (const [f, n, len] of [[long(1), 20, 91], [long(-1), 20, 91], [end(1), 8, 31], [end(-1), 8, 31]]) { const M = 6, q = (i, j, d) => f(-1 + (2 * i) / n, j / M, d); for (let i = 0; i < n; i++) { for (let j = 0; j < M; j++) { const a = (i / n) * (len / 2.4), b = ((i + 1) / n) * (len / 2.4); S.quad('ribs', [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], CLAY, [[a, j / 3], [b, j / 3], [b, (j + 1) / 3], [a, (j + 1) / 3]]); if (j < 2) S.quad('plain', [q(i, j, -0.5), q(i + 1, j, -0.5), q(i + 1, j + 1, -0.5), q(i, j + 1, -0.5)], WOOD); }
    S.quad('plain', [q(i, 0, -0.6), q(i + 1, 0, -0.6), q(i + 1, 0, 0.1), q(i, 0, 0.1)], WHITE); const m = Math.round(len / n / 1.1), A = q(i, 0, -0.56), B = q(i + 1, 0, -0.56), at = (t, d) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + d]; for (let k = 0; k < m; k++) S.quad('plain', [at(k / m, 0), at((k + 1) / m, 0), at((k + 0.72) / m, -0.45), at((k + 0.28) / m, -0.45)], WHITE); } }
  S.foot([[-XE, -YE], [XE, -YE], [XE, YE], [-XE, YE]], E); S.foot([[-28, -2], [28, -2], [28, 2], [-28, 2]], E + RIDGE);
  // Painted gables over the doors, front and back.
  for (const k of [-1, 1]) for (const [x, w, rise, c] of [[0, 8, 7.2, SUNNY], [-28, 4.8, 4.8, SEA], [28, 4.8, 4.8, CORAL]]) {
    const y = k * (YE + 0.3), z = E + 0.1, o = 0.9, e = (o * rise) / w, front = y + k * 0.8, roofY = (h) => { const q = clamp((h - E) / RIDGE, 0, 1); return Math.max(0, YE * (1 - q ** (1 / 1.25)) - 0.7); };
    S.quad('plain', [[x - w, y, z], [x + w, y, z], [x, y, z + rise]], c); S.quad('plain', [[x - w, y - k * 0.2, z - 0.7], [x + w, y - k * 0.2, z - 0.7], [x + w, y - k * 0.2, z + 0.1], [x - w, y - k * 0.2, z + 0.1]], WHITE);
    for (const s of [-1, 1]) { const L = 7, P = (t, d = 0) => [x + s * (w + o) * (1 - t), front, z - e + (rise + e) * t + d], B = (t) => { const p = P(t, 0.1); return [p[0], k * roofY(p[2]), p[2]]; }, l = (t) => Math.abs(front - B(t)[1]) / 2.4; for (let i = 0; i < L; i++) { const a = i / L, b = (i + 1) / L; S.quad('ribs', [P(a, 0.1), B(a), B(b), P(b, 0.1)], CLAY, [[0, a * 1.5], [l(a), a * 1.5], [l(b), b * 1.5], [0, b * 1.5]]); } S.quad('plain', [P(0, -0.5), P(1, -0.5), P(1, 0.16), P(0, 0.16)], WHITE); const n = Math.round(w * 1.8); for (let i = 0; i < n; i++) S.quad('plain', [P(i / n, -0.48), P((i + 1) / n, -0.48), P((i + 0.75) / n, -0.95), P((i + 0.25) / n, -0.95)], WHITE); }
    const R = w * 0.46, cy = y + k * 0.07, cz = z + rise * 0.12, ray = (t, d, off = 0) => [x + Math.cos(t) * d, cy + off, cz + Math.sin(t) * d]; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI, b = ((i + 1) / 10) * Math.PI; S.quad('glass', [[x, cy, cz], ray(a, R), ray(b, R)], '#5f8694'); S.quad('plain', [ray(a, R, k * 0.03), ray(b, R, k * 0.03), ray(b, R + 0.28, k * 0.03), ray(a, R + 0.28, k * 0.03)], WHITE); } for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI, d = 0.07; S.quad('plain', [ray(a - d / 2, 0.6, k * 0.04), ray(a - d / 6, R, k * 0.04), ray(a + d / 6, R, k * 0.04), ray(a + d / 2, 0.6, k * 0.04)], WHITE); }
    S.pipe([x, front, z + rise - 0.8], [x, front, z + rise + 1.6], 0.1, WHITE, 6); for (const s of [-1, 1]) S.pipe([x + s * (w - 0.5), y - k * 0.3, -1], [x + s * (w - 0.5), y - k * 0.3, z], 0.18, WHITE, 8);
  }
  for (const k of [-1, 1]) { const y = k * (YE + 0.45), s = (t, x, w, h0, h1, bg) => S.sign(t, x + k * w, y, x - k * w, y, h0, h1, { bg }); s('Pò Pòtoprens', 0, 6.6, E - 1.7, E - 0.1, '#14507a'); s('  Administrasyon Ladwàn  ', -28, 4.7, E - 1.75, E - 0.4, '#2c7a55'); }
  // The clock tower on the ridge: louvred lantern, four clocks, a steep roof with a lamp for the ships.
  const T = E + RIDGE - 2.4, w = 3.6; S.box(-w, -w, w, w, T, T + 9, CREAM, { ...N8, top: null }); for (const h of [T + 3, T + 8.6]) S.box(-w - 0.35, -w - 0.35, w + 0.35, w + 0.35, h, h + 0.4, WHITE, N8); for (const x of [-w, w]) for (const y of [-w, w]) S.box(x - 0.28, y - 0.28, x + 0.28, y + 0.28, T, T + 9, WHITE, N8);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const o = w + 0.06, q = (a, h, off = 0) => [dx * (o + off) - dy * a, dy * (o + off) + dx * a, h], cz = T + 6; for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, b = ((i + 1) / 20) * TAU; S.quad('plain', [q(0, cz), q(Math.cos(a) * 1.75, cz + Math.sin(a) * 1.75), q(Math.cos(b) * 1.75, cz + Math.sin(b) * 1.75)], '#ffffff'); S.quad('plain', [q(Math.cos(a) * 1.75, cz + Math.sin(a) * 1.75), q(Math.cos(b) * 1.75, cz + Math.sin(b) * 1.75), q(Math.cos(b) * 2.05, cz + Math.sin(b) * 2.05), q(Math.cos(a) * 2.05, cz + Math.sin(a) * 2.05)], '#14507a'); } for (const [an, l, t] of [[1.05, 1.0, 0.12], [2.62, 1.45, 0.08]]) { const c = Math.cos(an), k = Math.sin(an); S.quad('plain', [q(-k * t, cz + c * t, 0.04), q(k * t, cz - c * t, 0.04), q(c * l + k * t * 0.4, cz + k * l - c * t * 0.4, 0.04), q(c * l - k * t * 0.4, cz + k * l + c * t * 0.4, 0.04)], '#23303a'); } for (let i = 0; i < 5; i++) S.quad('plain', [q(-1.9, T + 1.1 + i * 0.36, 0.02), q(1.9, T + 1.1 + i * 0.36, 0.02), q(1.9, T + 1.32 + i * 0.36, 0.02), q(-1.9, T + 1.32 + i * 0.36, 0.02)], '#7d9a94'); }
  { const R0 = 4.9, z = T + 8.9; for (let j = 0; j < 5; j++) { const r0 = R0 * (1 - j / 5) ** 1.35, r1 = R0 * (1 - (j + 1) / 5) ** 1.35, a = z + j * 1.25, b = a + 1.25; for (const [ux, uy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const p = (r, s, h) => [ux * r - uy * r * s, uy * r + ux * r * s, h]; S.quad('ribs', [p(r0, -1, a), p(r0, 1, a), p(Math.max(r1, 0.35), 1, b), p(Math.max(r1, 0.35), -1, b)], CLAY, [[0, 0], [r0 / 1.2, 0], [r0 / 1.2, 0.5], [0, 0.5]]); } } S.round(0, 0, 0.5, 0.5, z + 6.2, z + 7.4, '#fff3cf', { n: 10, foot: false, dark: 1 }); S.round(0, 0, 0.75, 0.1, z + 7.4, z + 8.2, CLAY, { n: 10, foot: false }); S.pipe([0, 0, z + 8], [0, 0, z + 10.5], 0.07, WHITE, 5); S.foot([[-w, -w], [w, -w], [w, w], [-w, w]], T + 13); }
}
// A shed for goods that cannot stay in the sun or the rain: shaded loading galleries on both long sides, vents along the ridge.
function goodsShed(S, u, v, n, wall, trim, small) {
  const CLAY = '#b5523a', WHITE = '#fbf7ee', X = 31.5, D = 12, G = 16; S.seat(u, v, 0, X, G); S.plinth(-X - 0.5, -G, X + 0.5, G, 0.9, '#b8b2a4');
  S.box(-X, -D, X, D, 0.9, 8, wall, { side: 'ribs', bay: 1.2, tiles: 1, floor: 8, top: null }); S.box(-X - 0.06, -D - 0.06, X + 0.06, D + 0.06, 6.6, 7.3, trim, { ...N8, top: null });
  // The roof in two levels, with an open row of louvres between them.
  const t = (2 * X) / 2.4, z = (y) => 7.6 + (1 - Math.abs(y) / D) * 4.2; for (const k of [-1, 1]) { S.quad('ribs', [[-X - 1.4, k * (G + 0.6), 5.9], [X + 1.4, k * (G + 0.6), 5.9], [X + 1.4, k * 3.4, z(3.4)], [-X - 1.4, k * 3.4, z(3.4)]], CLAY, [[0, 0], [t, 0], [t, 1.6], [0, 1.6]]); S.quad('ribs', [[-X + 3, k * 4.6, z(3.4) + 1.1], [X - 3, k * 4.6, z(3.4) + 1.1], [X - 3, 0, z(0) + 2], [-X + 3, 0, z(0) + 2]], CLAY, [[0, 0], [t, 0], [t, 0.5], [0, 0.5]]); S.quad('ribs', [[-X + 3.4, k * 3.4, z(3.4) - 0.1], [X - 3.4, k * 3.4, z(3.4) - 0.1], [X - 3.4, k * 3.4, z(3.4) + 1.5], [-X + 3.4, k * 3.4, z(3.4) + 1.5]], '#dfe5e0', [[0, 0], [0, 6], [0.6, 6], [0.6, 0]]);
    S.quad('plain', [[-X - 1.4, k * (G + 0.62), 5.4], [X + 1.4, k * (G + 0.62), 5.4], [X + 1.4, k * (G + 0.62), 6.0], [-X - 1.4, k * (G + 0.62), 6.0]], WHITE); for (let i = 0; i < 46; i++) { const a = -X - 1.3 + i * 1.42; S.quad('plain', [[a, k * (G + 0.62), 5.42], [a + 1.42, k * (G + 0.62), 5.42], [a + 1.02, k * (G + 0.62), 4.98], [a + 0.4, k * (G + 0.62), 4.98]], WHITE); }
    for (let i = 0; i <= 9; i++) { const x = -X + 0.4 + (i * (2 * X - 0.8)) / 9; S.box(x - 0.16, k * (G - 0.4) - 0.16, x + 0.16, k * (G - 0.4) + 0.16, 0.9, 5.9, WHITE, { ...N8, top: null }); S.pipe([x, k * (G - 0.4), 4.2], [x, k * (D + 0.8), 6.2], 0.08, WHITE, 5); }
    for (let i = 0; i < 6; i++) { const x = -26 + i * 10.4; S.box(x - 2.3, k * D - 0.14, x + 2.3, k * D + 0.14, 0.95, 5.1, i % 2 ? '#dfe5e6' : trim, { ...N8, side: 'ribs', bay: 0.6, tiles: 1, floor: 1 }); S.box(x - 2.55, k * D - 0.1, x + 2.55, k * D + 0.1, 5.1, 5.4, '#33505c', N8); for (const e of [-2.5, 2.5]) S.box(x + e - 0.14, k * D - 0.2, x + e + 0.14, k * D + 0.2, 0.9, 5.2, '#e0a526', N8); S.sign(`${i + 1}`, x - k * -0.55, k * (D + 0.16), x - k * 0.55, k * (D + 0.16), 5.45, 6.5, { bg: '#33505c' }); for (const e of [-1.4, 1.4]) S.box(x + e - 0.3, k * (G + 0.02) - 0.14, x + e + 0.3, k * (G + 0.02) + 0.14, 0.3, 0.85, '#24282b', N8); S.pipe([x + 3.4, k * D, 4.7], [x + 3.4, k * (D + 0.7), 4.5], 0.05, '#3d474d', 5); S.round(x + 3.4, k * (D + 0.7), 0.26, 0.1, 4.3, 4.55, '#33505c', { n: 8, foot: false }); if ((i + (k > 0 ? 1 : 0) + n) % 2) for (let j = 0; j < (small ? 1 : 2); j++) goods(S, x - 3.6 - j * 1.35, k * (D + 0.95), 0.9, 3 + ((i + j) % 3)); } }
  for (const s of [-1, 1]) { const x = s * X; S.quad('plain', [[x, -D, 8], [x, D, 8], [x, 3.4, z(3.4)], [x, -3.4, z(3.4)]], WHITE); S.quad('ribs', [[s * (X - 3.3), -3.4, z(3.4)], [s * (X + 1.4), -3.4, z(3.4)], [s * (X + 1.4), 3.4, z(3.4)], [s * (X - 3.3), 3.4, z(3.4)]], CLAY, [[0, 0], [0, 1], [2.8, 1], [2.8, 0]]); S.quad('plain', [[s * (X - 3.2), -3.4, z(3.4) - 0.2], [s * (X - 3.2), 3.4, z(3.4) - 0.2], [s * (X - 3.2), 3.4, z(3.4) + 1.5], [s * (X - 3.2), 0, z(0) + 1.9]], WHITE); S.quad('plain', [[s * (X - 3.2), -3.4, z(3.4) - 0.2], [s * (X - 3.2), 0, z(0) + 1.9], [s * (X - 3.2), -3.4, z(3.4) + 1.5]], WHITE); S.sign(`Depo ${n}`, x + s * 0.1, -s * 4, x + s * 0.1, s * 4, 3.4, 5.8, { bg: '#f7f3ea', ink: '#14507a' }); }
  for (const k of [-1, 1]) S.box(-4.7, k * (G + 0.69) - 0.04, 4.7, k * (G + 0.69) + 0.04, 5.45, 7.45, '#33505c', N8), S.sign(`Depo ${n}`, k * 4.6, k * (G + 0.75), k * -4.6, k * (G + 0.75), 5.5, 7.4, { bg: '#f7f3ea', ink: '#14507a' });
  { const y = -G, c = '#c4beaf'; S.quad('plain', [[-2, y - 4.6, 0.02], [2, y - 4.6, 0.02], [2, y, 0.9], [-2, y, 0.9]], c); for (const x of [-2, 2]) { S.quad('plain', [[x, y - 4.6, 0.02], [x, y, 0.9], [x, y, 0]], '#a39d8e'); S.box(x - 0.1, y - 0.4, x + 0.1, y - 0.2, 0, 1.9, '#e0a526', N8); } }
  S.foot([[-X - 1, -G], [X + 1, -G], [X + 1, G], [-X - 1, G]], 6); S.foot([[-X, -3], [X, -3], [X, 3], [-X, 3]], 13);
}
// ---- the dock for local boats: on the small pier that is already mapped at the quay's east end, with two floating jetties.
const DOCK = { pier: [[125, 0], [125, -29], [148, -21], [160, -28], [160, 0]], ramp: [109, 125], wide: 1.4, low: 0.7, jetties: [[72, -10], [80, -23]] };
const pierEdge = (u) => (u < 148 ? -21 - ((148 - u) * 8) / 23 : -21 - ((u - 148) * 7) / 12); // its south side
// The land round the harbour, from the map's own water shapes: only for the walk, which draws its own sea.
const LAND = [[1200, 1200], [-600, 1200], [-540, 900], [-520, 840], [-60, 775], [-100, 700], [-120, 620], [-120, 540], [-55, 500], [-80, 460], [-120, 420], [-160, 380], [-220, 340], [-240, 300], [-240, 260], [-280, 220], [-280, 180], [-300, 140], [-380, 100], [-500, 60], [-450, 30], [-340, 18], [-266, 20], [-266, -0.5], [125, -0.5], [125, -29], [148, -21], [161, -29], [150, -50], [165, -90], [160, -140], [140, -220], [110, -260], [80, -300], [100, -420], [60, -540], [40, -700], [40, -1200], [1200, -1200]];
// How high the ground is: the quay, the small pier, the jetties and their ramps; 0 is the sea.
function portGround(u, v, Q, walk) {
  if (v < 0) {
    if (u > 124.9 && u < 160.1 && v > pierEdge(u) - 0.1) return Q;
    for (const [u0, y] of DOCK.jetties) if (Math.abs(v - y) <= DOCK.wide && u >= u0 && u <= 125) return u <= DOCK.ramp[0] ? DOCK.low : DOCK.low + ((Q - DOCK.low) * (u - DOCK.ramp[0])) / (DOCK.ramp[1] - DOCK.ramp[0]);
    if (!walk) return v < -0.01 ? 0 : Q;
  } else if (!walk || (u > -200 && u < 180 && v < 300)) return Q;
  let c = false, d = 1e9; for (let i = 0, j = LAND.length - 1; i < LAND.length; j = i++) { const [a, b] = LAND[i], [e, f] = LAND[j]; if ((b > v) !== (f > v) && u < ((e - a) * (v - b)) / (f - b) + a) c = !c; const x = e - a, y = f - b, t = clamp(((u - a) * x + (v - b) * y) / (x * x + y * y), 0, 1); d = Math.min(d, Math.hypot(u - a - x * t, v - b - y * t)); }
  return c ? Math.min(Q, 0.3 + d * 0.12) : 0;
}
// A wooden hull. `st`: [x, half width at the rail, height of the rail, depth of the keel, how full it is below], from stern to bow.
function hull3(S, st, { side, low, band, inner, deck, zd, rim = band }) {
  const R = (q, s) => { const [x, b, g, k, f] = q, z = Math.max(zd, k + 0.12), i = Math.max(0.01, b - 0.09), m = k + (g - k) * 0.36, d = Math.max(0.005, (z < m ? b * f * ((z - k) / (m - k)) : b * (f + ((1 - f) * (z - m)) / (g - 0.16 - m))) * 0.9 - 0.05); return [[x, s * b, g], [x, s * b * 0.99, g - 0.16], [x, s * b * f, k + (g - k) * 0.36], [x, 0, k], [x, s * i, g], [x, s * Math.min(i, d), z]]; };
  for (const s of [-1, 1]) for (let i = 1; i < st.length; i++) { const a = R(st[i - 1], s), b = R(st[i], s), q = (m, n, c, e) => S.quad('plain', s < 0 ? [a[m], b[m], b[n], a[n]] : [b[m], a[m], a[n], b[n]], c, null, e); q(1, 0, band); q(2, 1, side, [0.82, 0.82, 1, 1]); q(3, 2, low, [0.6, 0.6, 0.85, 0.85]); q(0, 4, rim); q(4, 5, inner, [1, 1, 0.7, 0.7]); S.quad('plain', s < 0 ? [a[5], b[5], [b[5][0], 0, b[5][2]], [a[5][0], 0, a[5][2]]] : [b[5], a[5], [a[5][0], 0, a[5][2]], [b[5][0], 0, b[5][2]]], deck); }
  const a = R(st[0], -1), b = R(st[0], 1); S.quad('plain', [b[2], a[2], a[0], b[0]], side); S.quad('plain', [b[2], a[2], a[3]], low);
}
// Seats across a boat, bundles, baskets: what is carried.
const bundle = (S, x, y, z, c, l = 0.42, w = 0.24) => S.loft([[x - l, 0, z + w * 0.7, 0.05, 0.04], [x - l * 0.7, 0, z + w * 0.8, w, w * 0.75], [x + l * 0.7, 0, z + w * 0.8, w, w * 0.75], [x + l, 0, z + w * 0.7, 0.05, 0.04]], c, { n: 7, y });
const basket = (S, x, y, z, c) => { S.round(x, y, 0.2, 0.3, z, z + 0.26, '#b98a4e', { n: 9, foot: false }); for (let i = 0; i < 7; i++) { const a = i * 2.4, d = i ? 0.15 : 0; S.round(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.09, 0.03, z + 0.24, z + 0.38, c, { n: 5, foot: false, dark: 0.9 }); } };
// A Haitian sailing boat: painted hull, one mast, a sail sewn from many pieces of cloth. `up`: under sail; else the sail lies on the boom.
const sloop = (side, band, up) => (S) => {
  hull3(S, [[-3.9, 0.95, 1.2, 0.05, 0.62], [-3, 1.22, 1.05, -0.25, 0.68], [-1.6, 1.42, 0.94, -0.45, 0.74], [0, 1.47, 0.92, -0.5, 0.74], [1.4, 1.3, 0.98, -0.45, 0.68], [2.6, 0.92, 1.14, -0.35, 0.56], [3.5, 0.45, 1.36, -0.15, 0.42], [4.2, 0.04, 1.6, 0.2, 0.5]], { side, band, low: '#7a3b2c', inner: '#b98f5c', deck: '#a67c4a', zd: 0.35, rim: '#f7f3ea' });
  const W = '#8a6238', M = [1.0, 0, 9.4]; S.pipe([1.15, 0, 0.2], M, 0.085, W, 7); for (const x of [-2.6, -1.2, 0.3]) slab(S, x - 0.14, -1.28, x + 0.14, 1.28, 0.72, 0.78, '#c69a62');
  S.pipe([4.1, 0, 1.5], [5.4, 0, 1.75], 0.06, W, 6); for (const e of [[5.35, 0, 1.75], [-3.85, 0, 1.2], [0.6, 1.4, 0.95], [0.6, -1.4, 0.95]]) S.pipe(e, [M[0], 0, 9.1], 0.018, '#4a4037', 4); S.box(-4.12, -0.05, -3.88, 0.05, -0.35, 1.3, W, N8); S.pipe([-4, 0, 1.3], [-3, 0.25, 1.45], 0.035, W, 5);
  const an = up ? 0.42 : 0, E = [1.0 - Math.cos(an) * 5.6, Math.sin(an) * 5.6, 1.95], F = [1.05, 0, 1.75]; S.pipe(F, E, 0.06, W, 6);
  if (up) { const r = dice(7), C = ['#f3ead6', '#efe2c4', '#e6d5b1', '#dfe6e8', '#e9c9a2', '#f7f1e2'], n = 6, m = 7, P = (i, j) => { const s = i / n, t = j / m, w = (1 - t) ** 0.9 * s, b = Math.sin(Math.PI * Math.min(1, s * 1.05)) * Math.sin(Math.PI * Math.min(0.92, t + 0.12)) * 0.55; return [F[0] - 0.04 + (E[0] - F[0]) * w, (E[1] - F[1]) * w + b * (1 - t * 0.6), F[2] + 0.12 + (E[2] - F[2]) * w + t * 7.0]; }; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) S.quad('plain', [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], r.pick(C), null, [0.94, 1, 1, 0.94]);
    const J = (i, j) => { const t = j / 5, w = (1 - t) * (i / 3), y = Math.sin(w * Math.PI) * 0.35; return [5.2 - (4.0 * t) - w * 3.4, y + w * 0.5, 1.95 + t * 6.0 + w * 0.1]; }; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) S.quad('plain', [J(i, j), J(i + 1, j), J(i + 1, j + 1), J(i, j + 1)], r.pick(C));
    S.box(-2.7, 0.25, -2.35, 0.7, 0.78, 1.38, '#2f6fb0', N8); S.round(-2.5, 0.48, 0.12, 0.11, 1.4, 1.64, '#5a3a28', { n: 8, foot: false }); S.round(-2.5, 0.48, 0.27, 0.05, 1.6, 1.74, '#d9b872', { n: 10, foot: false }); }
  else { S.loft([[-4.3, 0, 2.05, 0.05, 0.05], [-3.6, 0, 2.08, 0.16, 0.15], [-1.2, 0, 2.02, 0.22, 0.2], [0.6, 0, 1.96, 0.17, 0.18], [0.95, 0, 1.94, 0.06, 0.08]], (j) => ['#efe2c4', '#f3ead6', '#dfe6e8', '#e9c9a2'][j % 4], { n: 8 }); for (const x of [-3.4, -2.3, -1.2, -0.1]) S.round(x, 0, 0.2, 0.2, 1.84, 1.88, '#4a4037', { n: 6, foot: false }); }
  for (const [x, y, c] of [[-0.6, 0.5, '#4a4641'], [-0.5, -0.45, '#3f3b37'], [-1.9, -0.6, '#4a4641'], [1.9, 0.1, '#e9dfc6']]) bundle(S, x, y, 0.38, c); basket(S, -1.9, 0.6, 0.38, '#e3a62c'); basket(S, 2.0, -0.45, 0.45, '#6f9a3c');
};
// A small ferry: painted wooden hull, benches under a roof with a scalloped edge, bundles on top, two engines.
const ferry = (side, band, roof) => (S) => {
  hull3(S, [[-7.2, 1.75, 1.35, 0, 0.72], [-5.5, 2.0, 1.25, -0.4, 0.78], [-2.5, 2.1, 1.2, -0.55, 0.8], [1, 2.1, 1.22, -0.55, 0.78], [4, 1.8, 1.4, -0.5, 0.68], [6.2, 1.05, 1.75, -0.3, 0.5], [7.7, 0.05, 2.15, 0.25, 0.4]], { side, band, low: '#2f3b45', inner: '#e9e2d0', deck: '#b08a58', zd: 0.45, rim: '#f7f3ea' });
  const W = '#fbf7ee', Z = 3.05; for (const y of [-1.7, 1.7]) { for (let x = -6; x <= 2.4; x += 2.1) S.box(x - 0.05, y - 0.05, x + 0.05, y + 0.05, 0.9, Z, W, N8); for (let i = 0; i < 24; i++) { const a = -6.35 + i * 0.375, k = Math.sign(y) * 0.22; S.quad('plain', [[a, y + k, Z + 0.02], [a + 0.375, y + k, Z + 0.02], [a + 0.27, y + k, Z - 0.17], [a + 0.1, y + k, Z - 0.17]], W); } S.pipe([-6, y, 1.75], [2.4, y, 1.75], 0.03, W, 5); }
  S.box(-6.4, -1.95, 2.7, 1.95, Z, Z + 0.1, roof, N8); for (let x = -5.3; x < 2.2; x += 1.15) { slab(S, x - 0.2, -1.55, x + 0.2, 1.55, 0.86, 0.92, '#c69a62'); for (const y of [-1.2, 0, 1.2]) slab(S, x - 0.04, y - 0.04, x + 0.04, y + 0.04, 0.45, 0.86, '#8a6238'); slab(S, x - 0.24, -1.55, x - 0.2, 1.55, 1.1, 1.35, '#c69a62'); }
  S.box(2.9, -1.0, 4.4, 1.0, 0.6, 1.75, side, N8); S.box(2.95, -0.95, 4.35, 0.95, 1.75, 2.65, '#7fa8b8', { ...N8, side: 'glass', top: null }); for (const x of [2.95, 4.35]) for (const y of [-0.95, 0.95]) S.box(x - 0.05, y - 0.05, x + 0.05, y + 0.05, 1.7, 2.7, W, N8); slab(S, 2.75, -1.15, 4.65, 1.15, 2.66, 2.76, roof);
  for (const y of [-1.8, 1.8]) S.pipe([-6.2, y, Z + 0.5], [2.4, y, Z + 0.5], 0.03, W, 5); for (const x of [-6.2, -3.3, -0.4, 2.4]) for (const y of [-1.8, 1.8]) S.pipe([x, y, Z], [x, y, Z + 0.5], 0.03, W, 5);
  for (const [x, y, c] of [[-5.4, 0.9, '#e9dfc6'], [-5.4, 0.2, '#dccfae'], [-4.3, -0.8, '#4a4641'], [-3.2, 0.8, '#7ba648'], [-3.1, 0.1, '#6f9a3c'], [-1.8, -0.9, '#2f6fb0'], [-0.7, 0.7, '#e9dfc6'], [0.6, -0.5, '#c8102e']]) bundle(S, x, y, Z + 0.1, c, 0.5, 0.3); basket(S, 1.6, 0.8, Z + 0.1, '#e3a62c'); basket(S, -2, 0.9, Z + 0.1, '#e07a2c');
  for (const y of [-0.6, 0.6]) { S.box(-7.75, y - 0.22, -7.25, y + 0.22, 0.75, 1.6, '#24282b', N8); S.box(-7.65, y - 0.07, -7.4, y + 0.07, -0.4, 0.8, '#3c4246', N8); } for (const x of [-4.5, -1, 2.2]) for (const y of [-1, 1]) S.round(x, y * 2.16, 0.24, 0.24, 0.35, 0.95, '#24282b', { n: 8, foot: false });
};
// A dugout canoe with its paddle and net.
const canoe = (side, band) => (S) => { hull3(S, [[-2.9, 0.1, 0.72, 0.1, 0.6], [-2.2, 0.4, 0.55, -0.1, 0.7], [-0.8, 0.52, 0.46, -0.15, 0.78], [0.8, 0.52, 0.46, -0.15, 0.78], [2.2, 0.4, 0.55, -0.1, 0.7], [2.95, 0.05, 0.75, 0.12, 0.6]], { side, band, low: '#5c4630', inner: '#a67c4a', deck: '#94703f', zd: 0.02 }); for (const x of [-1.4, 1.1]) slab(S, x - 0.12, -0.46, x + 0.12, 0.46, 0.33, 0.38, '#c69a62'); S.pipe([-1.2, 0.2, 0.42], [1, 0.25, 0.42], 0.025, '#c69a62', 5); S.box(1, 0.17, 1.5, 0.33, 0.4, 0.44, '#c69a62', N8); bundle(S, 0, -0.1, 0.05, '#5f8f8a', 0.6, 0.28); };
// A boat on the water: rocks a little. Returns what moves it.
function afloat(S, build, size, u, v, a, k) { const put = mover(S, build, size), g = S.root.children.at(-1); g.rotation.order = 'YXZ'; return (t) => { put(u, v, Math.sin(t * 0.9 + k) * 0.05, a); g.rotation.x = Math.sin(t * 0.75 + k * 2) * 0.03; g.rotation.z = Math.sin(t * 0.6 + k) * 0.008; }; }
function boatDock(S, Q, small) {
  const CAP = '#cbc4b2', WALL = '#a39d8e', WOOD = ['#b98f5c', '#ad8350', '#c49a66'], W = '#fbf7ee', move = [];
  // The pier's walls and cap stones, then the jetties on their floats, held by piles; ramps down to them.
  S.stand(90, -45); const y = 45, side = (a, b) => { S.quad('plain', [[a[0] - 90, a[1] + y, -4], [b[0] - 90, b[1] + y, -4], [b[0] - 90, b[1] + y, Q], [a[0] - 90, a[1] + y, Q]], WALL, null, [0.55, 0.55, 1, 1]); const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [((b[1] - a[1]) / l) * 0.5, (-(b[0] - a[0]) / l) * 0.5], p = (q, k, z) => [q[0] - 90 + n[0] * k, q[1] + y + n[1] * k, z]; S.quad('plain', [p(a, 0.5, Q + 0.2), p(b, 0.5, Q + 0.2), p(b, -1.2, Q + 0.2), p(a, -1.2, Q + 0.2)], CAP); for (const k of [0.5, -1.2]) S.quad('plain', [p(a, k, Q - 0.6), p(b, k, Q - 0.6), p(b, k, Q + 0.2), p(a, k, Q + 0.2)], CAP, null, [0.8, 0.8, 0.95, 0.95]); };
  const gaps = DOCK.jetties.map(([, v]) => v).sort((a, b) => b - a); let v0 = 0; for (const g of [...gaps, null]) { const v1 = g == null ? -29 : g + 1.3; side([125, v0], [125, v1]); if (g != null) S.quad('plain', [[35, g + 1.3 + y, -4], [35, g - 1.3 + y, -4], [35, g - 1.3 + y, Q], [35, g + 1.3 + y, Q]], WALL, null, [0.55, 0.55, 1, 1]); v0 = g - 1.3; } side([125, -29], [148, -21]); side([148, -21], [160, -28]);
  for (const [u0, v] of DOCK.jetties) {
    const [r0, r1] = DOCK.ramp, L = DOCK.low, w = DOCK.wide, b = v + y, X = (u) => u - 90; S.box(X(u0), b - w, X(r0), b + w, L - 0.34, L - 0.06, '#7a5b38', N8); let i = 0; for (let u = u0; u < r0 - 0.01; u += small ? 1 : 0.5) S.quad('plain', [[X(u), b - w, L], [X(u + (small ? 1 : 0.5)) - 0.03, b - w, L], [X(u + (small ? 1 : 0.5)) - 0.03, b + w, L], [X(u), b + w, L]], WOOD[i++ % 3]);
    for (let u = u0 + 2; u < r0; u += 5) for (const k of [-0.75, 0.75]) S.loft([[X(u) - 1.6, 0, 0.12, 0.05, 0.05], [X(u) - 1.4, 0, 0.12, 0.34, 0.34], [X(u) + 1.4, 0, 0.12, 0.34, 0.34], [X(u) + 1.6, 0, 0.12, 0.05, 0.05]], '#2f6f9f', { n: 8, y: b + k });
    for (let u = u0 + 0.4; u < r0; u += 9) for (const k of [-1, 1]) { S.round(X(u), b + k * (w + 0.2), 0.16, 0.16, -4, 3.1, '#6b4f33', { n: 8, foot: false }); S.round(X(u), b + k * (w + 0.2), 0.2, 0.03, 3.1, 3.4, W, { n: 8, foot: false }); } for (let u = u0 + 4; u < r0; u += 6) for (const k of [-1, 1]) S.box(X(u) - 0.18, b + k * (w - 0.18) - 0.06, X(u) + 0.18, b + k * (w - 0.18) + 0.06, L, L + 0.16, '#3d474d', N8);
    const n = 16, z = (t) => L + (Q - L) * t; for (let j = 0; j < n; j++) { const a = j / n, c = (j + 1) / n, xa = X(r0 + (r1 - r0) * a), xc = X(r0 + (r1 - r0) * c); S.quad('plain', [[xa, b - 1.2, z(a) + 0.02], [xc, b - 1.2, z(c) + 0.02], [xc, b + 1.2, z(c) + 0.02], [xa, b + 1.2, z(a) + 0.02]], WOOD[j % 2]); } for (const k of [-1.2, 1.2]) { S.quad('plain', [[X(r0), b + k, L - 0.3], [X(r1), b + k, Q - 0.3], [X(r1), b + k, Q + 0.04], [X(r0), b + k, L + 0.04]], '#33505c'); for (const h of [0.5, 1]) S.pipe([X(r0), b + k, L + h], [X(r1), b + k, Q + h], 0.03, W, 5); for (let j = 0; j <= 8; j++) S.pipe([X(r0 + (r1 - r0) * (j / 8)), b + k, z(j / 8)], [X(r0 + (r1 - r0) * (j / 8)), b + k, z(j / 8) + 1], 0.03, W, 5); }
  }
  S.at = [0, 0, 1, 0]; for (const [u0, v] of DOCK.jetties) S.foot([[u0, v - 1.4], [109, v - 1.4], [109, v + 1.4], [u0, v + 1.4]], 0.7);
  // The shelter: white posts, fretwork, a red roof; benches in the shade.
  S.stand(142.5, -9.5, 0, 3); S.box(-7.4, -3.6, 7.4, 3.6, -0.3, 0.12, '#d8cbb0', N8); for (const x of [-6.8, -2.27, 2.27, 6.8]) for (const k of [-3.1, 3.1]) { S.box(x - 0.13, k - 0.13, x + 0.13, k + 0.13, 0.1, 3.2, W, { ...N8, top: null }); S.box(x - 0.24, k - 0.24, x + 0.24, k + 0.24, 0.1, 0.55, '#f2c66d', N8); for (const s of [-1, 1]) if (Math.abs(x + s * 0.8) < 7) S.pipe([x, k, 2.4], [x + s * 0.8, k, 3.1], 0.05, W, 5); }
  for (const k of [-3.1, 3.1]) S.box(-6.95, k - 0.1, 6.95, k + 0.1, 3.1, 3.32, W, N8); for (const x of [-6.85, 6.85]) S.box(x - 0.1, -3.1, x + 0.1, 3.1, 3.1, 3.32, W, N8); S.hip(-7, -3.3, 7, 3.3, 3.32, 1.9, '#b5523a', 0.75); S.quad('plain', [[-7.7, -4, 3.29], [7.7, -4, 3.29], [7.7, 4, 3.29], [-7.7, 4, 3.29]], '#c08a55'); for (let i = 0; i < 40; i++) for (const k of [-1, 1]) { const a = -7.75 + i * 0.3875; S.quad('plain', [[a, k * 4.06, 3.4], [a + 0.3875, k * 4.06, 3.4], [a + 0.28, k * 4.06, 3.1], [a + 0.1, k * 4.06, 3.1]], W); } for (let i = 0; i < 20; i++) for (const k of [-1, 1]) { const a = -4.05 + i * 0.405; S.quad('plain', [[k * 7.76, a, 3.4], [k * 7.76, a + 0.405, 3.4], [k * 7.76, a + 0.3, 3.1], [k * 7.76, a + 0.1, 3.1]], W); } S.foot([[-7.5, -4], [7.5, -4], [7.5, 4], [-7.5, 4]], 3.4); S.box(-3.3, 4.1, 3.3, 4.22, 3.42, 4.72, W, N8); for (const x of [-2.6, 2.6]) S.box(x - 0.07, 3.1, x + 0.07, 4.1, 3.9, 4.02, W, N8); S.sign('Waf bato', 3.2, 4.24, -3.2, 4.24, 3.5, 4.64, { bg: '#14507a' }); // Waf bato: Boat dock (the words are the user's, 2026-12-23)
  for (const x of [-4.6, 0, 4.6]) { S.prop('bench', 142.5 + x, -7.6, Math.PI); S.prop('bench', 142.5 + x, -11.2, 0); } for (const [u, v] of [[139, -9.4], [145.4, -9.2], [146.2, -9.7]]) S.prop('bag', u, v, u);
  // Goods waiting, market tables, lamps, green.
  for (const [n, u, v, a] of [['stall0', 131, 5, 0], ['stall1', 136, 5.2, 0], ['stall2', 141, 5, 0]]) S.prop(n, u, v, a); for (const [u, v] of [[129.5, -3], [131, -3.3], [128, -16.8]]) S.prop('sacks', u, v, u); S.prop('drums', 128, -18.4, 0.4);
  for (const x of [66, 78, 90, 102, 114]) S.prop('bench', x, 5, 0); for (const x of [72, 84, 96, 108, 120]) S.prop('planter', x, 5); for (const x of [70, 86, 102, 118]) S.palms.push([x, 20, 0.95 + (x % 5) * 0.04]); for (const x of [78, 94, 110]) S.tree(x, 21, 0.95); for (const [u, v] of [[153.8, -4], [155, -15], [129, -23.5]]) S.prop('lamp', u, v, Math.PI / 2); for (let v = 40; v < 108; v += 22) S.prop('lamp', 159, v, Math.PI); S.prop('taptap', 135, 23.2, 0); S.prop('moto', 152, 10, 1.3); S.prop('moto', 153.6, 10, 1.4); for (const v of [32, 44, 62, 74, 86]) S.prop('planter', 153.7, v);
  // Railing along the water, and the fences that keep the public side apart from the cranes and the sheds.
  S.stand(93, 0.9); rail(S, -31.2, 31.6, 0, 0, W); fence(S, [[61, 1.4], [61, 27], [152.6, 27], [152.6, 98], [150, 98]], { h: 2.2 }); fence(S, [[160, -27], [160, 109]], { h: 1.4 });
  if (S.walk) { S.at = [0, 0, 1, 0]; const wall = (a, b, c, d) => S.solid.push([[a, b], [c, b], [c, d], [a, d]]); wall(61, -0.5, 125, 0.5); let e = 0; for (const [u0, v] of DOCK.jetties) { wall(124.6, v + 1.2, 125.2, e); e = v - 1.2; for (const k of [-1, 1]) { wall(109, Math.min(v + k * 1.15, v + k * 1.3), 125, Math.max(v + k * 1.15, v + k * 1.3)); wall(u0, Math.min(v + k * 1.4, v + k * 1.7), 109.2, Math.max(v + k * 1.4, v + k * 1.7)); } wall(u0 - 0.3, v - 1.6, u0, v + 1.6); } wall(124.6, -29, 125.2, e); for (const [a, b] of [[[125, -29], [148, -21]], [[148, -21], [160, -28]]]) S.solid.push([a, b, [b[0], b[1] - 0.4], [a[0], a[1] - 0.4]]); }
  // Who is here.
  for (const p of [[[150, 100], [156, 96], [156, 14], [138, -3], [138, -5]], [[126, -10], [76, -10]], [[134, -20], [126, -23], [84, -23]], [[66, 8], [122, 8], [150, 6]], [[131, 7.4, -1.5]], [[136.6, 7.3, -1.7]], [[141, 7.2, -1.4]], [[134, 3, 1.6]], [[140, 3.2, 1.4]], [[90, -9.4, 1.4]], [[101, -10.6, -1.5]], [[86, -22.4, 1.5]], [[95, -23.7, -1.4]], [[139.4, -10, 1.4]], [[144, -8.8, -1.5]]].slice(0, small ? 11 : 15)) S.person(...p); if (!small) S.person([157, 20], [157, 104]);
  // Alongside: two small ferries, sailing boats, canoes; and one boat out sailing in the harbour.
  for (const [b, s, ...at] of [[ferry('#f7f3ea', '#1c5fa8', '#c8102e'), [16, 5], 92, -6.1, 0, 1], [sloop('#2f8f9a', '#f2c66d'), [9, 3.4], 78, -13.2, 0, 2], [sloop('#f7f3ea', '#c8102e'), [9, 3.4], 92, -13.2, Math.PI, 3], [ferry('#f2c66d', '#2c7a55', '#14507a'), [16, 5], 92, -27.1, Math.PI, 4], [canoe('#e8b83a', '#c8102e'), [6.4, 1.6], 84, -20.7, 0, 5], [canoe('#3f8a5c', '#f7f3ea'), [6.4, 1.6], 91.5, -20.7, Math.PI, 6], [canoe('#2f6fb0', '#f2c66d'), [6.4, 1.6], 99, -20.7, 0, 7]]) move.push(afloat(S, b, s, ...at));
  { const put = mover(S, sloop('#c8553d', '#f7f3ea', true), [9, 3.4]), g = S.root.children.at(-1); g.rotation.order = 'YXZ'; move.push((t) => { const a = t * 0.028 + 1, u = 88 + Math.cos(a) * 46, v = -92 + Math.sin(a) * 26; put(u, v, Math.sin(t * 0.8) * 0.07, Math.atan2(Math.cos(a) * 26, -Math.sin(a) * 46)); g.rotation.x = 0.09 + Math.sin(t * 0.7) * 0.03; g.rotation.z = Math.sin(t * 0.9) * 0.015; }); }
  return (t) => { for (const m of move) m(t); };
}
Object.assign(PROPS, {
  sacks: { solid: [0.6, 0.55], build: (S) => goods(S, 0, 0, 0) },
  drums: { solid: [0.65, 0.6], build(S) { for (const k of [-0.5, 0, 0.5]) S.box(-0.6, k - 0.05, 0.6, k + 0.05, 0, 0.12, '#8a6a44', N8); for (const x of [-0.31, 0.31]) for (const y of [-0.31, 0.31]) { const c = x * y > 0 ? '#1f5f8b' : '#2c7a55'; S.round(x, y, 0.29, 0.29, 0.12, 1.0, c, { n: 10, lid: '#8f989c', foot: false }); for (const h of [0.4, 0.7]) S.round(x, y, 0.31, 0.31, h, h + 0.05, '#e9e6dc', { n: 10, foot: false }); } } },
});
// What only matters on foot: the sea cut out of the ground, the gallery of the port building seen from close by, trees further off.
function portWalk(S, Q) {
  const c = document.createElement('canvas'), n = (c.width = c.height = 1024), g = c.getContext('2d'); g.fillRect(0, 0, n, n); g.setTransform(n / 2400, 0, 0, -n / 2400, n / 2, n / 2); g.fillStyle = '#fff'; g.beginPath(); LAND.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.fill(); const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  S.land = (u, v) => (u > -274 && u < 161 && v > -37 && v < 300 ? Q : portGround(u, v, Q, true) || -1.5); // flat up to the walls, which cut it off
  S.sea = true; S.holes = () => ({ uniforms: { uSea: { value: t } }, head: 'uniform sampler2D uSea;', body: 'if (texture2D(uSea, vG / 2400. + .5).r < .5 || (vG.y < 0. && vG.y > -45. && vG.x > -266. && (vG.x < 125. || (vG.x < 160. && vG.y < (vG.x < 148. ? -21. - (148. - vG.x) * .3478 : -21. - (vG.x - 148.) * .5833))))) discard;' });
  const WOOD = '#c08a55'; S.stand(85, 192, 0, 0); for (const s of [-1, 1]) { const y0 = Math.min(s * 9, s * 13.1), y1 = Math.max(s * 9, s * 13.1); S.quad('plain', [[-42, y0, 4.56], [42, y0, 4.56], [42, y1, 4.56], [-42, y1, 4.56]], WOOD); for (let x = -38.5; x < 40; x += 7) { S.pipe([x, s * 11.2, 4.55], [x, s * 11.2, 4.1], 0.02, '#3d474d', 4); S.round(x, s * 11.2, 0.24, 0.08, 3.9, 4.12, '#33505c', { n: 10, foot: false }); S.round(x, s * 11.2, 0.01, 0.2, 3.92, 3.92, '#fff3cf', { n: 10, foot: false, dark: 1 }); } }
  for (const x of [-35, -21, -11, 11, 21, 35]) { for (const y of [-9.35, -9.55, -9.75]) slab(S, x - 0.9, y - 0.08, x + 0.9, y + 0.08, 1.02, 1.07, WOOD); slab(S, x - 0.9, -9.27, x + 0.9, -9.22, 1.2, 1.5, WOOD); for (const k of [-0.75, 0.75]) { slab(S, x + k - 0.04, -9.8, x + k + 0.04, -9.24, 0.6, 1.02, '#33505c'); slab(S, x + k - 0.04, -9.26, x + k + 0.04, -9.2, 1.02, 1.5, '#33505c'); } S.block([[x - 0.9, -9.8], [x + 0.9, -9.8], [x + 0.9, -9.2], [x - 0.9, -9.2]], 0, 2); }
  const r = dice(97), few = matchMedia('(max-width: 760px)').matches; for (let i = 0; i < (few ? 110 : 230); i++) { const u = r.in(196, 560), v = r.in(-60, 520); S.tree(u, v, r.in(0.8, 1.7)); } for (let i = 0; i < (few ? 45 : 90); i++) { const u = r.in(-190, 150), v = r.in(275, 430); if (portGround(u, v, Q, true) > 2) S.tree(u, v, r.in(0.8, 1.5)); }
}
async function port({ brg }, ctx0, K) {
  const S = new Place(ctx0, K, brg), r = (S.r = dice(83)), { x0, x1, deep, back, gate, road, h: Q } = PORT, xe = back[2], small = !S.walk && matchMedia('(max-width: 760px)').matches;
  // The map's own heights are uneven here (they include ships, roofs and stacks): the quay is drawn level, 3 m above the sea.
  const ctx = (S.ctx = { ...ctx0, ground: (en) => portGround(en[0] * S.U[0] + en[1] * S.U[1], en[0] * S.V[0] + en[1] * S.V[1], Q, S.walk) }); S.wild = '#7d7a6c'; S.litePalms = small;
  // The quay wall: concrete with a cap, rubber fenders, bollards, the crane rails.
  S.stand(0, 40); { const y = -40; const w0 = S.walk ? -266 : x0; S.quad('plain', [[w0, y, -Q - 4], [125, y, -Q - 4], [125, y, 0], [w0, y, 0]], '#a39d8e', null, [0.5, 0.5, 1, 1]); S.box(w0, y - 0.3, 125, y + 0.9, -0.7, 0.22, '#cbc4b2', N8);
    for (let x = x0 + 8; x < 122; x += 11) { S.box(x - 0.9, y - 0.75, x + 0.9, y - 0.28, -2.7, -0.3, '#24282b', N8); S.box(x - 0.7, y - 0.85, x + 0.7, y - 0.74, -2.4, -0.6, '#3c4246', N8); S.round(x + 5.5, y + 1.6, 0.42, 0.3, 0, 0.55, '#e0a526', { n: 10, foot: false }); S.round(x + 5.5, y + 1.6, 0.55, 0.42, 0.55, 0.78, '#e0a526', { n: 10, lid: '#c98a12', foot: false }); } }
  const cranes = [-42, 28].map((u) => quayCrane(S, u)); await S.breathe();
  // The yard: two blocks of stacks with a lane between them, a crane over each.
  S.at = [0, 0, 1, 0]; const list = [], tall = {}; for (const [v0, rows] of [[61, 6], [86, 4]]) for (let i = 0; i < 11; i++) for (let j = 0; j < rows; j++) { const n = v0 === 61 && !i && j > 3 ? 0 : Math.min((v0 === 61 && i === 3) || (v0 === 86 && i === 7) ? 3 : 4, Math.round(clamp(1.2 + 1.7 * Math.sin(i * 0.9 + v0) + r.in(0, 2.2), 0, 4))); tall[`${v0}/${i}/${j}`] = n; for (let k = 0; k < n; k++) list.push([x0 + 15.5 + i * 13, v0 + j * 2.8, k * 2.61, 0, r.pick(BOXES)]); if (n) S.foot([[x0 + 9.5 + i * 13, v0 + j * 2.8 - 1.2], [x0 + 21.5 + i * 13, v0 + j * 2.8 - 1.2], [x0 + 21.5 + i * 13, v0 + j * 2.8 + 1.2], [x0 + 9.5 + i * 13, v0 + j * 2.8 + 1.2]], n * 2.61); }
  S.at = [0, 0, 1, 0]; for (const [u, v] of [[-104, 28], [-118, 28], [-104, 31], [-138, 38], [92, 32], [106, 32], [92, 35.4], [140, 33]]) { list.push([u, v, 0, 0, r.pick(BOXES)]); S.foot([[u - 6, v - 1.2], [u + 6, v - 1.2], [u + 6, v + 1.2], [u - 6, v + 1.2]], 2.6); }
  for (const [u, y0, y1, v0, i, a, b, c, l] of [[-100.5, 57.8, 83.4, 61, 3, 1, 4, 3, 0], [-48.5, 83.4, 98, 86, 7, 0, 3, 5, 33]]) cranes.push(yardCrane(S, u, y0, y1, ...[a, b].map((j) => [v0 + j * 2.8, Math.min(3, tall[`${v0}/${i}/${j}`]) * 2.61]), BOXES[c], l)); boxStacks(S, list); await S.breathe();
  goodsShed(S, 52.5, 78, 1, '#f2dcae', '#3f8a8c', small); goodsShed(S, 119.5, 78, 2, '#f1c1a0', '#2f6f9f', small); await S.breathe();
  S.seat(85, 192, 0, 46, 16); harbourHouse(S, small); await S.breathe();
  // The gate: a wide red roof on white posts over four lanes, booths, barriers, the name on both sides.
  S.stand(gate, 125, 0, 6); { const W = '#fbf7ee'; for (const y of [-9.5, 0, 9.5]) for (const x of [-4, 4]) { S.box(x - 0.3, y - 0.3, x + 0.3, y + 0.3, -1, 6, W, { ...N8, top: null }); S.box(x - 0.55, y - 0.55, x + 0.55, y + 0.55, -1, 0.9, '#f2c66d', N8); } const n = 1.8, c = '#b5523a'; S.box(-5.2, -11, 5.2, 11, 5.7, 6.1, W, N8);
    for (const k of [-1, 1]) S.quad('ribs', [[k * 6.4, -12.2, 5.9], [k * 6.4, 12.2, 5.9], [0, 7.4, 9.2], [0, -7.4, 9.2]], c, [[0, 0], [10, 0], [8, 1.4], [2, 1.4]]), S.quad('ribs', [[-6.4, k * 12.2, 5.9], [6.4, k * 12.2, 5.9], [0, k * 7.4, 9.2]], c, [[0, 0], [5, 0], [2.5, 1.4]]), S.sign(k < 0 ? 'Bon vwayaj' : 'Pò Pòtoprens', k * 5.3, k * -7, k * 5.3, k * 7, 4.5, 5.9, { bg: '#14507a' });
    for (const y of [-1, 1]) { S.box(-1.6, y * 5.2 - 0.9, 1.6, y * 5.2 + 0.9, 0.25, 2.9, '#f2c66d', { ...N8, side: 'rooms', floor: 2.7 }); S.box(-3.4, y * 5.2 - 1.2, 3.4, y * 5.2 + 1.2, 0, 0.25, '#d8d1c1', N8); for (const [k, up] of [[-1, y < 0 ? 1.15 : 0], [1, y < 0 ? 0 : 1.15]]) { const x = y * 2.6, b = y * 5.2 + k * 1.15, q = (d) => [x, b + k * d * Math.cos(up), 1.05 + d * Math.sin(up)]; S.box(x - 0.22, b - 0.2, x + 0.22, b + 0.2, 0, 1.2, '#f7f3ea', N8); for (let i = 0; i < 6; i++) S.pipe(q(-0.6 + i * 0.68), q(0.08 + i * 0.68), 0.075, i % 2 ? '#f7f3ea' : '#c8102e', 6); } S.box(-1.9, y * 5.2 - 1.1, 1.9, y * 5.2 + 1.1, 2.9, 3.05, '#fbf7ee', N8); for (const x of [-3.2, 3.2]) S.round(x, y * 5.2, 0.16, 0.14, 0.25, 1.1, '#e0a526', { n: 8, foot: false }); } S.foot([[-6.4, -12], [6.4, -12], [6.4, 12], [-6.4, 12]], 6); void n; }
  fence(S, [[xe - 1, 138], [xe - 1, back[1] - 2], [back[0] + 2, back[1] - 2], [back[0] + 2, 137]], { h: 2, open: (u, v) => u > xe - 4 && v > 112 && v < 138 });
  fence(S, [[x0 + 0.8, 3], [x0 + 0.8, deep - 0.8], [4, deep - 0.8]], { h: 2.2, open: (u, v) => u < x0 + 2 && v > 42 && v < 58 });
  // Shade and green round the house; palms along the avenue; an anchor in a round flower bed, flags, benches.
  for (let x = 27; x <= 145; x += 11.6) if (Math.abs(x - 85) > 8) S.palms.push([x, 141, r.in(0.85, 1.15)]); for (const [x, v] of [[31, 166], [31, 184], [31, 202], [140, 166], [140, 184], [140, 202], [71, 160], [99, 160]]) S.palms.push([x, v, r.in(0.8, 1.1)]);
  for (let i = 0; i < (small ? 26 : 44); i++) { const u = r.in(24, 146), v = r.in(222, 251); if (v > 243 || u < 35 || u > 135) S.tree(u, v, r.in(0.75, 1.2)); } for (const [u, v] of [[25, 150], [25, 158], [145, 150], [145, 158], [44, 158], [126, 158]]) S.tree(u, v, r.in(0.8, 1.1));
  for (let i = 0; i < RIM_TREES.length; i += small ? 4 : 2) { if (i % 6) S.tree(RIM_TREES[i], RIM_TREES[i + 1], r.in(0.5, 0.95)); else S.prop('bush', RIM_TREES[i], RIM_TREES[i + 1], r() * TAU, r.in(1.1, 1.9)); }
  for (const x of [39, 51, 71, 99, 119, 131]) S.prop('planter', x, 174); for (const x of [45, 63, 107, 125]) S.prop('bench', x, 173); for (let x = 25; x < 146; x += 24) S.prop('lamp', x, 135, -Math.PI / 2);
  for (let x = 38; x <= 132; x += small ? 4.6 : 2.3) if (Math.abs(x - 85) > 5.5) S.prop('bush', x, 159.3, x, 0.75); for (const x of [36.5, 133.5]) for (let v = 141; v < 158; v += small ? 5 : 2.5) S.prop('bush', x, v, v, 0.7); for (const [x, v] of [[80.5, 146], [89.5, 146], [80.5, 152], [89.5, 152]]) S.prop('bush', x, v, x + v, 0.85);
  for (const [x, v] of [[36, 192], [36, 197], [134, 192], [134, 197], [30, 212], [140, 212]]) S.prop('banana', x, v, x);
  S.stand(85, 153.5, 0, 3); { const I = '#23404f'; S.round(0, 0, 3.1, 3.1, -0.5, 0.45, '#d8cbb0', { n: 24, foot: false }); S.round(0, 0, 2.8, 2.6, 0.4, 0.55, '#5c4a35', { n: 24, lid: '#5c4a35', foot: false }); S.box(-0.7, -0.45, 0.7, 0.45, 0.4, 1.1, '#cfc3ab', N8);
    S.pipe([0, 0, 1.1], [0, 0, 4.7], 0.13, I, 8); S.pipe([-0.95, 0, 4.1], [0.95, 0, 4.1], 0.1, I, 8); for (let i = 0; i < 10; i++) { const p = (k) => [Math.cos(Math.PI * (1.08 + (k / 10) * 0.84)) * 1.6, 0, 2.75 + Math.sin(Math.PI * (1.08 + (k / 10) * 0.84)) * 1.6], q = (k) => [Math.cos((k / 10) * TAU) * 0.3, 0, 5 + Math.sin((k / 10) * TAU) * 0.3]; S.pipe(p(i), p(i + 1), 0.15, I, 7); S.pipe(q(i), q(i + 1), 0.06, I, 5); } for (const k of [-1, 1]) S.quad('plain', [[k * 1.95, 0.02, 2.1], [k * 1.2, 0.02, 2.35], [k * 1.5, 0.02, 3.1]], I);
    const f = dice(6); for (let i = 0; i < 70; i++) { const an = f() * TAU, d = f.in(1.0, 2.6), c = f.pick(['#d6336c', '#f2b134', '#ffffff', '#e8602c', '#4c8a3a', '#4c8a3a']); S.round(Math.cos(an) * d, Math.sin(an) * d, 0.17, 0.04, 0.5, f.in(0.72, 0.95), c, { n: 5, foot: false, dark: 1 }); } }
  // The Haitian flag before the house.
  for (const [x, h, top, low] of [[85, 10.5, '#00209f', '#d21034']]) { S.stand(x, 166, 0, 1); S.round(0, 0, 0.3, 0.25, 0, 0.5, '#cfc3ab', { n: 10, foot: false }); S.pipe([0, 0, 0.4], [0, 0, h], 0.06, '#f4f2ec', 6); const L = 3.3, H = 2, w = (t) => Math.sin(t * 5.2) * 0.2 * t, z = (t) => h - 0.15 - t * 0.28; for (let i = 0; i < 8; i++) { const [p, q] = [i / 8, (i + 1) / 8]; for (const [c, d0, d1] of [[top, 0, H / 2], [low, H / 2, H]]) S.quad('plain', [[p * L, w(p), z(p) - d1], [q * L, w(q), z(q) - d1], [q * L, w(q), z(q) - d0], [p * L, w(p), z(p) - d0]], c); if (i > 2 && i < 5) for (const k of [-0.02, 0.02]) S.quad('plain', [[p * L, w(p) + k, z(p) - 1.4], [q * L, w(q) + k, z(q) - 1.4], [q * L, w(q) + k, z(q) - 0.6], [p * L, w(p) + k, z(p) - 0.6]], '#ffffff'); } }
  for (let i = 0; i < 16; i++) if (Math.abs(i - 7.5) > 2 && r() < 0.8) S.car(43 + i * 5.6, 151.4, Math.PI / 2, r.pick(CARS)); S.prop('taptap', 61, 132.9, 0); S.prop('taptap', 111, 132.9, 0); for (const x of [30, 32.2]) S.prop('moto', x, 146, 1.4); S.car(143.5, 130.6, Math.PI, '#f4f2ec');
  // Lamps on the quay: tall ones at the edge of the crane lane, floodlights over the stacks and the sheds.
  for (let x = -122; x < 140; x += 36) S.prop('lamp', x, 57.3, Math.PI / 2); for (let x = -146; x < 152; x += 24) S.prop('lamp', x, x > 60 ? 25.4 : 24.6, Math.PI / 2);
  for (const [u, v] of [[0.5, 67], [0.5, 94], [-152.4, 97], [150.4, 34]]) { S.stand(u, v, 0, 1); S.box(-0.8, -0.8, 0.8, 0.8, -0.5, 0.7, '#e0a526', N8); S.round(0, 0, 0.34, 0.16, 0.7, 25, '#c9cfd1', { n: 8, foot: false }); S.round(0, 0, 1.5, 1.5, 24.6, 24.8, '#8f989c', { n: 12, lid: '#8f989c', foot: false }); for (let i = 0; i < 6; i++) { const an = (i / 6) * TAU, c = Math.cos(an), k = Math.sin(an); S.quad('plain', [[c * 1.55 - k * 0.45, k * 1.55 + c * 0.45, 24.1], [c * 1.55 + k * 0.45, k * 1.55 - c * 0.45, 24.1], [c * 1.75 + k * 0.45, k * 1.75 - c * 0.45, 24.8], [c * 1.75 - k * 0.45, k * 1.75 + c * 0.45, 24.8]], '#fff7dd'); } S.foot([[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]], 25); }
  // Lorries at the loading doors, goods on the quay, people at work.
  for (const [u, c, l] of [[36.9, '#f4f2ec', '#2c7a55'], [57.7, '#c8102e', '#e0a526'], [103.9, '#1c5fa8', '#e9e6dc'], [135.1, '#f4f2ec', '#b5442f']]) { S.stand(u, 105.2, Math.PI / 2, 1); lorry(c, l)(S); S.block([[-9.6, -1.2], [5.5, -1.2], [5.5, 1.2], [-9.6, 1.2]], 0, 3); S.foot([[-9.6, -1.2], [5.5, -1.2], [5.5, 1.2], [-9.6, 1.2]], 3.6); }
  for (const [u, v, a] of [[24, 59.6, 0], [26.6, 59.4, 0.1], [40, 59.7, 0], [41.5, 59.6, 0], [66, 59.5, 0], [80, 59.7, 0.1], [97, 59.6, 0], [98.5, 59.5, 0], [100, 59.7, 0], [131, 59.6, 0], [133, 59.4, 0.2], [146, 59.6, 0]]) S.prop('sacks', u, v, a); for (const [u, v] of [[29, 60], [70, 60], [104, 59.8], [140, 59.7]]) S.prop('drums', u, v, u); for (const [u, v] of [[-20, 25.8], [-64, 25.8], [6, 25.8], [52, 25.8], [48.5, 57], [56.5, 57], [115.5, 57], [123.5, 57]]) S.prop('cone', u, v);
  for (const u of [-150, -100, -10, 56, 116]) { S.stand(u, 1.9, 0, 1); S.box(-0.05, -0.05, 0.05, 0.05, 0, 1.3, '#f7f3ea', N8); for (let i = 0; i < 10; i++) { const p = (k) => [Math.cos((k / 10) * TAU) * 0.33, -0.12, 1.15 + Math.sin((k / 10) * TAU) * 0.33]; S.pipe(p(i), p(i + 1), 0.09, i % 5 < 2 ? '#f7f3ea' : '#e8602c', 5); } }
  for (const p of [[[39, 170], [79, 170], [85, 176]], [[82.5, 158], [82.5, 172]], [[131, 168], [93, 170]], [[57, 144], [57, 170]], [[30, 137], [140, 137]]]) { S.person(...p); if (!small) S.person(...p.map(([a, b]) => [a + 0.9, b + 0.5]).reverse()); }
  const ORANGE = '#f08a24', LIME = '#c6d92e'; for (const p of [[-66, 26.4, 1], [-20, 26.2, 2], [6, 26.4, 0.4], [52, 26.4, 2.4], [-36, 26.6, 1.8], [34, 26.6, 1.2], [28, 58.6, 1.2], [43, 58.8, 3], [102, 58.4, 0.4], [135, 58.6, 2], [90, 36.6, 5], [38.8, 100, 1.6], [101.8, 100, 1.2]]) S.staff(ORANGE, p); for (const p of [[-15, 2.2, -1.6], [18, 2.2, -1.4], [-55, 2.2, -1.8], [50, 2.4, -1.2], [-109, 44, 0.6], [-46, 55.8, 2]]) S.staff(LIME, p); for (const p of [[136.4, 119.6, 0], [143.6, 126.6, 3], [136.4, 130.4, 0.2]]) S.staff('#23508a', p);
  S.staff(ORANGE, [-128, 43.5], [-90, 43.5]); S.staff(ORANGE, [78, 57.4], [146, 57.4]); S.staff(LIME, [-146, 25.6], [57, 25.6]); S.staff(LIME, [100, 29.6], [148, 29.6]); if (!small) { S.staff(ORANGE, [20.5, 42.8 + 14], [44, 56.8]); S.staff(LIME, [92, 101], [146, 101]); }
  const boats = boatDock(S, Q, small); await S.breathe();
  // The ship, alongside.
  const model = await K.loadModel('container-ship-plain'), hull0 = model.clone(), ship = new THREE.Group(), SC = 1.4; hull0.traverse((o) => { o.frustumCulled = S.walk; o.userData = { ...o.userData, keep: '' }; });
  const bb = new THREE.Box3().setFromObject(model), mx = (bb.min.x + bb.max.x) / 2, mz = (bb.min.z + bb.max.z) / 2, beam = (bb.max.z - bb.min.z) * SC, long = (bb.max.x - bb.min.x) * SC; hull0.scale.setScalar(SC); hull0.position.set(-mx * SC, -4.2 * SC, -mz * SC); ship.add(hull0); ship.rotation.y = Math.PI; ship.position.set(-6, 0, beam / 2 + 1.6); S.root.add(ship); S.shipSize = [long, beam];
  S.stand(0, 30); S.foot([[-6 - long / 2, -beam - 31], [-6 + long / 2, -beam - 31], [-6 + long / 2, -32], [-6 - long / 2, -32]], 9);
  for (const [a, b] of [[-6 - long / 2 + 5, -86], [-6 - long / 2 + 5, -53], [long / 2 - 11, 57], [long / 2 - 11, 35]]) S.pipe([a, -34, 4], [b, -28.4, 0.6], 0.06, '#e8e0c8', 4);
  // Flattens the map's uneven heights under the port and the water beside it, so nothing of them stands through.
  const hole = new THREE.MeshBasicMaterial({ colorWrite: false, depthFunc: THREE.AlwaysDepth, side: THREE.DoubleSide }), flat = (a, b, c, d, y, o) => { if (S.walk) return; const g = new THREE.PlaneGeometry(c - a, d - b).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, hole); m.position.set((a + c) / 2, y, -(b + d) / 2); m.renderOrder = o; m.frustumCulled = false; S.root.add(m); };
  if (!S.walk) for (const [a, b, c, d, o] of [[x0, 0.15, 125, 0.15, -9], [125.15, 0, 125.15, -29, -8.6], [125, -28.8, 148, -20.8, -8.6], [148, -20.8, 160, -27.8, -8.6]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(c - a, d - b), Q), hole); m.position.set((a + c) / 2, Q / 2, -(b + d) / 2); m.rotation.y = Math.atan2(d - b, c - a); m.renderOrder = o; m.frustumCulled = false; S.root.add(m); } // the faces of the quay and the small pier
  flat(x0 - 60, -70, x1 + 5, 0, 0.02, -9); flat(20, -140, 150, -70, 0.02, -9); flat(125, -22, 160, 0, Q - 0.12, -8); flat(125, -29, 128, -22, Q - 0.12, -8); flat(157, -26, 160, -22, Q - 0.12, -8); flat(x0 - 34, 0, 168, back[1] + 36, Q - 0.12, -8);

  const B0 = [x0 - 32, -30, 167, back[1] + 33], ppm = small ? 2.6 : 4;
  const onLand = (g) => { g.beginPath(); g.moveTo(B0[0], 0); for (const p of DOCK.pier) g.lineTo(...p); g.lineTo(B0[2], 0); g.lineTo(B0[2], B0[3]); g.lineTo(B0[0], B0[3]); g.closePath(); };
  S.skin = (c) => { const g = c.getContext('2d'); g.globalAlpha = 1; g.setTransform(ppm, 0, 0, -ppm, -B0[0] * ppm, B0[3] * ppm); g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000'; onLand(g); g.fill(); return skin(S, c, B0, () => Q, [2, 0], [B0[1], B0[3]]); };
  const painted = S.paint('m3d-port', B0, ppm, 7, (g) => {
    const line = (w, pts, c, d) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.setLineDash(d ?? []); g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); g.setLineDash([]); };
    // First the soft ground round the port: earth and dry grass in overlapping patches that thin out, so no edge is a straight cut.
    for (let i = 0; i < RIM.length; i += 3) { const [u, v, R0] = RIM.slice(i, i + 3), q = g.createRadialGradient(u, v, 0, u, v, R0), c = v < 100 ? '150,142,118' : ['122,122,76', '140,130,94', '108,116,66'][i % 3 ? 0 : (i / 3) % 3]; q.addColorStop(0, `rgba(${c},0.85)`); q.addColorStop(0.55, `rgba(${c},0.55)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.beginPath(); g.arc(u, v, R0, 0, TAU); g.fill(); for (let k = 0; k < 26; k++) { const a = r() * TAU, d = Math.sqrt(r()) * R0 * 0.85, z = r.in(0.3, 0.9) * (1.15 - d / R0); g.fillStyle = r.pick(['#5d6f38', '#75773f', '#9a8c66', '#4f6231']); g.beginPath(); g.ellipse(u + Math.cos(a) * d, v + Math.sin(a) * d, z, z * 0.7, a, 0, TAU); g.fill(); } }
    R(g, '#a8a496', x0, 0, x1, deep); speckle(g, r, x0, 0, x1, deep, 9000, ['#9d998b', '#b3afa1', '#a29d8e', '#aca797'], 1.7); for (let x = x0; x <= x1; x += 9) dash(g, x, 0, x, 57, 0.1, 0, 0, '#8f8b7d'); for (let y = 9; y < 57; y += 9) dash(g, x0, y, x1, y, 0.1, 0, 0, '#8f8b7d');
    for (const y of [3.5, 21.5]) { line(0.9, [[x0 + 4, y], [57, y]], '#7c786b'); line(0.22, [[x0 + 4, y], [57, y]], '#3a3d42'); } for (const y of [1.4, 24.6]) line(0.3, [[x0, y], [60, y]], '#e0a526'); for (let x = x0; x < 58; x += 4) line(0.35, [[x, 24.8], [x + 1.6, 26.4]], '#e0a526');
    R(g, '#8b887c', x0, 57, 4, deep); speckle(g, r, x0, 57, 4, deep, 3000, ['#817e73', '#959286', '#8a867a'], 1.6); for (const [v0, n] of [[61, 6], [86, 4]]) for (let i = 0; i < 11; i++) for (let j = 0; j < n; j++) { g.strokeStyle = 'rgba(240,238,228,0.6)'; g.lineWidth = 0.12; g.strokeRect(x0 + 9.4 + i * 13, v0 + j * 2.8 - 1.25, 12.2, 2.5); }
    // The side open to everyone: light paving along the water, on the small pier and on the path beside the sheds.
    if (S.walk) { R(g, '#3f7d92', B0[0], -30, 125, 0); for (const [u0, v] of DOCK.jetties) R(g, '#c49a66', u0, v - 1.4, 125, v + 1.4); } // for the small map in the walk: the ground itself is cut away here
    { const P = '#d3c6a8', J = '#bcae8d'; R(g, P, 61.4, 0, 160, 26.6); g.fillStyle = P; g.beginPath(); DOCK.pier.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.fill(); R(g, P, 153, 26, 160, 110); for (let x = 63; x < 160; x += 2.4) { const lo = x < 125 ? 0 : pierEdge(x); dash(g, x, lo, x, 26.6, 0.06, 0, 0, J); } for (let y = -28; y < 26; y += 2.4) dash(g, y < 0 ? 125 : 61.4, y, 160, y, 0.06, 0, 0, J); for (let y = 28; y < 110; y += 2.4) dash(g, 153, y, 160, y, 0.06, 0, 0, J); dash(g, 156.5, 27, 156.5, 110, 0.06, 0, 0, J); for (const x of [70, 78, 86, 94, 102, 110, 118]) { g.fillStyle = '#6b5a3f'; g.beginPath(); g.arc(x, x % 16 === 6 ? 20 : 21, 1.1, 0, TAU); g.fill(); } }
    // The lorries' way round, the avenue to the gate, the garden of the house.
    const ROAD = '#55585c', way = [...PORT.way, PORT.way[0]]; R(g, '#a8a496', 14, deep, xe + 5, 116); speckle(g, r, back[0], deep, xe + 5, 114, 500, ['#9d998b', '#b3afa1'], 1.7); line(9, way, ROAD); line(0.18, way, '#ece9dc', [3, 4]); { const u0 = -72, u1 = 64; for (const [a, b] of [[u0, u0 + 66], [u1 - 66, u1]]) { g.strokeStyle = '#e9e6da'; g.lineWidth = 0.18; g.setLineDash([2, 2.5]); for (const o of [-2.2, 2.2]) { g.beginPath(); g.arc(a, 35.25, 5.75 + o, Math.PI / 2, Math.PI * 1.5); g.arc(b, 35.25, 5.75 + o, -Math.PI / 2, Math.PI / 2); g.closePath(); g.stroke(); } g.setLineDash([]); } } R(g, ROAD, 14, 114, xe, 134); g.fillStyle = ROAD; g.beginPath(); g.moveTo(5.5, 108); g.lineTo(5.5, 120); g.quadraticCurveTo(6, 134, 20, 134); g.lineTo(20, 108); g.fill(); g.fillStyle = ROAD; g.beginPath(); g.moveTo(xe, road[0]); g.quadraticCurveTo(road[2] - 1, road[0], road[2] + 3, road[0] - 4); g.lineTo(road[2] + 8, road[0] - 4); g.lineTo(road[2] + 8, road[1] + 4); g.lineTo(road[2] + 3, road[1] + 4); g.quadraticCurveTo(road[2] - 1, road[1], xe, road[1]); g.fill(); for (const y of [115.6, 132.4]) dash(g, 14, y, xe, y, 0.18, 0); dash(g, 14, 125, 132, 125, 0.18); for (const y of [119.5, 130.5]) dash(g, 131, y, 153, y, 0.16); for (const [x, y] of [[133.4, 119.6], [147.6, 130.4]]) dash(g, x, y - 4.6, x, y + 4.6, 0.4, 0); for (let y = 114.6; y < 133.6; y += 1.3) R(g, '#ece9dc', 152.4, y, 156.4, y + 0.65);
    lawn(g, r, back[0], 134, xe, back[1], '#5d7a3b', ['#4c6630', '#6c8b45', '#577437', '#7a8f4e']); R(g, '#d8c9a8', 22, 134, 157, 139.4); R(g, '#d3c6a8', 151.6, 108, 158, 113.8); R(g, ROAD, 39, 140, 131, 156); for (let i = 0; i <= 16; i++) dash(g, 40.2 + i * 5.6, 148.6, 40.2 + i * 5.6, 154.4, 0.14, 0); R(g, '#d8c9a8', 80, 134, 90, 176); g.fillStyle = '#d8c9a8'; g.beginPath(); g.arc(85, 153.5, 6.2, 0, TAU); g.fill(); R(g, '#d8c9a8', 35, 162, 135, 178.6); R(g, '#d8c9a8', 35, 205, 135, 216); for (let x = 35; x < 135; x += 2) dash(g, x, 162, x, 178.6, 0.05, 0, 0, '#bfae8a'); for (let y = 162; y < 178; y += 2) dash(g, 35, y, 135, y, 0.05, 0, 0, '#bfae8a'); R(g, ROAD, 41, 219, 129, 232); for (let i = 0; i <= 28; i++) dash(g, 43 + i * 3, 226, 43 + i * 3, 232, 0.12, 0);
  });
  S.start = [95.5, 143.6, 1.76]; S.edge = [22.6, -29.5, 166, back[1] - 3]; if (S.walk) portWalk(S, Q); await painted;
  const loop = S.route([...PORT.way, PORT.way[0]]), drive = traffic(S, [['#c8102e', '#1f5f8b', 30], ['#f4f2ec', '#2c7a55', 197], ['#1c5fa8', '#d9713a', 364], ['#e0a526', '#b5442f', 531]].map(([c, l, s]) => ({ go: mover(S, lorry(c, l), [15, 2.8]), l: loop, s, v: 6, long: 4 })));
  const round = [[[74, 45], [146, 45], [146, 53.5], [74, 53.5], [74, 45]], [[24, 47], [62, 47], [62, 53.5], [24, 53.5], [24, 47]]].map((p) => S.route(p)), carry = traffic(S, [[0, 5], [0, 85], [1, 20]].map(([k, s]) => ({ go: mover(S, forklift, [3.4, 1.4]), l: round[k], s, v: 2.4 })));
  const done = await S.finish({ move: (t) => { drive(t); carry(t); for (const c of cranes) c(t); boats(t); ship.position.y = Math.sin(t * 0.5) * 0.12; ship.rotation.x = Math.sin(t * 0.37) * 0.004; } });
  return { ...done, ctx };
}

export const GROW = { carShape, forest, materials, dice, speckle, GRASS, DRY };
export const BUILD = { stationHouse, town, farm, water, dam, clinic, drink, campus, airport, port };
