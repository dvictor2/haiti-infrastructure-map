// Airports for the Development tab: existing airfields from OpenStreetMap, and screening-level proposals.
// Run: node tools/build-airports.mjs  →  data/airports.geojson
//
// Rules (all distances straight-line):
//  1. Existing: every aerodrome mapped in OpenStreetMap, with its mapped runway length and surface.
//  2. Proposed: the places in source/airport-sites.json, chosen by the user on 2026-12-23 after checking houses,
//     water, floods, farmland and hills (docs/places-check.md). This script picks no place by itself any more. The
//     old automatic pick looked only at height, rivers and people: it put one airport in a lake and others on houses.
//     - better runway at today's length (Jacmel, Jérémie, Île-à-Vache), or longer on one side (Les Cayes);
//     - a new runway outside town where a longer one would cross houses or the sea: `field` names the old airfield,
//       which stays on the map as an existing one;
//     - new airports for Gonaïves and Miragoâne, and the national cargo and backup airport;
//     - Ganthier (`far`), for people far from every other airport. It is only 23 km from the Port-au-Prince airport, under
//       the 30 km of our old rule, and partly in a planned farm zone (`farm`): the user kept it knowing this, and the page says so.
//     - `farm`: a real part of the runway lies in a planned farm zone (Les Cayes, Ouanaminthe, Hinche, Ganthier), and the page says so.
//  3. Worked out here from the place: height, distance to the planned rail, department, and people: within 60 km for
//     the national airport, within 15 km where an airfield exists today, and for a town without one the people who
//     live over 45 km from every other airport with a paved runway (today's or proposed) and within 45 km of this one.
import { readFileSync, writeFileSync } from 'node:fs';
import { createDem } from './dem.mjs';
import { haversine, distToLine, pointInRing } from './geo.mjs';

const read = (u) => JSON.parse(readFileSync(new URL(u, import.meta.url)));
const osm = read('./.cache/raw/airports.json').elements;
const plan = read('../data/plan.geojson').features;
const depts = read('../data/departments.geojson').features;
const pop = read('../data/pop.json').points; // [lon, lat, people]
const dem = createDem(11);
const plans = read('../source/airport-sites.json');

const places = plan.filter((f) => ['city', 'town'].includes(f.properties.category));
// Inside a department polygon, or (on the coast, just outside the outline) the department of the nearest town.
const deptAt = (p) => depts.find((d) => d.geometry.coordinates.some((poly) => pointInRing(p, poly[0])))?.properties.name
  ?? places.reduce((b, f) => { const d = haversine(p, f.geometry.coordinates); return d < b.d ? { d, dept: f.properties.dept } : b; }, { d: Infinity }).dept ?? null;
const inHaiti = (p) => depts.some((d) => d.geometry.coordinates.some((poly) => pointInRing(p, poly[0])));
const stations = plan.filter((f) => f.properties.category === 'station').map((f) => f.geometry.coordinates);
const railLines = plan.filter((f) => f.properties.mode === 'Rail + highway').map((f) => f.geometry.coordinates);
const toRail = (p) => Math.min(...stations.map((s) => haversine(p, s)), ...railLines.map((c) => distToLine(p, c)));
const toTown = (s) => haversine(s.p, (places.find((f) => f.properties.name === s.place) ?? lost(`no town called "${s.place}"`)).geometry.coordinates);
const popWithin = (p, km, filter = () => true) => pop.reduce((s, q) => (filter(q) && haversine(p, q) <= km ? s + q[2] : s), 0);

// ---------- 1. existing airfields ----------
const centre = (e) => e.center ?? (e.lat ? { lat: e.lat, lon: e.lon } : e.bounds ? { lat: (e.bounds.minlat + e.bounds.maxlat) / 2, lon: (e.bounds.minlon + e.bounds.maxlon) / 2 } : null);
const runways = osm.filter((e) => e.tags.aeroway === 'runway' && e.geometry).map((e) => {
  const g = e.geometry.map((p) => [p.lon, p.lat]);
  let m = 0;
  for (let i = 1; i < g.length; i++) m += haversine(g[i - 1], g[i]);
  return { g, m: Math.round(m * 1000), surface: e.tags.surface ?? null };
});
const seen = new Set();
const fields = [];
for (const e of osm.filter((x) => x.tags.aeroway === 'aerodrome')) {
  const c = centre(e);
  if (!c || seen.has(e.tags.name)) continue;
  seen.add(e.tags.name);
  const p = [c.lon, c.lat];
  const rw = runways.filter((r) => distToLine(p, r.g) < 3).sort((a, b) => b.m - a.m)[0];
  const intl = /international/i.test(e.tags['aerodrome:type'] ?? '') || /International/.test(e.tags.name ?? '');
  const paved = rw && /concrete|asphalt|paved/.test(rw.surface ?? '');
  fields.push({ p, name: e.tags.name, iata: e.tags.iata ?? null, intl, runway: rw?.m ?? null, surface: rw?.surface ?? null, paved });
}

