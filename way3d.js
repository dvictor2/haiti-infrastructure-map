// The finished 3D places along a railway with a road beside it: a tunnel's mouth, a viaduct, a bridge over a river. One set of
// pieces for every route; what differs comes from the data: the line, the ground, the kind of place (see LINE_PLACES in app.js).
// Each place stands still on the map while trains and cars pass. Typical pieces, not a design. Metres; east = x, up = y, north = -z.
// Built after route 41's bridge (tools/bridge41/build.py): its cross-section, pillars, square planted tunnel frames and surfaces, and its
// light as measured from its own colours. Only what is built is 3D; the land round it is the map.
// Models: 3DAssets.dev (CC0), concrete: Poly Haven (CC0). No sky picture is made.
import * as THREE from 'three';
import { vehicle, softShadow, looks } from './cap3d.js?v=20261231a';
import { wayTrack, wayPoints, formation, LEFT, RIGHT, STEP, deckFloor } from './lineway.js?v=20261231a';

const RAIL = [11.45, 6.95], ROAD = -9.6; // metres right of the line: the track along it and the one against it; the middle of the road
const SPEED = 36, CAR = 25; // metres a second
const TALL = 7; // from this height above the ground it stands on pillars, lower down on solid ground between concrete walls
const RAILC = 9.2, TOP = 9.4; // the middle of the railway; the roof of a tunnel's frame over the rails
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

let paint = null; // shared by all places, kept
async function paints() {
  if (paint) return paint;
  const pic = new Image();
  pic.src = 'assets/textures/concrete-diff.jpg';
  await pic.decode();
  paint = Object.fromEntries(Object.entries(looks(pic)).map(([k, look]) => [k, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, ...look })]));
  paint.wire = new THREE.LineBasicMaterial({ color: 0x2b3036, transparent: true, opacity: 0.45 });
  return paint;
}
// The light on a face that looks towards (x, y, z), as baked into route 41's bridge: sun, sky, and what the ground throws back. sun: 0 = in the shade.
const SUN = [0.427, 0.853, 0.299];
function lit([x, y, z], sun = 1) {
  const d = Math.max(0, x * SUN[0] + y * SUN[1] + z * SUN[2]) * sun, k = Math.abs(y), far = y > 0 ? [0.27, 0.35, 0.49] : [0.11, 0.12, 0.08];
  return [1.1, 1.05, 0.95].map((v, i) => v * d + lerp([0.2, 0.23, 0.25][i], far[i], k));
}

