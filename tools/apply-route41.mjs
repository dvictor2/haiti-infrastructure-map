// Route 41 (Hinche to Cap-Haïtien): put the approved mountain line into the plan (Dec 2026).
// The line, its track heights and its bridge / tunnel sections were designed in proposal-route41/ and are kept in
// source/route41-proposal.json. This swaps that stretch into source/route-redraws.json and writes the design
// heights the map uses (data/route41-design.json), so the card, the profile and the 3D bridge all agree.
// Run after tools/redraw-routes.mjs:  node tools/apply-route41.mjs && node tools/build-data.mjs && node tools/build-numbers.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { haversine, simplify, r5 } from './geo.mjs';
const url = (u) => new URL(u, import.meta.url);
const read = (u) => JSON.parse(readFileSync(url(u)));
const P = read('../source/route41-proposal.json');
const redraws = read('../source/route-redraws.json');
const old = redraws[41];
const pts = P.points.map((p) => [p[0], p[1]]);
const nearest = (q) => old.reduce((b, p, i) => (haversine(p, q) < haversine(old[b], q) ? i : b), 0);
const same = haversine(old[nearest(pts[Math.floor(pts.length / 2)])], pts[Math.floor(pts.length / 2)]) < 0.06;
if (!same) {
  const a = nearest(pts[0]), b = nearest(pts.at(-1));
  // drop old points that would make the line double back at either join
  const before = old.slice(0, a + 1).filter((p) => haversine(p, pts[0]) > 0.25);
  const after = old.slice(b).filter((p) => haversine(p, pts.at(-1)) > 0.25);
  redraws[41] = [...before, ...simplify(pts, 0.0012), ...after].map(r5);
  writeFileSync(url('../source/route-redraws.json'), JSON.stringify(redraws));
}
const line = redraws[41];
const km = line.slice(1).reduce((s, p, i) => s + haversine(line[i], p), 0);
const start = line.slice(1, nearestIn(line, pts[0]) + 1).reduce((s, p, i) => s + haversine(line[i], p), 0);
function nearestIn(l, q) { return l.reduce((b, p, i) => (haversine(p, q) < haversine(l[b], q) ? i : b), 0); }
writeFileSync(url('../data/route41-design.json'), JSON.stringify({
  note: 'Design heights for route 41, every 20 m: lng, lat, track height, ground height (m). Screening level.',
  stepM: 20, startKm: +start.toFixed(3), sections: P.sections.map((s) => (s.type === 'bridge' && [24.04, 28.04].includes(s.from) ? { ...s, river: true } : s)), points: P.points.map((p) => p.slice(0, 4)),
}));
console.log(`#41: ${line.length} points, ${km.toFixed(1)} km; designed stretch starts at km ${start.toFixed(2)}`, same ? '(already applied)' : '');
