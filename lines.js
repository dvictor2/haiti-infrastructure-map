/* The numbered rail + highway routes as a railway would show them: clean names, stops in order, minutes from
 * the start, tunnels and bridges in their place, today's time next to the plan's.
 *
 * Nothing here is stored in the data: stops are worked out from the plan (ring stations that serve the route, and
 * cities and towns close to its line). A town without a station in the plan is always shown as a town. */

const NEAR_KM = 3.5; // a town further than this from the line is not "on" it
const END_KM = 2.5; // a stop this close to the end of the line is its end stop
const BRIDGE41 = { at: [-72.1752, 19.5917], m: 940 };
const ALIAS = { pap: 'port-au-prince' };

// The colour of each numbered route: red for the main line, one calm colour for each part of the country.
// `map` is the colour on the light map, on plates and on signs (white numbers read at 4.5:1 or better);
// `sat` is the line's colour over the dark satellite photo.
export const GROUPS = {
  core: { ids: [31, 30, 7, 2, 45], map: '#D6001C', sat: '#FF4242' },
  south: { ids: [1, 3, 4, 5, 10], map: '#23805A', sat: '#4FD08A' },
  west: { ids: [6, 9, 11, 12, 44, 52], map: '#98267F', sat: '#F07AD0' },
  north: { ids: [32, 33, 34, 35, 36, 37, 50], map: '#70330F', sat: '#E0B07A' },
  centre: { ids: [38, 39, 40, 41, 42, 43, 46, 47], map: '#164A54', sat: '#B9D6D8' },
};
const GROUP_OF = new Map(Object.values(GROUPS).flatMap((g) => g.ids.map((id) => [id, g])));
export const routeColor = (id, sat) => (GROUP_OF.get(Number(id)) ?? GROUPS.core)[sat ? 'sat' : 'map'];