// Up close the drawn route would run under the bridge and up the hill over the tunnel: there it is drawn without the built stretches.
// The other layers of that route step aside (the same way as at route 41's bridge, cap3d.js).
const LINES = { 'casing-national': 0.55, 'lines-national': 1, 'flow-national': 0.32, 'rail-marks': 0.9, 'hover-line': 0.55, 'sel-glow': 0.55, 'sel-line': 1, 'sel-dash': 1 };
const cuts = new Map(); // route id -> { T, props, list: Map(place id -> [from, to, the points drawn instead, if any]) }
function syncLines(map) {
  const on = !!map.terrain, ours = [...cuts.keys()], ids = map.getLayer('cap-corridor-3d') ? [...ours, 41] : ours, but = (l, v) => ['case', ['in', ['get', 'id'], ['literal', l]], 0, v];
  for (const [id, v] of Object.entries(LINES)) if (map.getLayer(id)) map.setPaintProperty(id, 'line-opacity', on ? ['interpolate', ['linear'], ['zoom'], 14, v, 14.3, but(ours, v), 14.4, but(ours, v), 15, but(ids, v)] : v);
  for (const [route, { T, props, list }] of cuts) {
    let d = 0;
    const parts = [];
    for (const [a, b, own] of [...list.values()].sort((x, y) => x[0] - y[0]).concat([[T.total, T.total]])) { if (own) parts.push(own); if (a > d + 0.005) parts.push([T.at(d), ...T.between(d, a), T.at(a)]); d = Math.max(d, b); }
    const id = `way-${route}-near`, data = { type: 'Feature', properties: props, geometry: { type: 'MultiLineString', coordinates: parts } };
    if (map.getSource(id)) map.getSource(id).setData(data);
    else map.addSource(id, { type: 'geojson', data });
    if (!map.getLayer(id)) map.addLayer({ id, type: 'line', source: id, minzoom: 14, layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': map.getPaintProperty('lines-national', 'line-color'), 'line-width': 6, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.3, 0.9] } }, map.getLayer('models-3d') ? 'models-3d' : undefined);
    map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  }
}
let listening = false;
const between = (T) => (a, b) => { const n = Math.max(2, Math.min(4000, Math.round((b - a) / 0.05))); return Array.from({ length: n - 1 }, (_, i) => T.at(lerp(a, b, (i + 1) / n))); };
// A station of such a route whose track had to be straightened (models3d.js): up close the drawn line follows `pts`, the way the train
// takes, and ends where the station's own track begins. `coords`: the route's line; `last`: the station stands at its end, else at its start; `far`: km from the station.
export function joinStation(map, { id, route, props, coords, last, far, pts }) {
  if (!cuts.has(route)) { const T = wayTrack(coords); T.between = between(T); cuts.set(route, { T, props, list: new Map() }); }
  const { T, list } = cuts.get(route), at = (x) => (last ? T.total - x : x), own = [];
  for (let k = 0; k < 10; k++) { const d = at(far + 0.2 * (1 - k / 10)), a = T.at(d), b = T.on(d); own.push([lerp(a[0], b[0], k / 10), lerp(a[1], b[1], k / 10)]); }
  list.set(id, [Math.min(at(0), at(far + 0.2)), Math.max(at(0), at(far + 0.2)), [...own, ...pts]]);
  syncLines(map);
  if (!listening) listening = true, map.on('terrain', () => syncLines(map));
}

// site: { route, coords (the whole line), props (the route's), kind: 'mouth' | 'viaduct' | 'river', at (km), into (mouth: 1 the tunnel lies ahead, -1 behind) }
export async function way(site, ctx, K) {
  const { kind, at, into = 0, coords, route } = site, { map } = ctx, T = wayTrack(coords), mouth = kind === 'mouth';
  T.between = between(T);
  // `next`: the mouth of the neighbouring tunnel. Both places read the same ground between the two, so their decks have the same height, and each builds its half.
  // `reach` (km): shorter where rising ground further out would lift the deck high above the entrance.
  const { next } = site, REACH = next ? Math.abs(next - at) : site.reach ?? 1.5, far = [Math.max(0, at - (into < 0 ? 0.2 : REACH)), Math.min(T.total, at + (into > 0 ? 0.2 : REACH))];
  const local = (p) => ctx.toLocal(p), read = (p) => { const h = ctx.height(local(p)); return h == null ? h : Math.max(-3, h); }; // the sea's floor and holes in the heights do not count
  const pr = await Promise.all([paints(), ctx.heightsAt(Array.from({ length: 60 }, (_, i) => T.at(lerp(far[0], far[1], i / 59))).flatMap((p) => { const [e, n] = local(p); return [[e, n], [e + 80, n], [e - 80, n], [e, n + 80], [e, n - 80]]; }))]);
  const M = pr[0];

  // --- where it lies ---
  let P = wayPoints(T, mouth && into < 0 ? at : far[0], mouth && into > 0 ? at : far[1], read);
  const tops = deckFloor(P, site); // a bridge stands above its river
  const H = formation(tops);
  P.forEach((p, i) => { p.h = H[i]; [p.e, p.n] = local(T.at(p.d)); });
  // It is built from the place outwards to where the way first lies near the ground again (before a tunnel at the latest where the valley gets so deep that no pillars would be believed).
  const mid = mouth ? (into > 0 ? P.length - 1 : 0) : P.reduce((b, p, i) => (Math.abs(p.d - at) < Math.abs(P[b].d - at) ? i : b), 0);
  const low = (p) => p.h - p.g[2] < 8 && p.h - Math.min(...p.g) < 11.5;
  // `ends` (km, chosen with tools/look/places/land.mjs): there.
  const near = (d) => P.reduce((b, p, i) => (Math.abs(p.d - d) < Math.abs(P[b].d - d) ? i : b), 0);
  const stop = (dir) => { if (site.ends) return near(site.ends[dir < 0 ? 0 : 1]); for (let i = mid; ; i += dir) { const far = Math.abs(P[i].d - at); if (!P[i + dir] || (mouth && far > 0.6 && P[i].h - P[i].g[2] > 90) || (next && far >= REACH / 2) || (far > 0.15 && low(P[i]) && !(P[i + dir].h - P[i + dir].g[2] < P[i].h - P[i].g[2]))) return i; } };
  const Q = P.slice(mouth && into < 0 ? 0 : stop(-1), (mouth && into > 0 ? P.length - 1 : stop(1)) + 1), n = Q.length;
  const free = [!(mouth && into < 0) && (site.ends || low(Q[0])), !(mouth && into > 0) && (site.ends || low(Q[n - 1]))];
  // Only the ground under it counts now, not what rises further out (two mouths that share a track keep the height they have in common).
  if (!next) { const own = formation(Q.map((p) => tops[P.indexOf(p)])); Q.forEach((p, i) => { p.h = own[i]; }); }
  // An open end comes down to the ground, so that the drawn line goes on from the road's own surface.
  const land = Math.min(18, n >> 1), flat = (p) => Math.max(...p.g) + 0.35;
  for (const [open, end] of [[free[0], 0], [free[1], n - 1]]) if (open) for (let k = 0; k < land; k++) { const p = Q[Math.abs(end - k)]; p.h = Math.max(flat(p), lerp(Math.min(p.h, flat(Q[end])), p.h, smooth(k / land))); }
  const pos = (s) => { const f = clamp(s / STEP, 0, n - 1.001), i = Math.floor(f), t = f - i, a = Q[i], b = Q[i + 1]; return { e: lerp(a.e, b.e, t), n: lerp(a.n, b.n, t), h: lerp(a.h, b.h, t), brg: a.brg }; };
  const len = (n - 1) * STEP;

  // --- building ---
  const scene = new THREE.Scene(), root = new THREE.Group();
  K.lights(scene);
  scene.add(root);
  const v3 = (p, r, y) => [p.e + Math.cos(p.brg) * r, y, -(p.n - Math.sin(p.brg) * r)];
  const point = (s) => { const f = clamp(s / STEP, 0, n - 1.001), i = Math.floor(f), t = f - i; return { ...pos(s), brg: lerp(Q[i].brg, Q[i].brg + Math.atan2(Math.sin(Q[i + 1].brg - Q[i].brg), Math.cos(Q[i + 1].brg - Q[i].brg)), t), g: Q[i].g.map((g, k) => lerp(g, Q[i + 1].g[k], t)) }; };
  // Flat faces, collected per surface. `face`: corners in the map's metres, their light and picture places.
  const parts = {};
  const part = (m) => (parts[m] ??= { xyz: [], uv: [], col: [], idx: [] });
  const quad = (m, pts, uv, col) => { const o = part(m), k = o.xyz.length / 3; pts.forEach((p, i) => { o.xyz.push(...p); o.uv.push(...uv[i]); o.col.push(...(col[i] ?? col[0])); }); o.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  // Sweeps a cross-section along the way: prof(point, metres) gives [right, up from the rails] corners, clockwise seen along the way, so that the outside of each side is known.
  const wall = (s, a) => [s / 8, (a[1] + a[0] * 0.5) / 8];
  const sweep = (m, prof, { from = 0, to = len, closed = true, uv = wall, sun = () => 1, shade = () => 1 } = {}) => {
    const c = Math.max(1, Math.round((to - from) / STEP)), F = Array.from({ length: c + 1 }, (_, i) => { const s = lerp(from, to, i / c), p = point(s); return { s, p, w: prof(p, s) }; }), o = part(m), sides = closed ? F[0].w.length : F[0].w.length - 1;
    for (let k = 0; k < sides; k++) {
      const k0 = o.xyz.length / 3;
      F.forEach(({ s, p, w }, i) => {
        const a = w[k], b = w[(k + 1) % w.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = -(b[1] - a[1]) / l, L = lit([Math.cos(p.brg) * r, (b[0] - a[0]) / l, Math.sin(p.brg) * r], sun(k));
        for (const [q, j] of [[a, k], [b, (k + 1) % w.length]]) { const f = shade(j); o.xyz.push(...v3(p, q[0], p.h + q[1])); o.uv.push(...uv(s, q)); o.col.push(L[0] * f, L[1] * f, L[2] * f); }
        if (i) { const q = k0 + 2 * i; o.idx.push(q - 2, q, q + 1, q - 2, q + 1, q - 1); }
      });
    }
  };
  const box = (a, b, z0, z1) => () => [[a, z1], [b, z1], [b, z0], [a, z0]];

  // Where it stands on pillars, and how wide these stand apart: the higher, the wider.
  const up = Q.map((p) => p.h - Math.min(...p.g) > TALL), runs = [];
  up.forEach((u, i) => { if (!u) return; const r = runs.at(-1); if (r && i - r[1] <= 8) r[1] = i; else runs.push([i, i]); });
  const spans = runs.filter(([a, b]) => b - a >= 4).map(([a, b]) => {
    const high = Math.max(...Q.slice(a, b + 1).map((p) => p.h - p.g[2])), want = clamp(high * 2.6, 45, 115), s0 = a * STEP, s1 = b * STEP, c = Math.max(1, Math.round((s1 - s0) / want)), span = (s1 - s0) / c;
    return { s0, s1, span, high, piers: Array.from({ length: c - 1 }, (_, i) => s0 + span * (i + 1)), thin: Math.max(1.5, span * 0.026), deep: Math.max(2.2, span * 0.058) };
  });
  const solid = []; { let s = 0; for (const x of spans) { if (x.s0 > s) solid.push([s, x.s0]); s = x.s1; } if (s < len) solid.push([s, len]); }

  // The deck, the same everywhere.
  sweep('asphalt', () => [-10.4, -9.9, -8.6, -1.2, -0.4, 0.4, 1.2, 8.6, 9.9, 10.4].map((x) => [ROAD + x, -0.2]), { closed: false, uv: (s, a) => [(a[0] - ROAD + 10.4) / 20.8, s / 12], shade: (j) => [0.5, 0.95, 1, 1, 0.8, 0.45, 0.95, 1, 0.85, 0.3][j] });
  for (const xs of [[-6, -5.6, -4.6, -3.55], [-0.95, -0.4, 0.4, 0.95], [3.55, 4.6, 5.6, 6]]) sweep('deck', () => xs.map((x) => [RAILC + x, -0.69]), { closed: false, shade: (j) => [0.4, 0.85, 1, 0.7][j] });
  for (const g of [-1, 1]) {
    const e = RAILC + g * 6.14, r = ROAD + g * 10.45, t = RAILC + g * 2.25;
    sweep('barrier', box(e - 0.16, e + 0.16, -0.75, 0.62));
    sweep('barrier', () => [[r - 0.16, 0.75], [r + 0.16, 0.75], [r + 0.24, -0.35], [r - 0.24, -0.35]]);
    sweep('slab', box(t - 1.25, t + 1.25, -0.75, -0.28));
    for (const q of [-0.7535, 0.7535]) sweep('rail', () => [[t + q - 0.06, -0.3], [t + q - 0.045, -0.02], [t + q + 0.045, -0.02], [t + q + 0.06, -0.3]], { closed: false });
  }
  sweep('barrier', () => [[ROAD - 0.12, 0.62], [ROAD + 0.12, 0.62], [ROAD + 0.32, -0.22], [ROAD - 0.32, -0.22]]);

  // On solid ground: concrete walls down into it.
  for (const [from, to] of solid) {
    sweep('deck', () => [[-20.4, -0.78], [1.3, -0.78], [15.6, -0.78]], { from, to, closed: false });
    sweep('pier', (p) => [[LEFT, Math.min(-1.2, p.g[0] - p.h - 3)], [LEFT, -0.3]], { from, to, closed: false });
    sweep('pier', (p) => [[RIGHT, -0.3], [RIGHT, Math.min(-1.2, p.g[4] - p.h - 3)]], { from, to, closed: false });
  }
  // An open end is closed by a wall down into the ground.
  [[0, -1], [len, 1]].forEach(([s, g], i) => { if (!free[i]) return; const p = point(s), z = Math.min(-1.2, Math.min(...p.g) - p.h - 3); quad('pier', [[LEFT, -0.2], [RIGHT, -0.2], [RIGHT, z], [LEFT, z]].map(([r, y]) => v3(p, r, p.h + y)), [[0, 0], [4.5, 0], [4.5, -z / 8], [0, -z / 8]], [lit([Math.sin(p.brg) * g, 0, -Math.cos(p.brg) * g])]); });
  // On pillars: one girder under the road and one under the railway, deeper towards each pillar.
  const feet = [];
  for (const x of spans) {
    const depth = (s) => { const d = Math.min(...(x.piers.length ? x.piers.map((q) => Math.abs(q - s)) : [1e9])), t = clamp((d - 2.2) / (x.span / 2 - 2.2), 0, 1); return x.thin + (x.deep - x.thin) * (1 - t) ** 2; };
    for (const [c, w, bot, top, inner] of [[RAILC, 12.6, 6.6, -0.72, 1], [ROAD, 21.4, 10.6, -0.3, 0]]) sweep('concrete', (p, s) => {
      const d = depth(s), b = bot / 2 - (d - 2.9) * 0.16, h = w / 2, lip = Math.min(0.75, d * 0.4);
      return [[c - h, top], [c + h, top], [c + h, top - 0.32], [c + bot / 2 + 0.7, top - lip], [c + b, top - d], [c - b, top - d], [c - bot / 2 - 0.7, top - lip], [c - h, top - 0.32]];
    }, { from: x.s0, to: x.s1, sun: (k) => (inner ? k < 5 : k > 5 || k < 1) ? 1 : 0.15 });
    for (const s of x.piers) for (const [c, wide, gi] of [[RAILC, 5.2, 3], [ROAD, 8.4, 1]]) feet.push(pillar(s, c, wide * clamp(x.high / 45, 0.72, 1), 3 * clamp(x.high / 45, 0.6, 1), depth(s) + (gi === 3 ? 0.72 : 0.3), gi));
    // The walls the bridge ends on.
    for (const s of [x.s0, x.s1]) { const p = point(s), g = s === x.s0 ? -1 : 1, L = lit([-Math.sin(p.brg) * g, 0, Math.cos(p.brg) * g], 0.4), z = Math.min(...p.g) - 3, a = clamp(p.h - z, 3, 40); quad('pier', [[LEFT, -0.8], [RIGHT, -0.8], [RIGHT, -a], [LEFT, -a]].map(([r, y]) => v3(p, r, p.h + y)), [[0, 0], [4.5, 0], [4.5, a / 8], [0, a / 8]], [L]); }
  }
  // A slim pillar with rounded corners, a little wider at its head and its foot, in the deck's shade for its upper part.
  function pillar(s, c, wide, thick, under, gi) {
    const p = point(s), top = p.h - under + 0.05, gz = Math.min(p.g[gi], p.g[2], p.g[gi === 1 ? 0 : 4]), rr = Math.min(0.9, thick * 0.3), o = part('pier'), f = [Math.sin(p.brg), 0, -Math.cos(p.brg)], r = [Math.cos(p.brg), 0, Math.sin(p.brg)], mid = v3(p, c, 0);
    const ring = []; for (const [x, y, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (const k of [0, 45, 90]) { const a = ((a0 + k) * Math.PI) / 180; ring.push([x, y, Math.cos(a), Math.sin(a)]); }
    const levels = [0, 2, 4.5, 8, 16, 26, 38, 52].map((d) => top - d).filter((z) => z > gz + 1).concat([gz + 0.8, gz - 8]);
    let run = 0;
    for (let k = 0; k < 12; k++) {
      const A = ring[k], B = ring[(k + 1) % 12], at2 = ([x, y, u, v], z) => { const d = top - z, w = (wide * (d < 7 ? 1 + 0.1 * smooth(1 - d / 7) : 1) + d * 0.012) / 2 - rr, t = (thick + d * 0.022) / 2 - rr; return [x * w + u * rr, y * t + v * rr]; };
      const a0 = at2(A, gz), b0 = at2(B, gz), wd = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]), nr = (b0[1] - a0[1]) / (wd || 1), nf = -(b0[0] - a0[0]) / (wd || 1), N = [r[0] * nr + f[0] * nf, 0, r[2] * nr + f[2] * nf], k0 = o.xyz.length / 3;
      levels.forEach((z, i) => {
        const L = lit(N, smooth((top - z - 14) / 26));
        for (const [m, q] of [A, B].entries()) { const [x, y] = at2(q, z); o.xyz.push(mid[0] + r[0] * x + f[0] * y, z, mid[2] + r[2] * x + f[2] * y); o.uv.push((run + m * wd) / 8, z / 8); o.col.push(...L); }
        if (i) { const q = k0 + 2 * i; o.idx.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); }
      });
      run += wd;
    }
    const w = wide / 2 + 1.6, t = thick / 2 + 1.8, cs = [[-w, -t], [w, -t], [w, t], [-w, t]].map(([x, y]) => [mid[0] + r[0] * x + f[0] * y, 0, mid[2] + r[2] * x + f[2] * y]), UPL = lit([0, 1, 0], 0.8), SL = lit([0, 0, 0], 0);
    quad('barrier', cs.map((q) => [q[0], gz + 0.7, q[2]]), [[0, 0], [1, 0], [1, 1], [0, 1]], [UPL]);
    cs.forEach((q, i) => { const q2 = cs[(i + 1) % 4]; quad('barrier', [[q[0], gz - 9, q[2]], [q2[0], gz - 9, q2[2]], [q2[0], gz + 0.7, q2[2]], [q[0], gz + 0.7, q[2]]], [[0, 0], [1, 0], [1, 1], [0, 1]], [SL]); });
    return { e: mid[0], n: -mid[2], high: top - gz, wide, brg: p.brg };
  }
  if (mouth) portal(into > 0 ? Q[n - 1] : Q[0]);

  // A tunnel's mouth, as at the ends of route 41's bridge: a concrete frame with two openings for the road and one for the trains, and a
  // planted roof over them that runs back only until the hill itself is higher. Its walls go down into the ground.
  function portal(p) {
    const X = [-23.4, -20.6, -10.6, -8.6, 1.6, 3.2, 15.2, 18.4], over = [null, 6.3, null, 6.3, null, 7.6, null];
    const inside = Array.from({ length: 41 }, (_, i) => { const d = at + (into * i * 6) / 1000, [e, k] = local(T.at(d)); return { e, n: k, brg: T.heading(d), h: p.h }; });
    inside[0] = p;
    const spot = (ds, a) => { const f = clamp(ds / 6, 0, 39.999), i = Math.floor(f), t = f - i, A = v3(inside[i], a, 0), B = v3(inside[i + 1], a, 0); return ds < 0 ? [A[0] - Math.sin(p.brg) * into * -ds, 0, A[2] + Math.cos(p.brg) * into * -ds] : A.map((v, k) => lerp(v, B[k], t)); };
    const V = (ds, a, z) => { const q = spot(ds, a); return [q[0], p.h + z, q[2]]; }, ground = (ds, a) => { const q = spot(ds, a); return (ctx.height([q[0], -q[2]]) ?? p.h) - p.h; };
    const front = lit([-Math.sin(p.brg) * into, 0, Math.cos(p.brg) * into]), roof = lit([0, 1, 0]), dim = front.map((v) => v * 0.45);
    const foot = Math.min(-9, ...[-23, -10, 0, 9, 18].map((a) => ground(0, a) - 3)), W = (m, ds, a, b, z0, z1, col) => quad(m, [V(ds, a, z0), V(ds, b, z0), V(ds, b, z1), V(ds, a, z1)], [[a / 8, z0 / 8], [b / 8, z0 / 8], [b / 8, z1 / 8], [a / 8, z1 / 8]], [col]);
    for (let i = 0; i < 7; i++) {
      const a = X[i], b = X[i + 1], o = over[i];
      W('concrete', 0, a, b, o ?? foot, TOP, front);
      if (o == null) continue;
      W('concrete', 0, a, b, foot, -0.7, front);
      for (const e of [a, b]) quad('concrete', [V(0, e, -0.7), V(2.4, e, -0.7), V(2.4, e, o), V(0, e, o)], [[0, 0], [0.3, 0], [0.3, 0.8], [0, 0.8]], [dim]);
      quad('concrete', [V(0, a, o), V(0, b, o), V(2.4, b, o), V(2.4, a, o)], [[0, 0], [1, 0], [1, 0.3], [0, 0.3]], [lit([0, -1, 0])]);
      W('dark', 2.4, a, b, -0.7, o, [0, 0, 0]); // near the front: further in the hill's own ground would show
    }
    const l = X[0], r = X[7], cope = [[-0.9, TOP - 0.5], [-0.9, TOP + 0.5], [1.2, TOP + 0.5], [1.2, TOP - 0.5]];
    for (let i = 0; i < 3; i++) { const [d0, z0] = cope[i], [d1, z1] = cope[i + 1]; quad('barrier', [V(d0, l, z0), V(d0, r, z0), V(d1, r, z1), V(d1, l, z1)], [[0, 0], [5, 0], [5, 0.2], [0, 0.2]], [i === 1 ? roof : front]); }
    let back = 24; while (back < 234 && Math.min(...[l, -10, 0, 9, r].map((a) => ground(back, a))) < TOP + 1) back += 6;
    for (let a = 0; a < back; a += 6) {
      const b = a + 6;
      quad('earth', [V(a, l, TOP), V(a, r, TOP), V(b, r, TOP), V(b, l, TOP)], [[0, a / 9], [4.6, a / 9], [4.6, b / 9], [0, b / 9]], [roof]);
      for (const [e, g] of [[l, -1], [r, 1]]) { const z = Math.min(-6, ground(a, e) - 3, ground(b, e) - 3); quad('concrete', [V(a, e, z), V(b, e, z), V(b, e, TOP), V(a, e, TOP)], [[a / 8, z / 8], [b / 8, z / 8], [b / 8, TOP / 8], [a / 8, TOP / 8]], [lit([Math.cos(p.brg) * g, 0, Math.sin(p.brg) * g])]); }
    }
    quad('concrete', [V(back, l, -6), V(back, r, -6), V(back, r, TOP), V(back, l, TOP)], [[0, 0], [5, 0], [5, 2], [0, 2]], [front]);
    portal.back = back;
  }

  // Overhead line and road lamps: thin square posts.
  const post = (a, b, w) => {
    const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), u = d.map((v) => v / l), x = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], t0 = cr(u, x), tl = Math.hypot(...t0), t = t0.map((v) => (v / tl) * w), k = cr(u, t);
    const c = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => t.map((v, q) => v * i + k[q] * j));
    c.forEach((p, i) => { const q = c[(i + 1) % 4], N = p.map((v, j) => (v + q[j]) / (2 * w)); quad('steel', [a.map((v, j) => v + p[j]), a.map((v, j) => v + q[j]), b.map((v, j) => v + q[j]), b.map((v, j) => v + p[j])], [[0, 0], [0, 0], [0, 0], [0, 0]], [lit(N)]); });
  };
  const line = (pts) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((q) => new THREE.Vector3(...q))), M.wire); l.frustumCulled = false; root.add(l); };
  for (const g of [-1, 1]) {
    const t = RAILC + g * 2.25, m = RAILC + g * 5.55, con = [], mes = [];
    for (let s = 18; s < len - 8; s += 52) {
      const p = point(s), V = (r, z) => v3(p, r, p.h + z);
      post(V(m, -0.7), V(m, 7.4), 0.15); post(V(m, 6.9), V(t, 6.55), 0.06); post(V(m, 5.5), V(t, 6.5), 0.05);
      for (let k = 0; k < 4 && s + 13 * k < len; k++) { const q = point(s + 13 * k), f = k / 4; con.push(v3(q, t, q.h + 5.3)); mes.push(v3(q, t, q.h + 6.55 - 3.8 * f * (1 - f))); }
    }
    line(con); line(mes);
  }
  for (let s = 30; s < len - 10; s += 40) { const p = point(s), V = (r, z) => v3(p, ROAD + r, p.h + z); post(V(0, 0.5), V(0, 9.6), 0.11); for (const g of [-1, 1]) { post(V(0, 9.5), V(g * 2.6, 10.1), 0.07); post(V(g * 1.9, 10), V(g * 3.3, 10.16), 0.13); } }

  for (const [m, o] of Object.entries(parts)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(o.xyz, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); geo.setIndex(o.idx);
    const x = new THREE.Mesh(geo, M[m]); x.frustumCulled = false; root.add(x);
  }
  const X = new THREE.Matrix4(), QT = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  const { GROW } = await import('./places3d.js?v=20261231a');

  // --- what drives ---
  const [power, coach, bus] = await Promise.all([vehicle('train-power-car', 4, root), vehicle('train-trailer-car', 8, root), vehicle('city-bus', 2, root)]);
  const shade = softShadow(12, 7, 27);
  root.add(shade);
  const C = GROW.carShape();
  const cars = [[C.paint, C.body], [C.trim, C.rest]].map(([geo, m]) => { const im = new THREE.InstancedMesh(geo.clone(), m, 12); im.frustumCulled = false; root.add(im); return im; });
  ['#2c7fd6', '#e8e6e0', '#b5232b', '#3b4148', '#f2f2ee', '#c9a227'].forEach((c, i, l) => [i, i + l.length].forEach((k) => cars[0].setColorAt(k, new THREE.Color(c))));
  const total = 2 * power.length + 4 * coach.length + 2.5, NONE = new THREE.Matrix4().makeScale(0, 0, 0), E = new THREE.Euler(0, 0, 0, 'YXZ');
  // Inside the hill a car or train is still there for 30 m behind the mouth, where nobody sees it any more.
  const IN = mouth ? 30 : 0, s0 = into < 0 ? -IN : 0, s1 = len + (into > 0 ? IN : 0);
  const pose = (s, half, r, lift, back, model = 0) => {
    const ends = [s + half, s - half].map((x) => { const q = pos(x), o = x < 0 ? x : x > len ? x - len : 0; return { e: q.e + Math.sin(q.brg) * o, n: q.n + Math.cos(q.brg) * o, h: q.h, brg: q.brg }; }), [a, b] = ends, hd = Math.atan2(a.e - b.e, a.n - b.n);
    E.set(-Math.atan2(a.h - b.h, 2 * half) * (back ? -1 : 1), Math.PI - hd + (back ? Math.PI : 0) + model, 0);
    return X.compose(V.set((a.e + b.e) / 2 + Math.cos(hd) * r, (a.h + b.h) / 2 + lift, -((a.n + b.n) / 2 - Math.sin(hd) * r)), QT.setFromEuler(E), ONE);
  };
  const run = s1 - s0 + total + 20, cycle = Math.max(run / SPEED + 6, 34);
  function drive(t) {
    for (const k of [0, 1]) { // one train each way
      let s = -10 + (((t + k * cycle * 0.5) % cycle) + cycle) % cycle * SPEED;
      for (let i = 0; i < 6; i++) {
        const end = i === 0 || i === 5, v = end ? power : coach, half = v.length / 2, m = k ? s1 - (s - half) : s0 + s - half, on = m - half > s0 - 2 && m + half < s1 + 2;
        v.set(end ? k * 2 + (i ? 1 : 0) : k * 4 + i - 1, on ? pose(m, half, RAIL[k], -0.02, (i === 5) !== !!k) : NONE);
        shade.setMatrixAt(k * 6 + i, on ? pose(m, half, RAIL[k] - 1.6, -0.2, false) : NONE);
        s -= v.length + 0.5;
      }
    }
    const L = s1 - s0, go = (j, v, half) => { const back = j % 2, s = (((t * v + (j * 0.381 * L)) % L) + L) % L, m = back ? s1 - s : s0 + s; return [m, m - half > s0 && m + half < s1, back]; };
    for (let j = 0; j < 2; j++) { const [m, on, back] = go(j, 21, 6); bus.set(j, on ? pose(m, 6, ROAD + (back ? -6.4 : 6.4), -0.19, !!back) : NONE); }
    for (let j = 0; j < 12; j++) { const [m, on, back] = go(j + 2, CAR, 2.4), x = on ? pose(m, 2.4, ROAD + (back ? -2.7 : 2.7), -0.19, !!back, -Math.PI / 2) : NONE; for (const im of cars) im.setMatrixAt(j, x); }
    for (const im of cars) im.instanceMatrix.needsUpdate = true;
    power.done(); coach.done(); bus.done(); shade.instanceMatrix.needsUpdate = true;
  }

  // On the ground, as at route 41's bridge: the shade of deck and pillars, cleared earth at the pillars' feet. And the drawn line without this stretch.
  const id = `m3d-way-${site.id}`, cast = ([e, k], h) => [e - 0.5 * h, k + 0.35 * h];
  const shadow = (r) => Q.filter((_, i) => i % 3 === 0 || i === n - 1).map((p) => cast([p.e + Math.cos(p.brg) * r, p.n - Math.sin(p.brg) * r], Math.max(0, p.h - p.g[2])));
  K.groundLayers(ctx, id, [{ k: 'pad', ring: [...shadow(LEFT), ...shadow(RIGHT).reverse()], c: '#060a12', o: 0.42 }, ...feet.flatMap(({ e, n: k, high, wide, brg }) => {
    const x = (Math.cos(brg) * wide) / 2, y = (-Math.sin(brg) * wide) / 2, h = high * 0.8, big = clamp(high / 45, 0.6, 1);
    return [{ k: 'pad', ring: [[e - x, k - y], cast([e - x, k - y], h), cast([e + x, k + y], h), [e + x, k + y]], c: '#060a12', o: 0.42 },
      ...[1, 0.72].map((size) => ({ k: 'pad', c: '#a58560', o: 0.32, ring: Array.from({ length: 18 }, (_, i) => { const q = (i / 18) * 2 * Math.PI, rad = big * size * (12 + 2.4 * Math.sin(i * 2.3 + e) + 1.6 * Math.sin(i * 3.7 + k)); return [e + Math.cos(q) * rad * (1 + wide / 24), k + Math.sin(q) * rad]; }) }))];
  })]);
  if (!cuts.has(route)) cuts.set(route, { T, props: site.props, list: new Map() });
  cuts.get(route).list.set(site.id, [Q[0].d, mouth && into > 0 ? at + site.km : Q[n - 1].d]);
  if (mouth && into < 0) cuts.get(route).list.set(site.id, [at - site.km, Q[n - 1].d]);
  if (site.also) { // the same track under a second route's name
    const id2 = site.also.properties.id, T2 = wayTrack(site.also.geometry.coordinates), near = (p) => { let b = [1e9, 0]; for (let d = 0; d < T2.total; d += 0.01) { const q = T2.on(d), m = Math.hypot(q[0] - p[0], q[1] - p[1]); if (m < b[0]) b = [m, d]; } return b[1]; };
    T2.between = between(T2);
    if (!cuts.has(id2)) cuts.set(id2, { T: T2, props: site.also.properties, list: new Map() });
    cuts.get(id2).list.set(site.id, [near(T.at(Q[0].d)), near(T.at(Q[n - 1].d))].sort((a, b) => a - b));
  }
  syncLines(map);
  if (!listening) listening = true, map.on('terrain', () => syncLines(map));

  const base = ctx.height([0, 0]) ?? 0;
  return {
    scene,
    t0: 0,
    // For the page: how high the deck stands over the ground at the place, and where the train along the line is at a mouth at time t.
    info: { deck: Q[mouth ? (into > 0 ? n - 1 : 0) : Q.findIndex((p) => p.d >= at)].h, len, from: +Q[0].d.toFixed(3), to: +Q[n - 1].d.toFixed(3), tall: Math.round(Math.max(...Q.map((p) => p.h - p.g[2]))), ends: [0, n - 1].map((i) => +(Q[i].h - Q[i].g[2]).toFixed(1)), back: mouth ? portal.back : undefined, spans: spans.map((x) => `${x.piers.length}x${Math.round(x.span)}`).join() },
    // The time at which the front of the train along the line passes the place.
    pass: ((mouth ? (into > 0 ? len : 0) : (at - Q[0].d) * 1000) - s0 + 10) / SPEED,
    update(t) {
      const ex = ctx.scale() || 1;
      root.scale.y = ex;
      root.position.y = -base * ex;
      drive(ctx.reducedMotion ? 12 : t);
    },
    free() {
      const shared = new Set(cars.map((x) => x.material)); for (const m of Object.values(GROW.materials())) shared.add(m); // the cars' paint belongs to all places
      scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); for (const m of [o.material].flat()) if (m && ![...Object.values(paint), C.body, C.rest].includes(m) && !shared.has(m)) { m.map?.dispose(); m.dispose(); } });
      for (const k of ['pad', 'path', 'shadow']) if (map.getLayer(`${id}-${k}`)) map.removeLayer(`${id}-${k}`);
      if (map.getSource(id)) map.removeSource(id);
    },
  };
}
