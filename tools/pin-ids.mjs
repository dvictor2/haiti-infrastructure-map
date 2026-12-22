// Permanent numbers for the pins the plan builder places itself (stations, terminals, river bridges, tolls).
// Shared links (#f=310) and data/stats.json use these numbers, so a pin keeps its number for good: source/pin-ids.json lists
// every number ever given. A pin that disappears keeps its line there, and a new pin takes the next free number.
import { readFileSync, writeFileSync } from 'node:fs';
import { haversine } from './geo.mjs';
const FILE = new URL('../source/pin-ids.json', import.meta.url);

export function numberPins(pins, firstId) {
  const book = JSON.parse(readFileSync(FILE)), before = JSON.stringify(book), free = new Map(Object.entries(book).map(([id, [category, name, x, y]]) => [+id, { category, name, at: [x, y] }]));
  const pairs = [];
  pins.forEach((f, i) => {
    for (const [id, b] of free) {
      if (b.category !== f.properties.category) continue;
      const d = haversine(b.at, f.geometry.coordinates), named = b.name === f.properties.name;
      if (named || d < 1) pairs.push([(named ? 0 : 1000) + d, i, id]); // the same name first, the nearest of them; then a renamed pin in the same spot
    }
  });
  pairs.sort((a, b) => a[0] - b[0]);
  const got = new Map(), used = new Set();
  for (const [, i, id] of pairs) if (!got.has(i) && !used.has(id)) got.set(i, id), used.add(id);
  let next = Math.max(firstId - 1, ...free.keys()) + 1;
  pins.forEach((f, i) => {
    const id = got.get(i) ?? next++, b = free.get(id);
    if (!b) console.log(`new pin ${id}: ${f.properties.name}`);
    else if (b.name !== f.properties.name) console.log(`pin ${id} renamed: ${b.name} -> ${f.properties.name}`);
    f.id = f.properties.id = id;
    book[id] = [f.properties.category, f.properties.name, ...f.geometry.coordinates];
  });
  for (const [id, b] of free) if (!used.has(id)) console.log(`pin ${id} no longer in the plan: ${b.name}`);
  if (JSON.stringify(book) !== before) writeFileSync(FILE, '{\n' + Object.entries(book).map(([id, b]) => `"${id}": ${JSON.stringify(b)}`).join(',\n') + '\n}\n');
  return pins.sort((a, b) => a.properties.id - b.properties.id);
}
