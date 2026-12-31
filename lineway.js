// Where a railway with a road beside it can lie along a line of the plan: smooth curves, a gentle grade, never under the ground,
// and the good spot for a tunnel's mouth. Only numbers, no drawing: way3d.js builds from it, tools/look/places/spots.mjs searches with it.
// Distances d in km along the line, heights in metres. `r`: metres to the right of the line.
const DEG = Math.PI / 180;
export const LEFT = -20.3, RIGHT = 15.5; // the edges of the deck
export const STEP = 8; // metres between two points
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function wayTrack(coords) {
  const km = (a, b) => Math.hypot((b[0] - a[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * DEG), (b[1] - a[1]) * 110.574), cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + km(coords[i - 1], coords[i]));
  const total = cum.at(-1);
  const on = (d) => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), [a, b] = [coords[i - 1], coords[i]]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  // The drawn line has corners; a train needs curves.
  const at = (d) => { const R = Math.min(0.2, d, total - d); if (!(R > 0.001)) return on(clamp(d, 0, total)); let x = 0, y = 0; for (let i = -10; i <= 10; i++) { const p = on(d + (i / 10) * R); x += p[0]; y += p[1]; } return [x / 21, y / 21]; };
  const heading = (d) => { const a = at(clamp(d - 0.03, 0, total)), b = at(clamp(d + 0.03, 0, total)); return Math.atan2((b[0] - a[0]) * Math.cos(a[1] * DEG) * 111320, (b[1] - a[1]) * 110574); }; // radians from north
  return { total, on, at, heading, beside: (d, r) => { const p = at(d), h = heading(d); return [p[0] + (Math.cos(h) * r) / (111320 * Math.cos(p[1] * DEG)), p[1] - (Math.sin(h) * r) / 110574]; } };
}
// The height of the deck over the ground `g`: never under it, never steeper than 2.5 %.
export function formation(g, step = STEP, grade = 0.025) {
  const h = Float64Array.from(g), s = grade * step;
  for (let i = 1; i < h.length; i++) h[i] = Math.max(h[i], h[i - 1] - s);
  for (let i = h.length - 2; i >= 0; i--) h[i] = Math.max(h[i], h[i + 1] - s);
  const w = Math.round(48 / step);
  return h.map((_, i) => { let q = 0, n = 0; for (let k = Math.max(0, i - w); k <= Math.min(h.length - 1, i + w); k++) (q += h[k]), n++; return q / n + 1.2; });
}
// Points of the way between two distances; `height([lng, lat])` in metres.
export function wayPoints(T, from, to, height) {
  const n = Math.max(2, Math.round(((to - from) * 1000) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => {
    const d = from + ((to - from) * i) / n, g = [LEFT, -10, 0, 9, RIGHT].map((r) => height(T.beside(d, r)) ?? 0);
    return { d, g, top: Math.max(...g), brg: T.heading(d) };
  });
}
// The lowest height of the deck at each point: the ground; at a river bridge 11 m over the river; along `raise: [km, km]`, a long low bridge
// over flat wet land, at least 8 m over the ground (so on pillars), and 11 m at every further river in `over: [km, ...]`.
export function deckFloor(P, { kind, at, raise, over = [] }) {
  const tops = P.map((p) => p.top), lift = (i, m) => { tops[i] = Math.max(tops[i], Math.min(...P[i].g) + m); };
  if (kind === 'river') P.forEach((p, i) => { if ([at, ...over].some((d) => Math.abs(p.d - d) < 0.11)) lift(i, 11); if (raise && p.d >= raise[0] && p.d <= raise[1]) lift(i, 8); });
  return tops;
}
// The mouth of a tunnel near `d`: the train goes into the hill in the direction `into` (1: along the line, -1: against it).
// Good: outside the way lies near the ground, inside the hill rises over the whole width at once.
export function mouthNear(T, d, into, height, reach = 0.75) {
  const D = 0.55, P = wayPoints(T, clamp(d - reach - D, 0, T.total), clamp(d + reach + D, 0, T.total), height), n = Math.round(420 / STEP);
  let best = null;
  P.forEach((p, i) => {
    if (Math.abs(p.d - d) > reach) return;
    const out = Array.from({ length: n }, (_, k) => P[i - into * k]), hill = [3, 6, 9].map((k) => P[i + into * k]);
    if (out.some((x) => !x) || hill.some((x) => !x)) return;
    const h = formation(out.map((x) => x.top)), float = h[0] - Math.min(...p.g), high = Math.max(...out.map((x, k) => h[k] - x.g[2]));
    const rise = hill.map((x) => Math.min(...x.g) - h[0]); // the hill over the deck 24, 48 and 72 m in, at its lowest side
    const score = Math.min(rise[0], 8) * 0.8 + Math.min(rise[1], 16) + Math.min(rise[2], 22) * 0.6 - float * 1.2 - high * 0.25 - Math.abs(p.d - d) * 8;
    if (!best || score > best.score) best = { d: p.d, score, float, high, rise, h: h[0] };
  });
  return best;
}