export function createLines(ctx) {
  const { t, esc, bridgeOver, placeName, norm, haversine, projectOn, placeKey, fmtKm, fmtM, fmtMin, ENG, RAIL_MODE } = ctx;
  const isRail = (f) => f.properties.mode === RAIL_MODE && f.geometry.type === 'LineString';
  const rail = () => ctx.plan().features.filter(isRail).sort((a, b) => a.properties.id - b.properties.id);

  // "PAP to Hinche" → ['pap', 'hinche']; the island ridges name their two ends in the subtitle.
  function nameParts(p) {
    let parts = p.name.split(/\s+to\s+/i);
    if (parts.length !== 2) parts = (p.subtitle ?? '').split(' · ').at(-1).split(/\s+to\s+/i);
    return parts.length === 2 ? parts.map((s) => s.replace(/\(.*?\)/g, '').replace(/\s+via\s+.*$/i, '').replace(/\s+/g, ' ').trim()) : null;
  }
  const keyOf = (s) => { const k = placeKey(s); return ALIAS[k] ?? k; };
  const same = (a, b) => a.length > 2 && b.length > 2 && (a.startsWith(b) || b.startsWith(a));

  const cache = new Map();
  function line(f) {
    const id = f.properties.id;
    if (!cache.has(id)) cache.set(id, build(f));
    return cache.get(id);
  }
  function build(f) {
    const p = f.properties, c = f.geometry.coordinates, total = f._cum.at(-1);
    const parts = nameParts(p);
    const by = new Map();
    const rivers = [];
    for (const g of ctx.plan().features) {
      const q = g.properties;
      if (g.geometry.type !== 'Point') continue;
      const serves = () => (q.serves ?? '').split(' · ').includes(p.name);
      if (q.category === 'station' && serves()) {
        const r = projectOn(f, g.geometry.coordinates), k = placeKey(q.city);
        by.set(k, { ...by.get(k), key: k, name: q.city, station: q.id, d: r.d, off: 0, pt: g.geometry.coordinates });
      } else if (q.category === 'city' || q.category === 'town') {
        const b = f._bbox, x = g.geometry.coordinates;
        if (x[0] < b[0] - 0.05 || x[0] > b[2] + 0.05 || x[1] < b[1] - 0.05 || x[1] > b[3] + 0.05) continue;
        const r = projectOn(f, x);
        if (r.dist > NEAR_KM || p.base?.some((a, i, b) => i % 2 === 0 && r.d > a && r.d < b[i + 1])) continue; // no stop inside a long low tunnel
        const name = q.name.replace(/\s*\(.*\)$/, ''), k = placeKey(name), was = by.get(k);
        if (was?.station) was.place = q.category === 'city' || !was.place ? q.id : was.place;
        else if (!was || q.category === 'city') by.set(k, { key: k, name, place: q.id, d: r.d, off: r.dist, pt: x });
      } else if (q.category === 'rivercross' && serves()) {
        rivers.push({ river: q.id, name: bridgeOver(q.river), d: projectOn(f, g.geometry.coordinates).d, pt: g.geometry.coordinates });
      }
    }
    let stops = [...by.values()].sort((a, b) => a.d - b.d);
    // Some lines are drawn from their second-named end. Read them the way they are named.
    const first = stops[0], last = stops.at(-1);
    let rev = false;
    if (parts) {
      const [a, b] = parts.map(keyOf);
      if (/ouest|west/.test(a) || /ouest|west/.test(b)) rev = /ouest|west/.test(a) !== c[0][0] < c.at(-1)[0];
      else rev = (!!last && total - last.d < END_KM && same(last.key, a)) || (!!first && first.d < END_KM && same(first.key, b));
    }
    const flip = (d) => (rev ? total - d : d);
    for (const s of [...stops, ...rivers]) s.d = flip(s.d);
    stops.sort((a, b) => a.d - b.d);
    // The two ends: the stop already there, else the place the route is named after.
    const ends = [0, total].map((d, i) => {
      const near = stops.filter((s) => Math.abs(s.d - d) < END_KM);
      const want = parts && keyOf(parts[i]);
      const hit = near.find((s) => want && same(s.key, want)) ?? near.find((s) => s.station);
      if (hit) return Object.assign(hit, { d });
      const known = want && ctx.places().find((x) => same(placeKey(x.properties.name), want));
      const pt = rev === (i === 0) ? c.at(-1) : c[0];
      const off = known ? haversine(known.geometry.coordinates, pt) : 0;
      return { key: want ?? `end${i}`, name: known?.properties.name ?? parts?.[i] ?? '', place: known?.properties.id, d, off, pt: known ? known.geometry.coordinates : pt, border: /jiman|malpasse/.test(want ?? ''), bare: !known };
    });
    stops = stops.filter((s) => !ends.includes(s) && s.d > 1.5 && s.d < total - 1.5);
    stops = [ends[0], ...stops, ends[1]];
    for (const s of stops) if (/border/i.test(s.name)) [s.name, s.border] = [s.name.replace(/\s*border\s*/i, ''), true];
    for (const s of stops) [s.full, s.name] = [s.name, placeName(s.name)]; // full: the official name, for the search
    if (p.id === 41) rivers.push({ bridge3d: true, name: t('route.bridgeLen', { m: fmtM(BRIDGE41.m) }), d: flip(projectOn(f, BRIDGE41.at).d), pt: BRIDGE41.at });
    return { f, id: p.id, total, rev, stops, marks: rivers, flip };
  }

  // Which other routes stop at the same place.
  let meet = null;
  function linksAt(key, except) {
    if (!meet) {
      meet = new Map();
      for (const f of rail()) for (const s of line(f).stops) meet.set(s.key, [...(meet.get(s.key) ?? []), f.properties.id]);
    }
    return (meet.get(key) ?? []).filter((id) => id !== except);
  }

  // Clean title: the two end stops. The island ridges carry the island's name.
  function title(f) {
    const p = f.properties;
    if (!isRail(f)) return { text: ctx.displayName(p) };
    if (!/\sto\s/i.test(p.name)) return { text: placeName(p.name.replace(/\s*(Ridge|Coast) Corridor$/i, '')) };
    const { stops } = line(f);
    const via = p.name.match(/\svia\s+(.+)$/i)?.[1];
    return { a: stops[0].name, b: stops.at(-1).name, text: `${stops[0].name} – ${stops.at(-1).name}`, full: `${stops[0].full} – ${stops.at(-1).full}`, sub: via ? t('route.via', { name: placeName(via) }) : /coast$/i.test(p.name) ? t('route.coast') : '' };
  }
  const no = (id, cls = '') => `<span class="no ${cls}" style="--r:${routeColor(id)}">${id}</span>`;

  function times(f) {
    const p = f.properties, r = ctx.today()?.[p.id];
    const ok = r && r.snapKm <= 3;
    return { train: p.km / ENG.rail.train, car: p.km / ENG.rail.car, now: ok ? r.min / 60 : null, nowKm: ok ? r.km : null };
  }

  // One line of the departures board.
  function boardRow(f) {
    const n = title(f), h = times(f);
    return `<li><button class="line-row" data-id="${f.properties.id}">${no(f.properties.id)}
      <span class="t"><b>${n.a ? `<span class="nw">${esc(n.a)} –</span> <span class="nw">${esc(n.b)}</span>` : esc(n.text)}</b>${n.sub ? `<small>${esc(n.sub)}</small>` : ''}</span>
      <span class="now">${h.now ? fmtMin(h.now) : '—'}</span><span class="plan">${fmtMin(h.train)}</span></button></li>`;
  }
  const board = (feats) => `<div class="board"><div class="board-head" aria-hidden="true"><span>${t('board.route')}</span><span class="now">${t('board.today')}</span><span class="plan">${t('board.plan')}</span></div>
    <ul>${feats.map(boardRow).join('')}</ul></div>`;
  // What the colours mean: said once, the same on Routes and in Map layers.
  const colourKey = () => `<ul class="colour-key">${Object.entries(GROUPS).map(([k, g]) => `<li><i class="${k}" style="--r:${g.map}"></i>${esc(t(`group.${k}`))}</li>`).join('')}</ul>`;
  function sorted(key) {
    const list = rail();
    const saved = (f) => { const h = times(f); return h.now ? h.now - h.train : -1; };
    if (key === 'saved') return list.sort((a, b) => saved(b) - saved(a));
    if (key === 'km') return list.sort((a, b) => b.properties.km - a.properties.km);
    return list;
  }

  // Today's time and the plan's, as bars on one scale.
  function bars(rows) {
    const max = Math.max(...rows.map((r) => r.h));
    return `<div class="bars">${rows.map((r) => `<div class="bar-row ${r.cls}"><span class="bar-label">${r.label}</span><span class="bar-line"><i style="width:${Math.max(3, (r.h / max) * 100).toFixed(1)}%"></i></span><b>${fmtMin(r.h)}</b></div>`).join('')}</div>`;
  }

  // ---------- Stop by stop ----------
  // From here on (km) a town is not "on the line": the card says how far away the line passes.
  const FAR = 0.9;
  function stopSub(s, i) {
    if (s.border) return t('stops.border');
    if (s.station) return t('stops.station');
    if (s.bare) return t(i ? 'stops.end' : 'stops.start');
    return s.off > FAR ? t('stops.townOff', { km: fmtKm(s.off) }) : t('stops.town');
  }
  function diagram(f) {
    const L = line(f), n = L.stops.length, per = f.properties.km / L.total / ENG.rail.train;
    const rows = L.stops.map((s, i) => {
      const next = L.stops[i + 1];
      const gap = next ? next.d - s.d : 0;
      const marks = L.marks.filter((m) => next && m.d >= s.d && m.d < next.d).sort((a, b) => a.d - b.d);
      const min = s.d * per;
      return `<li class="stop ${s.station ? 'station' : 'town'} ${i === 0 || i === n - 1 ? 'end' : ''}" data-i="${i}" ${next ? `style="--gap:${Math.round(Math.min(118, 58 + gap * 1.3))}px"` : ''}>
        <span class="s-min">${i ? fmtMin(min) : '0 min'}</span>
        <span class="s-rail"><i class="s-dot"></i></span>
        <div class="s-body"><button class="s-name" data-stop="${i}"><b>${esc(s.name)}</b><small>${esc(stopSub(s, i))}</small></button>
          ${linksAt(s.key, L.id).length ? `<span class="s-links">${linksAt(s.key, L.id).map((id) => `<button class="no" style="--r:${routeColor(id)}" data-line="${id}" aria-label="${esc(t('route.n', { n: id }))}">${id}</button>`).join('')}</span>` : ''}
          <span class="s-open" hidden></span>
          ${marks.map((m) => `<button class="s-mark" ${m.bridge3d ? 'data-bridge3d' : `data-river="${m.river}"`}>${esc(m.name)}${m.bridge3d ? ` · <u>${t('route.bridge3d')}</u>` : ''}</button>`).join('')}
          <span class="s-secs"></span></div></li>`;
    }).join('');
    return `<section class="block stops-block" style="--r:${routeColor(f.properties.id)}"><h3>${t('stops.title')}</h3>
      <div class="s-key"><span><i class="k-st"></i>${t('stops.keyStation')}</span><span><i class="k-tw"></i>${t('stops.keyTown')}</span><span><i class="k-tu"></i>${t('stops.keyTunnel')}</span><span><i class="k-vi"></i>${t('stops.keyViaduct')}</span></div>
      <ol class="stops" id="stops">${rows}<i class="s-train" hidden></i></ol>
      <p class="source">${t('stops.note', { name: esc(L.stops[0].name) })}</p></section>`;
  }
  // Tunnels and bridges, once the terrain has been read (f._secs). Their lengths per stretch add up to the same
  // totals as the construction card.
  function addStructures(f, root) {
    const ol = root.querySelector('#stops');
    if (!ol || !f._secs) return;
    const L = line(f), mix = ctx.numbers()?.routes[f.properties.id];
    const runs = [];
    for (const k of ['tunnel', 'viaduct']) {
      const own = (f._secs[k] ?? []).map((r) => [projectOn(f, r[0]).d, projectOn(f, r.at(-1)).d].map(L.flip).sort((a, b) => a - b));
      const sum = own.reduce((s, [a, b]) => s + b - a, 0) || 1;
      const scale = mix ? (mix[k] ?? 0) / sum : 1;
      for (const [a, b] of own) runs.push({ k, a, b, scale });
    }
    ol.querySelectorAll('.stop').forEach((li, i) => {
      const s = L.stops[i], next = L.stops[i + 1];
      li.querySelectorAll('.s-piece').forEach((x) => x.remove());
      if (!next) return;
      const len = next.d - s.d, tot = { tunnel: 0, viaduct: 0 };
      const rail = li.querySelector('.s-rail');
      for (const r of runs) {
        const a = Math.max(r.a, s.d), b = Math.min(r.b, next.d);
        if (b <= a) continue;
        tot[r.k] += (b - a) * r.scale;
        if (!r.scale || (b - a) / len < 0.015) continue;
        rail.insertAdjacentHTML('beforeend', `<i class="s-piece ${r.k}" style="top:calc(var(--dot) + 100% * ${((a - s.d) / len).toFixed(3)});height:${(((b - a) / len) * 100).toFixed(1)}%"></i>`);
      }
      li.querySelector('.s-secs').textContent = ['tunnel', 'viaduct'].filter((k) => tot[k] >= 0.3).map((k) => t(`stops.${k}`, { km: fmtKm(tot[k]) })).join(' · ');
    });
  }
  // Move the train on the diagram to a distance along the route (null hides it).
  function follow(f, d) {
    const ol = document.querySelector('#stops');
    const dot = ol?.querySelector('.s-train');
    if (!dot) return;
    dot.hidden = d == null;
    if (d == null) return ol.querySelectorAll('.passed').forEach((x) => x.classList.remove('passed'));
    const { stops } = line(f), li = ol.querySelectorAll('.stop');
    let i = 0;
    while (i < stops.length - 2 && stops[i + 1].d <= d) i++;
    const a = li[i], b = li[i + 1], u = Math.max(0, Math.min(1, (d - stops[i].d) / (stops[i + 1].d - stops[i].d || 1)));
    dot.style.transform = `translateY(${a.offsetTop + (b.offsetTop - a.offsetTop) * u}px)`;
    li.forEach((x, k) => x.classList.toggle('passed', stops[k].d <= d));
    return { i, y: a.offsetTop + (b.offsetTop - a.offsetTop) * u };
  }
  // The route as a line to travel along, in the direction it is named.
  function track(f) {
    if (!isRail(f)) return f;
    const L = line(f);
    if (!L.rev) return f;
    f._back ??= { ...f, geometry: { type: 'LineString', coordinates: [...f.geometry.coordinates].reverse() }, _cum: f._cum.map((_, i, a) => a.at(-1) - a[a.length - 1 - i]) };
    f._back._secs = f._secs;
    return f._back;
  }
  return { colourKey, isRail, rail, line, title, no, times, board, sorted, bars, diagram, addStructures, follow, track, linksAt, reset: () => (cache.clear(), (meet = null)) };
}
