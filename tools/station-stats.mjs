// People near each city, town and station (data/stats.json, keyed by pin number), counted from the population cells.
// tools/build-data.mjs calls this every time it writes the plan, so a new pin number can never show another place's people.
// Same count as tools/build-dev.mjs. By hand: node tools/station-stats.mjs   (only compares)   ·   --write   (saves)
// The population files are in tools/.cache/raw (tools/fetch-sources.sh), or read from the main project next to this folder.
// Without them, a pin that has moved or is new loses its figures: no number is better than a wrong one.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { haversine } from './geo.mjs';

const FILE = new URL('../data/stats.json', import.meta.url);
const RAW = [new URL('./.cache/raw/', import.meta.url), new URL(`file://${homedir()}/Developer/haiti-infrastructure-map/tools/.cache/raw/`)]
  .find((d) => ['kontur-points.json', 'hti_pd_2020_1km_UNadj_ASCII_XYZ.csv'].every((f) => existsSync(new URL(f, d))));
const KINDS = ['city', 'town', 'station'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function counter() {
  const D = 1 / 120, key = (x, y) => `${Math.floor(x / D)},${Math.floor(y / D)}`, people = new Map();
  for (const [x, y, v] of JSON.parse(readFileSync(new URL('kontur-points.json', RAW)))) people.set(key(x, y), (people.get(key(x, y)) ?? 0) + v);
  const cells = readFileSync(new URL('hti_pd_2020_1km_UNadj_ASCII_XYZ.csv', RAW), 'utf8').trim().split('\n').slice(1)
    .map((l) => l.split(',').map(Number)).map(([x, y]) => [x, y, people.get(key(x, y)) ?? 0]).filter((c) => c[2]);
  return (p) => {
    const s = { p5: 0, p10: 0, p25: 0 };
    for (const c of cells) {
      if (Math.abs(c[1] - p[1]) > 0.23) continue;
      const d = haversine(p, c);
      if (d <= 25) (s.p25 += c[2]), d <= 10 && (s.p10 += c[2]), d <= 5 && (s.p5 += c[2]);
    }
    return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Math.round(v)]));
  };
}

// features: the plan as it is now; before: the plan the current figures were made for.
export function refreshStats(features, before = [], { write = true } = {}) {
  if (!existsSync(FILE)) return console.log('data/stats.json: not there yet, tools/build-dev.mjs makes it');
  const stats = JSON.parse(readFileSync(FILE)), was = stats.places, old = new Map(before.map((f) => [f.properties.id, f])), count = RAW ? counter() : null;
  stats.places = {};
  const lost = [], changed = [];
  for (const f of features.filter((x) => KINDS.includes(x.properties.category))) {
    const { id, name } = f.properties, o = old.get(id);
    const now = count ? count(f.geometry.coordinates) : o && o.properties.category === f.properties.category && same(o.geometry.coordinates, f.geometry.coordinates) ? was[id] : null;
    if (now) stats.places[id] = now;
    else lost.push(`${id} ${name}`);
    if (now && !same(now, was[id])) changed.push(`${id} ${name}: ${was[id]?.p5 ?? 'none'} -> ${now.p5}`);
  }
  if (changed.length) console.log(`people within 5 km, ${changed.length} changed:\n  ${changed.join('\n  ')}`);
  if (lost.length) console.warn(`WARNING: population files missing, no people figures for: ${lost.join(', ')}. Run tools/fetch-sources.sh, then node tools/station-stats.mjs --write`);
  if (write && !same(stats.places, was)) writeFileSync(FILE, JSON.stringify(stats));
  return { changed, lost };
}

if (process.argv[1]?.endsWith('/station-stats.mjs')) {
  const plan = JSON.parse(readFileSync(new URL('../data/plan.geojson', import.meta.url))).features, r = refreshStats(plan, plan, { write: process.argv.includes('--write') });
  if (r && !r.changed.length) console.log('every city, town and station has its own figures');
}