// ---------- 2. proposed, from the fixed list ----------
const lost = (what) => { throw new Error(`source/airport-sites.json: ${what}. Nothing written.`); };
const fieldOf = (name) => fields.find((f) => f.name === name) ?? lost(`no airfield called "${name}" in OpenStreetMap`);
const upgrades = plans.upgrades.map((u) => {
  const f = fieldOf(u.field);
  return { ...u, f, p: f.p, runway: u.same ? f.runway : u.runway };
});
const sites = plans.sites.map((s) => ({ ...s, p: s.at, f: s.field ? fieldOf(s.field) : null }));
for (const s of [...upgrades, ...sites]) if (s.ends && Math.abs(haversine(...s.ends) * 1000 - s.runway) > 25) lost(`${s.id}: the runway line is ${Math.round(haversine(...s.ends) * 1000)} m, not ${s.runway} m`);
const ids = [...Object.values(plans.existing), ...[...plans.upgrades, ...plans.sites].flatMap((s) => [s.id, s.line]), ...plans.leftOut.flatMap((s) => s.ids)].filter(Boolean);
if (new Set(ids).size !== ids.length) lost('a number is used twice');
await dem.preload(sites.map((s) => s.p), 0);
// Airports with a good paved runway, today or proposed: who lives near one is not "newly served" by the next.
const served = (self) => [...fields.filter((f) => f.paved && f.runway >= 1200), ...upgrades, ...sites.filter((s) => s !== self && !(s.kind === 'airportNew' && !s.f && sites.indexOf(s) > sites.indexOf(self)))].map((s) => s.p);
const cells = pop.filter((q) => inHaiti([q[0], q[1]]));
const gain = (site) => {
  const S = served(site);
  return cells.reduce((sum, q) => (haversine(site.p, q) <= 45 && Math.min(...S.map((s) => haversine([q[0], q[1]], s))) > 45 ? sum + q[2] : sum), 0);
};

// ---------- output ----------
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const out = [];
const point = (p) => ({ type: 'Point', coordinates: p.map(r5) });
const strip = (s, dept) => s.line && out.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: s.ends.map((q) => q.map(r5)) }, properties: { id: s.line, theme: 'air', status: 'proposed', kind: 'runway', place: s.place, runway: s.runway, dept } });
let next = Math.max(...ids.map((id) => +id.slice(1))) + 1; // an airfield that is new in OpenStreetMap takes a free number
for (const f of fields) {
  out.push({ type: 'Feature', geometry: point(f.p), properties: { id: plans.existing[f.name] ?? `d${next++}`, theme: 'air', status: 'existing', kind: f.intl ? 'airportIntl' : 'airfield', name: f.name, iata: f.iata, runway: f.runway, surface: f.surface, dept: deptAt(f.p), src: 'osm' } });
}
for (const u of upgrades) {
  const dept = deptAt(u.p);
  out.push({ type: 'Feature', geometry: point(u.p), properties: { id: u.id, theme: 'air', status: 'proposed', kind: 'airportUpgrade', place: u.place, field: u.field, capital: u.capital ?? null, runway: u.runway, current: u.f.runway, surface: u.f.surface, island: !!u.island, strategic: false, ...(u.side ? { side: u.side } : {}), ...(u.farm ? { farm: true } : {}), people: Math.round(popWithin(u.p, 15)), dept } });
  strip(u, dept);
}
for (const s of sites) {
  const dept = deptAt(s.p);
  const elev = dem.elevation(...s.p);
  const old = s.f ? { field: s.field, old: plans.existing[s.field], current: s.f.runway, island: !!s.island, strategic: !!s.strategic, km: Math.round(toTown(s) * 10) / 10 } : {};
  const far = s.far ? { km: Math.round(toTown(s) * 10) / 10, toIntl: Math.round(Math.min(...fields.filter((f) => f.intl).map((f) => haversine(s.p, f.p)))) } : {};
  const people = s.kind === 'airportHub' ? popWithin(s.p, 60) : s.f ? popWithin(s.p, 15) : gain(s);
  out.push({ type: 'Feature', geometry: point(s.p), properties: { id: s.id, theme: 'air', status: 'proposed', kind: s.kind, place: s.place, capital: s.capital ?? null, ...old, ...far, ...(s.farm ? { farm: true } : {}), runway: s.runway, elev: Math.round(elev), rail: Math.round(toRail(s.p) * 10) / 10, dept, people: Math.round(people) } });
  strip(s, dept);
}
out.sort((a, b) => a.properties.id.slice(1) - b.properties.id.slice(1));
writeFileSync(new URL('../data/airports.geojson', import.meta.url), JSON.stringify({ type: 'FeatureCollection', features: out }));
for (const f of out) {
  const p = f.properties;
  if (p.kind === 'runway') continue;
  console.log(p.status.padEnd(9), p.kind.padEnd(15), (p.name ?? p.field ?? p.place ?? '').slice(0, 44).padEnd(45), p.runway ?? '', p.current ? `(now ${p.current})` : '', p.people ? `people ${p.people}` : '', p.rail != null ? `rail ${p.rail} km` : '', p.elev != null ? `${p.elev} m` : '', p.dept);
}
