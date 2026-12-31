/* Haiti Connected — interactive map
 * Plain ES module, no build step. MapLibre GL is loaded as a global from unpkg in index.html.
 */
import { t, placeName, bridgeOver, RIVERS, creoleWords, creolePairs, setLang, getLang, pickInitialLang, LANGS, locale } from './i18n.js?v=20261231a';
import { createLines, GROUPS as ROUTE_GROUPS, routeColor } from './lines.js?v=20261231a';
import { DEM_URL, demRequest, addDemRepair, repairPixels } from './heights.js?v=20261231a';
import { wayTrack } from './lineway.js?v=20261231a';
import { PLANNED, picOf, picOfKind, lookOnly, pic, picFile, cover, band, watchPics } from './pics.js?v=20261231a';

const maplibregl = window.maplibregl;
const CAP3D_ACTIVE = { viaduct: true, along: true, above: true };
setLang(pickInitialLang());

// ---------------------------------------------------------------------------
// Categories (order = drawing / list order)
// ---------------------------------------------------------------------------
// `color` is used on the light map and in the pages, `sat` on the satellite photo. The railway is the one red thing.
const RED = '#D6001C';
const CATS = {
  // The numbered routes are coloured one by one (GROUPS in lines.js); these two greys stand for them as a kind.
  corridor: { color: '#3C434D', sat: '#E5E9EE', swatch: 'rail', road: true },
  trunk: { color: '#6B7683', sat: '#E5E9EE', swatch: 'rail', road: true },
  bridge: { color: '#0B62A8', sat: '#7DD3FC', swatch: 'line', road: true },
  ferry: { color: '#0B62A8', sat: '#7DD3FC', swatch: 'dash', road: true },
  ring: { color: '#4B3F9E', sat: '#C4B5FD', swatch: 'ring', road: true },
  urban: { color: '#8B7BA8', sat: '#E6DDF0', swatch: 'thin', road: true },
  feeder: { color: '#938C7E', sat: '#FDE68A', swatch: 'thin', road: true },
  station: { color: '#14171C', sat: '#FFFFFF', swatch: 'square' },
  terminal: { color: '#0B62A8', sat: '#7DD3FC', swatch: 'square' },
  rivercross: { color: '#2A7793', sat: '#67E8F9', swatch: 'square' },
  toll: { color: '#8A6A00', sat: '#FDE047', swatch: 'square' },
  water: { color: '#3E8FB0', sat: '#22D3EE', swatch: 'line' },
  border: { color: '#77688A', sat: '#F0ABFC', swatch: 'dash' },
  city: { color: '#14171C', sat: '#FFFFFF', swatch: 'dot' },
  town: { color: '#5B636E', sat: '#CBD5E1', swatch: 'dot' },
  site: { color: '#B45309', sat: '#FB923C', swatch: 'dot' },
};
// Category names in the current language: [plural, singular, hint].
const catLabel = (k) => t(`cat.${k}`)[0];
const catOne = (k) => t(`cat.${k}`)[1];
const catHint = (k) => t(`cat.${k}`)[2];
// Modes are stored in English in the data; this maps them to translation keys.
const MODE_KEY = {
  'Rail + highway': 'mode.rail', 'Bridge + island road': 'mode.bridgeIsland', 'Fixed bridge': 'mode.bridge',
  'Express Ro-Ro ferry': 'mode.ferry', 'Ring highway + rail gates': 'mode.ringNat', 'Municipal bypass road': 'mode.ringLocal',
  'Urban arterial / BRT': 'mode.urban', 'Regional road': 'mode.feeder', 'Rail + bus transfer station': 'mode.station',
  'Ferry terminal': 'mode.terminal', 'River bridge': 'mode.river', 'Toll station': 'mode.toll',
};
// Routes with a ride by car, and the title of the ride.
const ROAD_RIDES = { 30: 'road.title', 31: 'road.title31' };
// Routes whose ride has more than one way to go, the first one first, with a switch inside, the trip bar, and one button on the page.
// On all others the map still flies along the line. 'above' (on the real map) joins later: add it to the list and to RIDE_WAYS.
const RIDE_BOTH = { 31: ['train', 'car'] };
const RIDE_WAYS = { train: { word: 'road.byTrain', seat: 'tun.cab', behind: 'tun.out', in: 'ride.in', speed: 'train' }, car: { word: 'road.byCar', seat: 'road.seat', behind: 'road.behind', in: 'ride.inCar', speed: 'car' } };
const tunnelName = (s) => s.replace(/\s*base tunnels?$/i, '');
const modeText = (p) => (p.mode ? t(MODE_KEY[p.mode] ?? p.mode) : null);
// Derived points get their names built in the current language.
function officialName(p) {
  if (p.category === 'terminal') return t('name.terminal') + p.place;
  if (p.category === 'rivercross') return bridgeOver(p.river);
  return p.name;
}
const displayName = (p) => placeName(officialName(p));
function officialSub(p) {
  if (p.category === 'station') return `${p.city} Périphérique · ${t('mode.station')}`;
  if (p.category === 'terminal') return `${placeName(p.serves)} · ${catHint('ferry')}`;
  if (p.subtitle === 'DR') return t('sub.dr');
  if (p.about) return t(`about.${p.about}.sub`);
  return p.subtitle;
}
const displaySub = (p) => placeName(officialSub(p));
const INFRA = ['station', 'toll', 'terminal', 'rivercross'];
const ESSENTIAL = ['city', 'border']; // these stay on with All off
const RAIL_MODE = 'Rail + highway';
// The colour of anything in the plan: its route's colour, or that of its kind.
const colorOf = (p) => (p.mode === RAIL_MODE ? routeColor(p.id) : CATS[p.category]?.color);
const CAT_KEYS = Object.keys(CATS);
const TOP_LAYERS = ['corridor', 'trunk', 'ring']; // shown before "See all"
const ROAD_CATS = CAT_KEYS.filter((k) => CATS[k].road);
const LOCAL_MINZOOM = 8.6;
const HAITI_BOUNDS = [[-74.55, 17.95], [-71.6, 20.12]];
const PHONE = window.matchMedia('(max-width: 760px)');
// A trial, only for comparing: with ?photo=free in the address the map uses EOX's free Sentinel-2 photo (2016, CC BY 4.0)
// in place of Esri's. Its sea has visible patches, so the sea is drawn over it in one colour.
const FREE_PHOTO = new URLSearchParams(location.search).get('photo') === 'free';
// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// A lake is as big as its water, not as long as its shore.
const sizeText = (p) => (p.category === 'water' && p.km2 ? `${p.km2.toLocaleString(locale())} km²` : p.km ? fmtKm(p.km) : '');
const fmtKm = (km) => (km == null ? '—' : km < 10 ? `${km.toLocaleString(locale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 })} km` : `${Math.round(km).toLocaleString(locale())} km`);
const fmtN = (n) => n.toLocaleString(locale());
const fmtM = (m) => `${Math.round(m).toLocaleString(locale())} m`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

function haversine([lon1, lat1], [lon2, lat2]) {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(a));
}
function cumulative(coords) {
  const out = [0];
  for (let i = 1; i < coords.length; i++) out.push(out[i - 1] + haversine(coords[i - 1], coords[i]));
  return out;
}
function along(coords, cum, d) {
  if (d <= 0) return coords[0];
  for (let i = 1; i < coords.length; i++) {
    if (cum[i] >= d) {
      const seg = cum[i] - cum[i - 1] || 1;
      const t = (d - cum[i - 1]) / seg;
      return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t];
    }
  }
  return coords.at(-1);
}
function bearing([lon1, lat1], [lon2, lat2]) {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}
// Planar point-to-segment distance in km (fine at this scale).
function distToLineKm(p, coords) {
  const kx = 111.32 * Math.cos(rad(p[1]));
  const ky = 110.57;
  let best = Infinity;
  for (let i = 1; i < coords.length; i++) {
    const ax = (coords[i - 1][0] - p[0]) * kx, ay = (coords[i - 1][1] - p[1]) * ky;
    const bx = (coords[i][0] - p[0]) * kx, by = (coords[i][1] - p[1]) * ky;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-12;
    const t = clamp(-(ax * dx + ay * dy) / len2, 0, 1);
    const cx = ax + t * dx, cy = ay + t * dy;
    best = Math.min(best, Math.hypot(cx, cy));
  }
  return best;
}
function bboxOf(coords) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of coords) {
    if (x < b[0]) b[0] = x;
    if (y < b[1]) b[1] = y;
    if (x > b[2]) b[2] = x;
    if (y > b[3]) b[3] = y;
  }
  return b;
}
const flatCoords = (g) => ({ Point: [g.coordinates], LineString: g.coordinates, Polygon: g.coordinates[0], MultiLineString: g.coordinates.flat(1), MultiPolygon: g.coordinates.flat(2) })[g.type] ?? [];

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const state = {
  hidden: new Set(),
  dept: null,
  selected: null,
  hover: null,
  localAlways: false,
  terrain: true,
  // 'satellite' is the photo, what everyone sees first; 'streets' the light map, kept for whoever chose it last time.
  base: (() => {
    try {
      return localStorage.getItem('base') === 'streets' ? 'streets' : 'satellite';
    } catch {
      return 'satellite';
    }
  })(),
  collapsed: false, // computer: the page is folded away
  mapOnly: false, // the opening text steps aside once the visitor moves the map
  dim: null, // ids that stay bright while the rest of the network steps back
  rail: true,
  layersOpen: (() => {
    try {
      return localStorage.getItem('layersOpen') === '1';
    } catch {
      return false;
    }
  })(),
  devThemes: new Set(['energy', 'water', 'agri', 'housing', 'air', 'mining']),
  devStatus: new Set(['proposed', 'potential']), // 'existing' (shown as "On the map today") starts off: open data can mislead (e.g. water kiosks)
  pop: false,
  devKeep: false, // development sites stay on the map outside their own section
  page: null, // open page: 'routes', 'places', 'trip', 'numbers', 'dev', 'dept:<name>' or 'coll:<key>'
  trip: { from: null, to: null },
  sort: 'id',
};
let plan, depts, byId;
let dev, popData, stats, devById = new Map();
let lines = null; // the numbered routes (lines.js)

// ---------------------------------------------------------------------------
// Map style
// ---------------------------------------------------------------------------
// Haitian place names stay in their local (French) form, or Kreyòl when that language is chosen.
const osmName = () => (getLang() === 'ht' ? ['match', ['coalesce', ['get', 'name:fr'], ['get', 'name'], ''], ...creolePairs(), ['to-string', ['coalesce', ['get', 'name:ht'], ['get', 'name:fr'], ['get', 'name']]]] : ['coalesce', ['get', 'name:fr'], ['get', 'name']]);
const osmCountryName = () => ['coalesce', ['get', `name:${getLang()}`], ['get', 'name:en'], ['get', 'name']];
const skyOf = (sat) => ({
  'sky-color': sat ? '#0b1a2e' : '#cfe3ec',
  'horizon-color': sat ? '#2b4a6b' : '#eef4f7',
  'fog-color': sat ? '#1d3349' : '#e3edf2',
  'sky-horizon-blend': 0.6,
  'horizon-fog-blend': 0.6,
  'fog-ground-blend': 0.85,
  'atmosphere-blend': sat ? ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] : 0,
});
// Where a town's name may stand around its dot, best first. On a phone Tiburon is so close to the left edge that a name
// on its left is cut off, and Ouanaminthe the same on the right, so those two never go there.
const NAME_ANCHORS = ['top', 'bottom', 'left', 'right', 'top-right', 'bottom-right', 'top-left', 'bottom-left'];
const [TIBURON, OUANAMINTHE] = [87, 79];
const anchorOffsets = (names) => ['literal', names.flatMap((a) => {
  const r = a.includes('-') ? 0.8 / Math.SQRT2 : 0.8; // the same distances as text-radial-offset 0.8
  return [a, [a.includes('left') ? r : a.includes('right') ? -r : 0, a.includes('top') ? r : a.includes('bottom') ? -r : 0]];
})];
const EDGE_ANCHORS = ['match', ['get', 'id'],
  TIBURON, anchorOffsets(NAME_ANCHORS.filter((a) => !a.includes('right'))),
  OUANAMINTHE, anchorOffsets(['left', 'top', 'bottom']),
  anchorOffsets(NAME_ANCHORS)];

const style = {
  version: 8,
  // A round Earth when zoomed out (it flattens to a normal map as you zoom in), with sky and haze at the horizon.
  projection: { type: 'globe' },
  sky: skyOf(state.base === 'satellite'),
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    satellite: FREE_PHOTO ? {
      type: 'raster',
      tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],
      tileSize: 256,
      maxzoom: 14, // one dot of this photo is 10 m wide, so closer tiles show nothing more
      attribution: '<a href="https://s2maps.eu">Sentinel-2 cloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017), CC BY 4.0',
    } : {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      // Zoom 19 photos are missing outside the big cities (Esri sends a "Map data not yet available" tile);
      // stretching zoom 18 looks almost the same and never shows that grey tile.
      maxzoom: 18,
      // Esri asks for these names (its service lists them under copyrightText; look again now and then) and for the words "Powered by Esri".
      attribution: 'Powered by <a href="https://www.esri.com">Esri</a> | Imagery © Esri, Vantor, Earthstar Geographics, and the GIS User Community',
    },
    osm: {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet',
      attribution: 'Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://openfreemap.org">OpenFreeMap</a>',
    },
    dem: {
      type: 'raster-dem',
      tiles: [`${DEM_URL}{z}/{x}/{y}.png`],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 14,
      attribution: 'Terrain: Mapzen, AWS Open Data',
    },
    demShade: {
      type: 'raster-dem',
      tiles: [`${DEM_URL}{z}/{x}/{y}.png`],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 14,
    },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': state.base === 'satellite' ? '#0d2436' : '#c6dde7' } },
    { id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: state.base === 'satellite' ? 'visible' : 'none' }, paint: { 'raster-saturation': -0.15, 'raster-brightness-max': 0.88, 'raster-contrast': 0.08 } },
    ...(FREE_PHOTO ? [{ id: 'free-sea', type: 'fill', source: 'osm', 'source-layer': 'water', filter: ['==', ['get', 'class'], 'ocean'], paint: { 'fill-color': '#0c2538' } }] : []),
    ...streetLayers(),
    ...osmLabelLayers(),
  ],
};

// Read before the map is created: MapLibre writes its own `v=` into the hash on start-up.
// A saved whole-globe view counts as no view, so the opening frames Haiti again.
const hadView = Number(location.hash.match(/(?:^#|&)v=([\d.]+)/)?.[1] ?? 0) >= 3;
// The street "How it reaches and leaves your home" (street-page.js): fetched when opened, or right away for a link to it.
const streetFile = () => import('./street-page.js?v=20261231a');
if (/(?:^#|&)street=/.test(location.hash)) streetFile().catch(() => {});
// The street map: drawn here from the same OpenStreetMap vector tiles the labels come from (OpenFreeMap, no key),
// so it stays sharp at every zoom. Every layer id starts with "st-" and all are hidden while the photo is shown
// (see setBase). The relief shading sits between the land and the roads.
function streetLayers() {
  const cls = (...c) => ['in', ['get', 'class'], ['literal', c]];
  const w = (...stops) => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops];
  const hidden = { visibility: state.base === 'satellite' ? 'none' : 'visible' };
  const fill = (id, layer, filter, paint, minzoom = 0) => ({ id, type: 'fill', source: 'osm', 'source-layer': layer, minzoom, ...(filter ? { filter } : {}), layout: hidden, paint });
  const line = (id, layer, filter, paint, minzoom = 0, layout = {}) => ({ id, type: 'line', source: 'osm', 'source-layer': layer, minzoom, filter, layout: { ...hidden, 'line-cap': 'round', 'line-join': 'round', ...layout }, paint });
  const isLine = ['==', ['geometry-type'], 'LineString'];
  // Roads in three groups, each as a darker edge with a lighter road on top; wider with zoom.
  const roads = [
    ['minor', cls('minor', 'service'), 12.5, '#ffffff', '#d5d6d3', ['match', ['get', 'class'], 'service', 0.6, 1], [12.5, 0.6, 15, 3, 18, 14, 20, 44]],
    ['mid', cls('secondary', 'tertiary'), 9, '#ffffff', '#cbcdca', ['match', ['get', 'class'], 'tertiary', 0.8, 1], [9, 0.7, 13, 2.6, 15, 6, 18, 20, 20, 60]],
    ['major', cls('motorway', 'trunk', 'primary'), 5, '#ffffff', '#b4b8b8', 1, [5, 0.6, 9, 1.6, 13, 4, 15, 8, 18, 26, 20, 76]],
  ];
  const widths = (stops, scale, add) => w(...stops.flatMap((v, i) => (i % 2 ? [['+', ['*', v, scale], add]] : [v])));
  return [
    { id: 'st-land', type: 'background', layout: hidden, paint: { 'background-color': '#f4f4ef' } },
    fill('st-residential', 'landuse', cls('residential', 'suburb', 'neighbourhood'), { 'fill-color': '#e9e8e3' }),
    fill('st-farm', 'landcover', cls('farmland'), { 'fill-color': '#eff1e6' }),
    fill('st-grass', 'landcover', cls('grass'), { 'fill-color': '#e6eedb' }),
    fill('st-wood', 'landcover', cls('wood'), { 'fill-color': '#dbe8d0' }),
    fill('st-sand', 'landcover', cls('sand'), { 'fill-color': '#f3eedb' }),
    fill('st-wetland', 'landcover', cls('wetland'), { 'fill-color': '#d9e8e0' }),
    fill('st-park', 'park', null, { 'fill-color': '#d6e6cb', 'fill-opacity': 0.4 }),
    fill('st-work', 'landuse', cls('industrial', 'commercial', 'retail', 'railway'), { 'fill-color': '#e7e1e6' }),
    fill('st-civic', 'landuse', cls('school', 'university', 'college', 'hospital', 'kindergarten'), { 'fill-color': '#f1e6d2' }),
    fill('st-sport', 'landuse', cls('pitch', 'stadium', 'playground', 'track'), { 'fill-color': '#d3e8c6' }),
    fill('st-cemetery', 'landuse', cls('cemetery'), { 'fill-color': '#d6e2cf' }),
    fill('st-water', 'water', ['!=', ['get', 'brunnel'], 'tunnel'], { 'fill-color': '#c6dde7' }),
    line('st-waterway', 'waterway', ['!=', ['get', 'brunnel'], 'tunnel'], { 'line-color': '#c6dde7', 'line-width': w(8, 0.5, 13, 1.6, 18, 9) }, 8),
    { id: 'hillshade', type: 'hillshade', source: 'demShade', layout: hidden, paint: { 'hillshade-exaggeration': 0.42, 'hillshade-shadow-color': '#56635f', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#8a9a90' } },
    fill('st-airfield', 'aeroway', ['==', ['geometry-type'], 'Polygon'], { 'fill-color': '#dedad0' }, 11),
    line('st-taxiway', 'aeroway', ['all', isLine, cls('taxiway')], { 'line-color': '#d2cdc2', 'line-width': w(12, 1, 17, 16) }, 12, { 'line-cap': 'butt' }),
    line('st-runway', 'aeroway', ['all', isLine, cls('runway')], { 'line-color': '#c9c4b8', 'line-width': w(10, 1.5, 14, 14, 17, 60) }, 10, { 'line-cap': 'butt' }),
    line('st-path', 'transportation', cls('path', 'track'), { 'line-color': '#b9a88a', 'line-width': w(13.5, 0.6, 18, 3), 'line-dasharray': [2, 1.5] }, 13.5, { 'line-cap': 'butt' }),
    ...roads.map(([id, filter, minzoom, , edge, scale, stops]) => line(`st-road-${id}-edge`, 'transportation', filter, { 'line-color': edge, 'line-width': widths(stops, scale, 1.6) }, minzoom)),
    ...roads.map(([id, filter, minzoom, colour, , scale, stops]) => line(`st-road-${id}`, 'transportation', filter, { 'line-color': colour, 'line-width': widths(stops, scale, 0) }, minzoom)),
    line('st-ferry', 'transportation', cls('ferry'), { 'line-color': '#8db9cc', 'line-width': 1.2, 'line-dasharray': [3, 3] }, 8, { 'line-cap': 'butt' }),
    line('st-border', 'boundary', ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], { 'line-color': '#9a86a8', 'line-width': w(4, 0.8, 12, 2.2), 'line-dasharray': [4, 2] }, 3, { 'line-cap': 'butt' }),
    {
      id: 'st-road-names', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 13.5, filter: ['has', 'name'],
      layout: { ...hidden, 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 13.5, 10, 18, 13], 'symbol-spacing': 320, 'text-max-angle': 35 },
      paint: { 'text-color': '#4b4f57', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
    },
  ];
}
// Place, water, peak and airport names from OpenStreetMap vector tiles.
// The island-wide "Hispaniola" / "Española" label is filtered out on purpose.
function osmLabelLayers() {
  const halo = { 'text-halo-color': '#05070a', 'text-halo-width': 1.4 };
  const name = osmName();
  const notIsland = ['!', ['in', ['get', 'name'], ['literal', ['Hispaniola', 'La Española', 'Española', 'Hispaniola Island', 'Isla La Española', 'Haïti / Hispaniola']]]];
  return [
    { id: 'osm-water', type: 'symbol', source: 'osm', 'source-layer': 'water_name', minzoom: 7, filter: ['in', ['get', 'class'], ['literal', ['bay', 'lake', 'strait', 'lagoon']]], layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 11, 'text-max-width': 8 }, paint: { 'text-color': '#9EDCF0', ...halo } },
    { id: 'osm-peak-dot', type: 'circle', source: 'osm', 'source-layer': 'mountain_peak', minzoom: 8.5, filter: ['all', ['has', 'name'], ['>', ['coalesce', ['get', 'ele'], 0], 900]], paint: { 'circle-radius': 2.5, 'circle-color': '#F5F5F4', 'circle-stroke-color': '#05070a', 'circle-stroke-width': 1 } },
    { id: 'osm-peaks', type: 'symbol', source: 'osm', 'source-layer': 'mountain_peak', minzoom: 8.5, filter: ['all', ['has', 'name'], ['>', ['coalesce', ['get', 'ele'], 0], 900]], layout: { 'text-field': ['format', ['get', 'name'], {}, '\n', {}, ['concat', ['to-string', ['get', 'ele']], ' m'], { 'font-scale': 0.85 }], 'text-font': ['Noto Sans Italic'], 'text-size': 10.5, 'text-anchor': 'top', 'text-offset': [0, 0.5], 'text-optional': true }, paint: { 'text-color': '#E7E5E4', ...halo } },
    { id: 'osm-airports', type: 'symbol', source: 'osm', 'source-layer': 'aerodrome_label', minzoom: 8.5, filter: ['has', 'name'], layout: { 'text-field': ['concat', '✈ ', name], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true }, paint: { 'text-color': '#BAE6FD', ...halo } },
    ...[
      ['osm-country', ['country'], 0, 8, 12],
      ['osm-towns', ['city', 'town'], 8.5, 24, 11.5],
      ['osm-islands', ['island'], 9, 24, 11],
      ['osm-villages', ['village'], 10.5, 24, 10.5],
      ['osm-suburbs', ['suburb', 'neighbourhood', 'quarter'], 12.5, 24, 10.5],
    ].map(([id, classes, minzoom, maxzoom, size]) => ({
      id, type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom, maxzoom,
      filter: ['all', notIsland, ['in', ['get', 'class'], ['literal', classes]]],
      layout: { 'text-field': id === 'osm-country' ? osmCountryName() : name, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, ...(id === 'osm-country' ? { 'text-transform': 'uppercase', 'text-letter-spacing': 0.15 } : {}) },
      paint: { 'text-color': id === 'osm-country' ? '#CBD5E1' : '#E2E8F0', 'text-opacity': 0.9, ...halo },
    })),
  ];
}

addDemRepair(maplibregl); // false heights along the shore (heights.js)
const map = new maplibregl.Map({
  container: 'map',
  style,
  transformRequest: demRequest,
  center: [-72.9, 19],
  zoom: PHONE.matches ? 6.2 : 7,
  pitch: 0,
  minZoom: 0.5,
  maxPitch: 75,
  hash: 'v',
  attributionControl: { compact: true },
  dragRotate: true,
});
window.__map = map; // handy for debugging in the console
// On a phone the full credits start folded in their round button, so they do not cover the south of Haiti. MapLibre only
// opens them by itself while this class is missing. OpenStreetMap and Esri want a credit in sight, so one thin line stays.
if (PHONE.matches) {
  map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.add('maplibregl-compact');
  map.addControl({
    onAdd() {
      const el = document.createElement('div');
      el.className = 'maplibregl-ctrl credit-line';
      el.innerHTML = `© OpenStreetMap<span> · ${FREE_PHOTO ? 'Sentinel-2 cloudless by EOX' : 'Powered by Esri'}</span>`;
      this.el = el;
      return el;
    },
    onRemove() {
      this.el.remove();
    },
  }, 'bottom-left');
}

// ---------------------------------------------------------------------------
// Expressions
// ---------------------------------------------------------------------------
const catColorFor = (sat) => ['case', ['==', ['get', 'mode'], RAIL_MODE], ['match', ['get', 'id'], ...Object.values(ROUTE_GROUPS).flatMap((g) => [g.ids, sat ? g.sat : g.map]), routeColor(0, sat)], ['match', ['get', 'category'], ...CAT_KEYS.flatMap((k) => [k, sat ? CATS[k].sat : CATS[k].color]), '#ffffff']];
const catColor = catColorFor(false);
const widthAt = (z) => {
  const w = { 6: [2.5, 2.5, 2.2, 1.6, 1.5, 1, 1, 1.3, 1.2], 12: [6, 6, 5, 3.2, 4, 2.8, 2.8, 3, 2.6] }[z];
  const rail = ['case', ['in', ['get', 'id'], ['literal', ROUTE_GROUPS.core.ids]], z === 6 ? 3.6 : 8, w[0]]; // the main line is a little thicker
  return ['match', ['get', 'category'], 'corridor', rail, 'trunk', rail, 'bridge', w[2], 'ferry', w[3], 'ring', w[4], 'feeder', w[5], 'urban', w[6], 'water', w[7], 'border', w[8], 1.5];
};
const lineWidth = ['interpolate', ['linear'], ['zoom'], 6, widthAt(6), 12, widthAt(12), 16, ['*', 1.6, widthAt(12)]];
const widthPlus = (n6, n12 = n6) => ['interpolate', ['linear'], ['zoom'], 6, ['+', n6, widthAt(6)], 12, ['+', n12, widthAt(12)], 16, ['+', n12, ['*', 1.6, widthAt(12)]]];
const casingWidth = widthPlus(2, 3);
const infraLabel = () => ['match', ['get', 'category'], 'terminal', ['concat', t('name.terminal'), ['get', 'place']], 'rivercross', ['match', ['get', 'river'], ...RIVERS.flatMap((r) => [r, bridgeOver(r)]), ['get', 'name']], ['get', 'name']];
// The names of the plan's labels in the current language: a list of the ones that change, since the data keeps the official names.
const nameExpr = (prop, feats, more = []) => {
  const list = new Map(more), raw = ['coalesce', ['get', prop], ''];
  for (const f of feats) { const v = f.properties[prop], n = placeName(v); if (v && n !== v) list.set(v, n); }
  return list.size ? ['match', raw, ...[...list].flat(), raw] : ['get', prop];
};
const planLabel = (L) => {
  const put = (e) => (!Array.isArray(e) ? e : e[0] === 'get' && (e[1] === 'name' || e[1] === 'place') ? nameExpr(e[1], plan.features) : e.map(put));
  return put(L.id === 'labels-infra' ? infraLabel() : L.layout['text-field']);
};
// MapLibre 5 reports "Multi…" geometries by their own type, so each test accepts both forms.
const geomIs = (t) => ['in', ['geometry-type'], ['literal', [t, `Multi${t}`]]];
const isLine = geomIs('LineString');
const isPoly = geomIs('Polygon');
const isPoint = geomIs('Point');
const inCats = (list) => ['in', ['get', 'category'], ['literal', list]];
const tierIs = (t) => ['==', ['get', 'tier'], t];

// Each data layer: id → base filter. Visibility/department filters are added on top.
const CAPITAL = 71; // Port-au-Prince
const DATA_LAYERS = [
  { id: 'water-fill', filter: ['all', isPoly, inCats(['water'])], type: 'fill', paint: { 'fill-color': '#22D3EE', 'fill-opacity': 0.32 } },
  { id: 'site-fill', filter: ['all', isPoly, inCats(['site'])], type: 'fill', paint: { 'fill-color': '#FB923C', 'fill-opacity': 0.3 } },
  { id: 'site-outline', filter: ['all', isPoly, inCats(['site'])], type: 'line', paint: { 'line-color': '#FB923C', 'line-width': 1.5 } },
  { id: 'casing-local', filter: ['all', isLine, tierIs('local'), ['!', inCats(['ferry', 'border'])]], type: 'line', minzoom: LOCAL_MINZOOM, local: true, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-opacity': 1, 'line-width': casingWidth } },
  { id: 'lines-local', filter: ['all', isLine, tierIs('local'), ['!', inCats(['ferry', 'border'])]], type: 'line', minzoom: LOCAL_MINZOOM, local: true, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': catColor, 'line-width': lineWidth } },
  { id: 'casing-national', filter: ['all', isLine, tierIs('national'), ['!', inCats(['ferry', 'border'])]], type: 'line', layout: { 'line-sort-key': ['case', ['in', ['get', 'id'], ['literal', ROUTE_GROUPS.core.ids]], 1, 0], 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-opacity': 1, 'line-width': casingWidth } },
  { id: 'lines-national', filter: ['all', isLine, tierIs('national'), ['!', inCats(['ferry', 'border'])]], type: 'line', layout: { 'line-sort-key': ['case', ['in', ['get', 'id'], ['literal', ROUTE_GROUPS.core.ids]], 1, 0], 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': catColor, 'line-width': lineWidth } },
  { id: 'casing-dashed', filter: ['all', isLine, inCats(['ferry', 'border'])], type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-opacity': 1, 'line-width': casingWidth } },
  { id: 'lines-dashed', filter: ['all', isLine, inCats(['ferry', 'border'])], type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': catColor, 'line-width': lineWidth, 'line-dasharray': [2, 1.2] } },
  { id: 'rail-marks', filter: ['all', isLine, ['==', ['get', 'mode'], RAIL_MODE]], type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-opacity': 0.9, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 12, 1.6], 'line-dasharray': [2, 3] } },
  { id: 'points-infra', filter: ['all', isPoint, inCats(INFRA)], type: 'circle', minzoom: 8.6, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8.5, 3.5, 13, 6], 'circle-color': ['match', ['get', 'category'], 'station', '#1e1533', 'terminal', '#0c2a3a', '#082f35'], 'circle-stroke-color': catColor, 'circle-stroke-width': 2.5 } },
  { id: 'points-local', filter: ['all', isPoint, tierIs('local')], type: 'circle', minzoom: 9.4, local: true, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3, 14, 5], 'circle-color': catColor, 'circle-stroke-color': '#0d1117', 'circle-stroke-width': 1.5 } },
  { id: 'points-national', filter: ['all', isPoint, tierIs('national'), ['!', inCats(INFRA)]], type: 'circle', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, ['match', ['get', 'id'], CAPITAL, 6, ['match', ['get', 'category'], 'water', 2.5, 4.4]], 12, ['match', ['get', 'id'], CAPITAL, 10, ['match', ['get', 'category'], 'water', 4, 8]]], 'circle-color': catColor, 'circle-stroke-color': '#0d1117', 'circle-stroke-width': 2 } },
  // Local road and micro-ring names, close up only. Labels are listed lowest priority first: where two would
  // overlap, the one higher in this list wins (national towns → national routes → local towns → local roads).
  { id: 'labels-lines-local', filter: ['all', isLine, tierIs('local'), inCats(['feeder', 'urban', 'ring'])], type: 'symbol', minzoom: 11, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 10.5, 'text-max-angle': 30, 'symbol-spacing': 380, 'text-padding': 6 }, paint: { 'text-color': catColor, 'text-halo-color': '#05070a', 'text-halo-width': 1.5 } },
  { id: 'labels-local', filter: ['all', isPoint, tierIs('local')], type: 'symbol', minzoom: 10.2, local: true, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true }, paint: { 'text-color': '#E2E8F0', 'text-halo-color': '#05070a', 'text-halo-width': 1.5 } },
  { id: 'labels-infra', filter: ['all', isPoint, inCats(INFRA)], type: 'symbol', minzoom: 10.6, layout: { 'text-field': infraLabel(), 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true }, paint: { 'text-color': catColor, 'text-halo-color': '#05070a', 'text-halo-width': 1.5 } },
  { id: 'labels-lines', filter: ['all', isLine, tierIs('national'), ['!=', ['get', 'mode'], RAIL_MODE], inCats(['corridor', 'trunk', 'bridge', 'ferry', 'ring', 'water'])], type: 'symbol', minzoom: 8.4, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-max-angle': 30, 'symbol-spacing': 420, 'text-padding': 4 }, paint: { 'text-color': catColor, 'text-halo-color': '#05070a', 'text-halo-width': 1.6 } },
  { id: 'labels-national', filter: ['all', isPoint, tierIs('national'), ['!', inCats(INFRA)]], type: 'symbol', minzoom: 4.8, layout: { 'text-field': ['step', ['zoom'], ['case', ['==', ['get', 'id'], CAPITAL], '', ['==', ['get', 'category'], 'city'], ['get', 'name'], ''], 8.2, ['case', ['==', ['get', 'id'], CAPITAL], '', ['get', 'name']], 9, ['get', 'name']], 'symbol-sort-key': ['match', ['get', 'category'], 'city', 1, 2], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 6, PHONE.matches ? 10 : 11, 10, 14.5], ...(PHONE.matches ? { 'text-variable-anchor-offset': EDGE_ANCHORS } : { 'text-variable-anchor': NAME_ANCHORS, 'text-radial-offset': 0.8 }), 'text-max-width': ['step', ['zoom'], PHONE.matches ? 6 : 10, 7.5, 10], 'text-optional': true }, paint: { 'text-color': ['match', ['get', 'category'], 'water', '#A5F3FC', 'site', '#FED7AA', '#FFFFFF'], 'text-halo-color': '#05070a', 'text-halo-width': 1.6 } },
  // On the whole-country view five routes meet at the capital and would crowd its name out, so it always shows, over the bay.
  { id: 'labels-capital', filter: ['==', ['get', 'id'], CAPITAL], type: 'symbol', maxzoom: 9, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 11.5, 9, 14], 'text-anchor': 'bottom-right', 'text-offset': [-0.35, -0.3], 'text-max-width': 20, 'text-allow-overlap': true }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#05070a', 'text-halo-width': 1.6 } },
];
const INTERACTIVE = ['route-badges', 'route-badges-near', 'icons-plan-major', 'icons-plan-minor', 'icons-dev-main', 'icons-dev-minor', 'haz-quakes', 'dev-points-main', 'dev-points-minor', 'points-infra', 'points-national', 'points-local', 'dev-lines-solid', 'dev-lines-dashed', 'lines-dashed', 'lines-national', 'lines-local', 'rivers-osm', 'water-fill', 'site-fill', 'dev-fill', 'haz-storms'];

function catFilter() {
  const hidden = [...state.hidden];
  return hidden.length ? ['!', inCats(hidden)] : true;
}
function deptOpacity(on = 1, off = 0.16) {
  return state.dept ? ['case', ['==', ['get', 'dept'], state.dept], on, off] : on;
}
// While one route, list or trip is open, the rest of the national network steps back.
const DIMMED = new Set(['casing-national', 'lines-national', 'casing-dashed', 'lines-dashed', 'rail-marks']);
function setDim(ids) {
  state.dim = ids;
  applyFilters();
}
function applyFilters() {
  if (!map.getSource('plan')) return;
  for (const L of DATA_LAYERS) {
    map.setFilter(L.id, ['all', L.filter, catFilter()]);
    const prop = { fill: 'fill-opacity', line: 'line-opacity', circle: 'circle-opacity', symbol: 'text-opacity' }[L.type];
    const base = (L.paint[prop] ?? 1) * (state.dim && DIMMED.has(L.id) ? 0.2 : 1);
    map.setPaintProperty(L.id, prop, Number.isFinite(base) ? deptOpacity(base, base * 0.16) : L.paint[prop]);
    if (L.type === 'circle') map.setPaintProperty(L.id, 'circle-stroke-opacity', deptOpacity(1, 0.16));
    if (L.local) map.setLayerZoomRange(L.id, state.localAlways ? 0 : L.minzoom, 24);
  }
  for (const [id, base] of Object.entries(PLAN_ICON_FILTERS)) {
    if (!map.getLayer(id)) continue;
    map.setFilter(id, ['all', base, catFilter()]);
    map.setPaintProperty(id, 'icon-opacity', deptOpacity(1, 0.2));
  }
  map.setFilter('dept-focus', ['==', ['get', 'name'], state.dept ?? '']);
  map.setFilter('dept-tint', ['==', ['get', 'name'], state.dept ?? '']);
  map.setLayoutProperty('rivers-osm', 'visibility', state.hidden.has('water') ? 'none' : 'visible');
  if (map.getLayer('rivers-labels')) map.setLayoutProperty('rivers-labels', 'visibility', state.hidden.has('water') ? 'none' : 'visible');
  const sel = state.dept && depts.features.find((f) => f.properties.name === state.dept);
  map.getSource('dept-mask').setData({ type: 'FeatureCollection', features: sel ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], ...sel.geometry.coordinates.map((poly) => poly[0])] } }] : [] });
  map.setLayoutProperty('rail-marks', 'visibility', state.rail ? 'visible' : 'none');
  if (map.getLayer('flow-national')) map.setLayoutProperty('flow-national', 'visibility', state.dim ? 'none' : 'visible');
  for (const id of ['route-badges', 'route-badges-near']) {
    if (!map.getLayer(id)) continue;
    map.setFilter(id, id === 'route-badges' ? catFilter() : ['all', isLine, ['==', ['get', 'mode'], RAIL_MODE], catFilter()]);
    map.setPaintProperty(id, 'icon-opacity', state.dim ? ['case', ['in', ['get', 'id'], ['literal', state.dim]], 1, 0.28] : deptOpacity(1, 0.25));
  }
}

// The light map and the satellite photo need different inks. Everything that changes between them is listed here.
function themeMap() {
  const sat = state.base === 'satellite';
  const c = (light, dark) => (sat ? dark : light);
  const cat = catColorFor(sat);
  const halo = c('#ffffff', '#05070a'), ink = c('#14171C', '#ffffff');
  document.body.dataset.base = state.base;
  const set = (ids, prop, v) => [ids].flat().forEach((id) => map.getLayer(id) && map.setPaintProperty(id, prop, v));
  set('bg', 'background-color', c('#c6dde7', '#0d2436'));
  set(['casing-local', 'casing-national', 'casing-dashed'], 'line-color', c('#ffffff', 'rgba(5,7,10,0.6)'));
  set(['lines-local', 'lines-national', 'lines-dashed', 'sel-glow', 'sel-line'], 'line-color', cat);
  set(['labels-lines-local', 'labels-infra', 'labels-lines'], 'text-color', cat);
  set('points-infra', 'circle-color', c('#ffffff', '#14171C'));
  set('points-infra', 'circle-stroke-color', cat);
  set('points-local', 'circle-color', c('#ffffff', '#CBD5E1'));
  set('points-local', 'circle-stroke-color', c('#6B7683', '#0d1117'));
  set('points-national', 'circle-color', ['match', ['get', 'category'], 'city', c('#14171C', '#ffffff'), cat]);
  set('points-national', 'circle-stroke-color', c('#ffffff', '#0d1117'));
  set('points-national', 'circle-stroke-width', ['match', ['get', 'category'], 'city', 2.2, 1.8]);
  set('labels-capital', 'text-color', ink);
  set('labels-national', 'text-color', ['match', ['get', 'category'], 'water', c('#2B6F8E', '#A5F3FC'), 'site', c('#8A3F05', '#FED7AA'), ink]);
  set('labels-local', 'text-color', c('#5B636E', '#D5DCE4'));
  set('dev-labels', 'text-color', c('#3C434D', devColor));
  set('haz-quake-labels', 'text-color', c('#8F1D1D', '#FECACA'));
  set('rivers-labels', 'text-color', c('#2B6F8E', '#A5F3FC'));
  set('rivers-osm', 'line-color', c('#8DBCCF', '#22D3EE'));
  set('water-fill', 'fill-color', c('#8FC3D8', '#22D3EE'));
  set('dept-labels', 'text-color', c('#5A6470', '#FCD34D'));
  set('dept-soft', 'fill-opacity', c(['interpolate', ['linear'], ['zoom'], 7, 0.5, 8.5, 0.3, 10.2, 0], 0));
  set('dept-line', 'line-color', c('#66717D', '#ffffff'));
  set('dept-line', 'line-opacity', c(0.6, 0.5));
  set('dept-focus', 'line-color', ink);
  set('dept-mask', 'fill-color', c('#EDF2F4', '#000000'));
  set('dept-mask', 'fill-opacity', c(0.72, 0.5));
  set('dept-tint', 'fill-opacity', c(0, 0.06));
  set('hover-line', 'line-color', ink);
  set('hover-line', 'line-opacity', c(0.28, 0.55));
  set(['sel-point', 'dev-sel', 'haz-sel-pt'], 'circle-stroke-color', c(RED, '#ffffff'));
  set(['dev-sel-line', 'haz-sel-line', 'haz-live-track'], 'line-color', ink);
  set('haz-live-cone', 'fill-color', ink);
  set('today-line', 'line-color', c('#4A525D', '#FCA5A5'));
  set('osm-country', 'text-color', c('#8A93A0', '#CBD5E1'));
  set(['osm-towns', 'osm-islands', 'osm-villages', 'osm-suburbs', 'osm-peaks', 'osm-airports'], 'text-color', c('#5B636E', '#E2E8F0'));
  set('osm-water', 'text-color', c('#4F8AA6', '#A5D8EC'));
  set('osm-peak-dot', 'circle-color', c('#7C8792', '#F5F5F4'));
  for (const l of map.getStyle().layers) if (l.type === 'symbol' && !/^st-/.test(l.id) && l.layout?.['text-field']) set(l.id, 'text-halo-color', halo);
  map.setSky(skyOf(sat));
  setHL(...(setHL.last ?? []));
}

// ---------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------
// Our own data files carry the release version too, so a phone never mixes new code with old data. Outside addresses
// (the earthquake list) must go out exactly as written: an extra ?v= there is refused.
const getJSON = (u) => fetch(/^https?:/.test(u) ? u : `${u}?v=20261231a`).then((r) => r.json());
const dataReady = Promise.all([getJSON('data/plan.geojson'), getJSON('data/departments.geojson'), getJSON('data/dev.geojson'), getJSON('data/pop.json'), getJSON('data/stats.json'), getJSON('data/rivers.geojson'), getJSON('data/airports.geojson').catch(() => ({ features: [] }))]);
let rivers;

map.on('load', async () => {
  let airports;
  [plan, depts, dev, popData, stats, rivers, airports] = await dataReady;
  // Airports (tools/build-airports.mjs) join the Development features as their own theme.
  dev.features.push(...airports.features);
  for (const f of dev.features) {
    f._bbox = bboxOf(flatCoords(f.geometry));
    devById.set(f.properties.id, f);
  }
  // The rivers beside the numbered ones (tools/build-rivers.mjs) join the plan's water: same cards, search and layer switch. Their own
  // tier keeps them out of the plan's line layers; they are drawn thinner (rivers-osm).
  plan.features.push(...rivers.features.map((f) => ({ ...f, properties: { ...f.properties, subtitle: f.properties.place, original: '', category: 'water', tier: 'river', kind: 'route', sort: 11, mode: null }, geometry: f.geometry.coordinates.length > 1 ? f.geometry : { type: 'LineString', coordinates: f.geometry.coordinates[0] } })));
  byId = new Map();
  for (const f of plan.features) {
    const coords = flatCoords(f.geometry);
    f._bbox = bboxOf(coords);
    if (f.geometry.type === 'LineString') f._cum = cumulative(f.geometry.coordinates);
    byId.set(f.properties.id, f);
  }

  map.addSource('plan', { type: 'geojson', data: plan });
  map.addSource('depts', { type: 'geojson', data: depts });
  map.addSource('dept-labels', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: depts.features.filter((f) => f.properties.label).map((f) => ({ type: 'Feature', properties: { name: f.properties.name }, geometry: { type: 'Point', coordinates: f.properties.label } })) },
  });

  // Selected-department spotlight: everything outside is darkened, the department gets a light tint.
  map.addSource('dept-mask', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  // Each department has a soft tint of its own, under every name and line. It fades out as you come close.
  const under = map.getStyle().layers.find((l) => l.id.startsWith('osm-'))?.id;
  map.addLayer({ id: 'dept-soft', type: 'fill', source: 'depts', maxzoom: 10.5, paint: { 'fill-color': ['match', ['get', 'name'], ...Object.entries(DEPT_TINT).flat(), '#ffffff'], 'fill-antialias': false, 'fill-opacity': 0 } }, under);
  map.addLayer({ id: 'dept-mask', type: 'fill', source: 'dept-mask', paint: { 'fill-color': '#000000', 'fill-opacity': 0.5 } });
  map.addLayer({ id: 'dept-tint', type: 'fill', source: 'depts', filter: ['==', ['get', 'name'], ''], paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.06 } });
  map.addLayer({ id: 'rivers-osm', type: 'line', source: 'plan', filter: tierIs('river'), minzoom: 6.5, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#22D3EE', 'line-opacity': 0.55, 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.6, 12, 2] } });
  map.addLayer({ id: 'dept-line', type: 'line', source: 'depts', paint: { 'line-color': '#ffffff', 'line-opacity': 0.32, 'line-width': 1, 'line-dasharray': [3, 2] } });
  map.addLayer({ id: 'dept-focus', type: 'line', source: 'depts', filter: ['==', ['get', 'name'], ''], paint: { 'line-color': '#ffffff', 'line-width': 2.5, 'line-opacity': 0.9 } });

  for (const L of DATA_LAYERS) {
    if (L.type === 'symbol') continue;
    map.addLayer({ id: L.id, type: L.type, source: 'plan', filter: L.filter, ...(L.minzoom ? { minzoom: L.minzoom } : {}), ...(L.maxzoom ? { maxzoom: L.maxzoom } : {}), ...(L.layout ? { layout: L.layout } : {}), paint: L.paint });
  }

  addDevLayers();
  addHazardLayers();

  // Hover + selection highlights sit above lines, below labels.
  map.addLayer({ id: 'hover-line', type: 'line', source: 'plan', filter: ['==', ['get', 'id'], -1], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-opacity': 0.55, 'line-width': widthPlus(4) } });
  map.addLayer({ id: 'sel-glow', type: 'line', source: 'plan', filter: ['==', ['get', 'id'], -1], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': catColor, 'line-width': widthPlus(10), 'line-blur': 6, 'line-opacity': 0.55 } });
  map.addLayer({ id: 'sel-line', type: 'line', source: 'plan', filter: ['==', ['get', 'id'], -1], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': catColor, 'line-width': widthPlus(2) } });
  map.addLayer({ id: 'sel-dash', type: 'line', source: 'plan', filter: ['==', ['get', 'id'], -1], paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.5, 12, 2.5], 'line-dasharray': [0, 4, 3] } });
  map.addLayer({ id: 'sel-point', type: 'circle', source: 'plan', filter: ['==', ['get', 'id'], -1], paint: { 'circle-radius': 13, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });
  addHighlightLayers();

  map.addLayer({ id: 'dept-labels', type: 'symbol', source: 'dept-labels', minzoom: 5.5, maxzoom: 9.2, layout: { 'text-field': ['upcase', ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-letter-spacing': 0.22, 'text-max-width': 20, 'text-padding': 1, 'text-variable-anchor': ['center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'], 'text-radial-offset': 1.4, 'text-allow-overlap': false }, paint: { 'text-color': '#FCD34D', 'text-opacity': 0.85, 'text-halo-color': '#05070a', 'text-halo-width': 1.6 } });
  for (const L of DATA_LAYERS) {
    if (L.type !== 'symbol') continue;
    map.addLayer({ id: L.id, type: 'symbol', source: 'plan', filter: L.filter, ...(L.minzoom ? { minzoom: L.minzoom } : {}), ...(L.maxzoom ? { maxzoom: L.maxzoom } : {}), layout: { ...L.layout, 'text-field': planLabel(L) }, paint: L.paint });
  }
  addIconLayers();
  addModels();
  lines = createLines({ t, esc, bridgeOver, placeName, norm, haversine, projectOn, placeKey, fmtKm, fmtM, fmtMin, ENG, RAIL_MODE, displayName, plan: () => plan, places: tripPlaces, today: () => today, numbers: () => numbers });
  addRouteBadges();

  map.addLayer({ id: 'dev-labels', type: 'symbol', source: 'dev', minzoom: 9.2, filter: ['all', ['in', ['get', 'status'], ['literal', ['proposed', 'potential']]], isPoint], layout: { 'text-field': devLabelExpr(), 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-max-width': 10, 'text-optional': true }, paint: { 'text-color': devColor, 'text-halo-color': '#05070a', 'text-halo-width': 1.5 } }, 'labels-local');
  map.addLayer({ id: 'rivers-labels', type: 'symbol', source: 'plan', filter: tierIs('river'), minzoom: 9.5, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Italic'], 'text-size': 10.5, 'symbol-spacing': 500 }, paint: { 'text-color': '#A5F3FC', 'text-halo-color': '#05070a', 'text-halo-width': 1.3 } }, 'labels-local');
  if (state.terrain) map.setTerrain({ source: 'dem', exaggeration: reliefAt(map.getZoom()) });
  map.on('zoom', applyRelief);
  const turned = () => document.body.classList.toggle('turned', Math.abs(map.getBearing()) > 1);
  map.on('rotate', turned);
  turned();
  // Town dots, names and route numbers are hidden while MapLibre thinks a hill stands in front of them, and it only
  // looks again when the camera moves. So once new terrain has arrived, tell it to look again (checked with 5.24).
  let settle = 0;
  map.on('sourcedata', (e) => {
    if (e.sourceId !== 'dem' || !e.tile) return;
    clearTimeout(settle);
    settle = setTimeout(() => {
      const f = map.painter?.terrainFacilitator;
      if (f) f.depthDirty = true;
      map.triggerRepaint();
    }, 180);
  });
  // Bigger map labels on phones.
  if (PHONE.matches) {
    for (const layer of map.getStyle().layers) {
      if (layer.type !== 'symbol') continue;
      const size = map.getLayoutProperty(layer.id, 'text-size');
      if (typeof size === 'number') map.setLayoutProperty(layer.id, 'text-size', size * 1.25);
      else if (Array.isArray(size) && size[0] === 'interpolate') map.setLayoutProperty(layer.id, 'text-size', size.map((v, i) => (i > 2 && i % 2 === 0 && typeof v === 'number' ? v * 1.25 : v)));
    }
  }
  themeMap();
  applyFilters();
  applyDevFilters();
  buildPanel();
  wireMap();
  animateDash();

  // What to open: a page kept by a reload, else the page and item in a shared link (#p=routes, #f=ID), else the opening.
  const st = history.state?.app ? history.state : { app: true, d: 0, page: pageInHash(), sel: idInHash(), ov: null };
  const inStreet = isStreet(st.ov) ? st.ov : null, asked = inStreet ? null : streetInHash(); // the street stays open over a reload
  history.replaceState({ ...st, ov: inStreet }, '', address(st.page, idInHash(), inStreet)); // a page name that does not exist goes
  if (st.sel != null && !hadView) map.jumpTo({ center: [-72.9, 19], zoom: PHONE.matches ? 6.2 : 7 });
  show({ ...st, ov: inStreet }, { move: !hadView });
  if (!hadView && st.sel == null && !st.page) homeView(0);
  if (asked) go({ page: st.page, sel: st.sel, ov: asked }, { move: false }); // a step of its own, so closing it leaves the map
});

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------
const ICONS = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.500v13l10.500-6.500Z" fill="currentColor"/></svg>',
  chev: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
  chevDown: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  layers: '<svg viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 13v7h14v-7"/></svg>',
  zoom: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/><path d="M11 8v6M8 11h6"/></svg>',
  fly: '<svg viewBox="0 0 24 24"><path d="M3 20c5-2 7-6 9-10s4-6 9-7"/><circle cx="21" cy="3" r="0.5"/><path d="m14 4 7-1-1 7"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/></svg>',
  zoomOut: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/><path d="M8 11h6"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.600v14H7zM13.400 5H17v14h-3.600z" fill="currentColor"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M19 6v12l-9-6ZM6 6h2.200v12H6z" fill="currentColor"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M5 6v12l9-6ZM15.800 6H18v12h-2.200z" fill="currentColor"/></svg>',
  again: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.600-5.900"/><path d="M4 3.500V8h4.500"/></svg>',
  route: '<svg viewBox="0 0 24 24"><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/></svg>',
};

// Small line icons that label kinds of things: routes, places, themes, hazards and the facts on cards.
const ICO = {
  car: '<path d="M4 16v-4l2.2-5h11.6L20 12v4"/><path d="M3 16h18M4 12h16"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
  train: '<rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 16l-1.5 4M15 16l1.5 4M8 19h8"/><circle cx="9" cy="13" r=".7"/><circle cx="15" cy="13" r=".7"/>',
  bus: '<rect x="5" y="3" width="14" height="15" rx="2.5"/><path d="M5 11h14M8 21v-3M16 21v-3"/><circle cx="8.5" cy="14.5" r=".7"/><circle cx="15.5" cy="14.5" r=".7"/>',
  road: '<path d="M8 3 4 21M16 3l4 18M12 4v3M12 11v3M12 18v2"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21Z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  mapf: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.2"/><path d="M15.6 14.3A5 5 0 0 1 21 19"/>',
  hospital: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.8 9.2c-.6-1-1.6-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2.1 0 3 5.8 1.5 5.8 4.3 0 1.3-1.3 2.1-3 2.1-1.3 0-2.4-.5-3-1.5M12 6v1.8M12 16.3V18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  mountain: '<path d="m2 20 7-12 4 6 2-3 7 9Z"/>', walk: '<circle cx="13" cy="3.6" r="2.1"/><path d="M12.6 7.4c-1.5 0-2.5.9-3.4 2.2L7 13l1.6 1 2-2.8-.5 4.3-3.5 5.8 1.9 1.1 3.7-6.1 2 2.3.9 4.6 2.1-.4-1-5.2-2.3-2.9.5-3 1.300 1.700 3.500.9.5-1.900-2.800-.8-1.900-2.600c-.6-.9-1.400-1.600-2.400-1.600Z"/>',
  tunnel: '<path d="m2 20 7-12 4 6 2-3 7 9Z"/><path d="M9 20v-3a2 2 0 0 1 4 0v3"/>',
  bridge: '<path d="M2 8h20M4 8v12M20 8v12M2 20h20M4 8c3 5 5 6 8 6s5-1 8-6M8 12v8M16 12v8"/>',
  ship: '<path d="M3 15h18l-2.5 5h-13Z"/><path d="M6 15V9h12v6M12 4v5M9 6h6"/>',
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M5 13a7 7 0 0 0 14 0M8 11h8"/>',
  ring: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/>',
  station: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  island: '<path d="M3 18c3-2 6-2 9 0s6 2 9 0"/><path d="M8 15c0-3 2-5 4-5s4 2 4 5"/><path d="M12 10V4l4 2-4 2"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  city: '<path d="M3 21h18M5 21V8l5-3v16M10 21V10h9v11M13 13h3M13 16h3"/>',
  town: '<path d="M4 11 12 4l8 7v9H4Z"/><path d="M10 20v-5h4v5"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6Z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
  leaf: '<path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15"/><path d="M5 19c3-4 6-6 9-7"/>',
  pipe: '<path d="M3 7h10v6h8M3 11h6v6h12"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
  alert: '<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17v.01"/>',
  tree: '<path d="M12 22v-6M12 2 6 10h3l-4 6h14l-4-6h3Z"/>',
  storm: '<circle cx="12" cy="12" r="2.5"/><path d="M12 3C7 3 4 6 4 9M12 21c5 0 8-3 8-6M4.5 15c.5 4 3.5 6 7.5 6M19.5 9C19 5 16 3 12 3"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
  quake: '<path d="M2 12h4l2-5 3 10 3-12 2 7h6"/>',
  depth: '<path d="M12 4v13M6 11l6 6 6-6M4 20h16"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  home: '<path d="M4 11 12 4l8 7v9H4Z"/>',
  plane: '<path d="M10.5 3.5a1.5 1.5 0 0 1 3 0V9l7 4v2l-7-2v4.5l2 1.5v1.5l-3.5-1-3.5 1V19l2-1.5V13l-7 2v-2l7-4Z"/>',
};
const ico = (name) => (ICO[name] ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[name]}</svg>` : '');
const CAT_ICON = { corridor: 'train', trunk: 'train', bridge: 'bridge', ferry: 'ship', ring: 'ring', urban: 'bus', feeder: 'road', station: 'station', terminal: 'anchor', rivercross: 'bridge', toll: 'coin', water: 'drop', border: 'flag', city: 'city', town: 'town', site: 'shield' };
const THEME_ICON = { energy: 'bolt', water: 'drop', sanitation: 'pipe', agri: 'leaf', housing: 'home', economy: 'briefcase', connectivity: 'wifi', health: 'hospital', resilience: 'alert', environment: 'tree', strategic: 'shield', air: 'plane', mining: 'mountain' };
const ENG_ICON = { surface: 'road', mountain: 'mountain', viaduct: 'bridge', tunnel: 'tunnel' };

class ButtonsControl {
  onAdd() {
    const el = document.createElement('div');
    el.className = 'maplibregl-ctrl maplibregl-ctrl-group';
    el.innerHTML = `
      <button class="ctl" id="btnLayers" aria-expanded="false">${ICONS.layers}</button>
      <button class="ctl ${state.terrain ? 'on' : ''}" id="btn3d" aria-pressed="${state.terrain}">3D</button>
      <button class="ctl" id="btnZoomT"></button>`;
    el.querySelector('#btnLayers').onclick = () => toggleOverlay('layers');
    el.querySelector('#btn3d').onclick = tap3D;
    // One button for zooming: in on what you're looking at, or back out to all of Haiti (it replaces Home).
    el.querySelector('#btnZoomT').onclick = zoomToggle;
    map.on('zoomend', updateZoomToggle);
    setTimeout(updateZoomToggle);
    return el;
  }
  onRemove() {}
}
map.addControl(new ButtonsControl(), 'top-right');
{
  // Language menu in the top bar: every language written in its own words.
  const btn = $('#btnLang'), menu = $('#langMenu');
  menu.innerHTML = LANGS.map((l) => `<button role="menuitemradio" data-lang="${l.code}" lang="${l.code}">${l.label}</button>`).join('');
  const close = () => {
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  };
  btn.onclick = () => {
    menu.hidden = !menu.hidden;
    btn.setAttribute('aria-expanded', String(!menu.hidden));
    if (!menu.hidden) menu.querySelector(`[data-lang="${getLang()}"]`)?.focus();
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-lang]');
    if (b && b.dataset.lang !== getLang()) changeLang(b.dataset.lang);
    if (b || !$('#lang').contains(e.target)) close();
  });
  $('#lang').addEventListener('keydown', (e) => e.key === 'Escape' && !menu.hidden && (e.stopPropagation(), close(), btn.focus())); // only the menu, not what is open under it
}
// Compass only (tap to face north / flatten the tilt): pinch, the mouse wheel and the zoom button cover zooming.
map.addControl(new maplibregl.NavigationControl({ showZoom: false, visualizePitch: true }), 'top-right');
// Smart zoom (the button in the main group): zoomed out → zoom in on what you're looking at (or the selected
// item); zoomed in → back out to all of Haiti. The icon shows which way the next tap goes.
const ZOOM_SPLIT = 9;

map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');

// Relief is drawn 1.5 times taller from afar, so the mountains read on the national map, and at true height
// up close, where real-size things (the 3D places) stand on it. It eases between the two as you zoom.
const RELIEF = { far: 1.5, near: 1, from: 12, to: 13.5 };
function reliefAt(zoom) {
  const x = Math.max(0, Math.min(1, (zoom - RELIEF.from) / (RELIEF.to - RELIEF.from)));
  return RELIEF.far + (RELIEF.near - RELIEF.far) * x * x * (3 - 2 * x);
}
// Called while zooming. map.setTerrain() would rebuild the whole terrain on every step, so this sets the
// height scale on the live terrain object instead (MapLibre reads it afresh each frame; checked with 5.24).
function applyRelief() {
  const terrain = map.terrain;
  if (!state.terrain || !terrain || typeof terrain.exaggeration !== 'number') return;
  const x = reliefAt(map.getZoom());
  if (Math.abs(terrain.exaggeration - x) < 0.004) return;
  terrain.exaggeration = x;
  if (terrain.options) terrain.options.exaggeration = x;
  map.triggerRepaint();
}
function toggleTerrain() {
  state.terrain = !state.terrain;
  map.setTerrain(state.terrain ? { source: 'dem', exaggeration: reliefAt(map.getZoom()) } : null);
  const b = $('#btn3d');
  b.classList.toggle('on', state.terrain);
  b.setAttribute('aria-pressed', state.terrain);
  if (state.terrain && map.getPitch() < 20) map.easeTo({ pitch: 50, duration: 900 });
  if (!state.terrain) map.easeTo({ pitch: 0, duration: 900 });
  syncBuildings();
}
// The 3D button. Close to the ground in the mountains the map does not know how high the land is until its tiles are
// in, and the view would start inside the hill: give it the exact height first.
async function tap3D() {
  toggleTerrain();
  if (!state.terrain || map.getZoom() < 12) return;
  map.stop();
  const h = await Promise.race([groundAt(map.getCenter().toArray()).catch(() => null), new Promise((ok) => setTimeout(ok, 1200))]);
  if (!state.terrain || map.isMoving()) return;
  if (h != null) map.jumpTo({ elevation: h * (map.terrain?.exaggeration ?? 1) });
  if (map.getPitch() < 20) map.easeTo({ pitch: 50, duration: 900 });
}
function setBase(base, { quiet = false } = {}) {
  if (state.base === base) return;
  state.base = base;
  const sat = base === 'satellite';
  map.setLayoutProperty('satellite', 'visibility', sat ? 'visible' : 'none');
  for (const l of map.getStyle().layers) if (l.id.startsWith('st-') || l.id === 'hillshade') map.setLayoutProperty(l.id, 'visibility', sat ? 'none' : 'visible');
  document.body.dataset.base = base;
  themeMap();
  syncBuildings();
  syncLayersPanel();
  if (!quiet) toast(t(sat ? 'toast.sat' : 'toast.streets'));
}
// Rides and 3D views are about the real landscape, so they switch to the satellite photo and back again after.
let photoLent = false;
function lendPhoto() {
  if (state.base === 'satellite') return;
  photoLent = true;
  setBase('satellite', { quiet: true });
}
function returnPhoto() {
  if (!photoLent) return;
  photoLent = false;
  setBase('streets', { quiet: true });
}

// The part of the map covered by the page, so the camera can centre things in what is left.
const TOPBAR = 64, TABBAR = 60, PEEK = 148;
function leftCover() {
  if (PHONE.matches || state.collapsed) return 0;
  if (document.body.dataset.view === 'home') return state.mapOnly || document.body.classList.contains('riding') ? 0 : 470;
  return $('#panel').offsetWidth;
}
// The whole country: on a phone a little to the left, so that Ouanaminthe's name fits on the screen, and a little up,
// so that Port-Salut's name stays clear of the line of credits.
const homePad = () => (PHONE.matches ? { ...pad(), left: 14, right: 86, bottom: pad().bottom + 26 } : pad());
function pad() {
  if (PHONE.matches) {
    const st = $('#panel').dataset.state;
    const h = st === 'peek' ? PEEK : (window.innerHeight - TABBAR) * 0.52;
    return { top: 118, left: 30, right: 56, bottom: TABBAR + h + 14 }; // clear of the row of map buttons
  }
  return { top: TOPBAR + 40, bottom: 48, left: leftCover() + 44, right: 84 };
}

// ---------------------------------------------------------------------------
// Map interaction
// ---------------------------------------------------------------------------
function pickAt(point) {
  const r = PHONE.matches ? 14 : 6;
  // The moving 3D objects are redrawn many times a second; a lookup that lands mid-redraw can throw.
  // Layer by layer: if one lookup hiccups (seen with MapLibre symbol layers), the others still answer.
  const box = [[point.x - r, point.y - r], [point.x + r, point.y + r]];
  const hits = INTERACTIVE.filter((id) => map.getLayer(id) && (id !== 'rivers-osm' || map.getZoom() >= 9)).flatMap((id) => { // thin rivers answer only up close: on the whole country they lie under every tap
    try {
      return map.queryRenderedFeatures(box, { layers: [id] });
    } catch {
      return [];
    }
  });
  if (!hits.length) return null;
  const rank = (f) => (f.geometry.type === 'Point' ? 0 : f.layer.type === 'line' ? 1 : 2);
  hits.sort((a, b) => rank(a) - rank(b));
  return hits[0].properties.id;
}

function wireMap() {
  const tip = $('#tooltip');
  const hoverable = window.matchMedia('(hover: hover)').matches;
  map.on('mousemove', (e) => {
    if (!hoverable || flying) return;
    const id = pickAt(e.point);
    if (id !== state.hover) {
      state.hover = id;
      map.setFilter('hover-line', ['==', ['get', 'id'], id ?? -1]);
    }
    map.getCanvas().style.cursor = id ? 'pointer' : '';
    if (id && hazById.has(id)) {
      const p = hazById.get(id).properties;
      tip.innerHTML = p.kind === 'storm' ? `${esc(p.name || t('haz.unnamed'))} ${p.year}<small>${esc(stormCat(p.cat))}</small>` : `${esc(p.label)}<small>${esc(p.place ?? '')}</small>`;
      tip.style.left = `${e.point.x}px`;
      tip.style.top = `${e.point.y}px`;
      tip.hidden = false;
    } else if (id && devById.has(id)) {
      const p = devById.get(id).properties;
      tip.innerHTML = `${esc(devName(p))}<small>${esc(statusLabel(p))}</small>`;
      tip.style.left = `${e.point.x}px`;
      tip.style.top = `${e.point.y}px`;
      tip.hidden = false;
    } else if (id) {
      const p = byId.get(id).properties;
      tip.innerHTML = `${esc(displayName(p))}<small>${[sizeText(p) || null, modeText(p) ?? catOne(p.category)].filter(Boolean).map(esc).join(' · ')}</small>`;
      tip.style.left = `${e.point.x}px`;
      tip.style.top = `${e.point.y}px`;
      tip.hidden = false;
    } else tip.hidden = true;
  });
  map.getCanvas().addEventListener('mouseleave', () => {
    tip.hidden = true;
    map.setFilter('hover-line', ['==', ['get', 'id'], -1]);
    state.hover = null;
  });
  map.on('click', (e) => {
    if (offerWalk(e)) return;
    const id = pickAt(e.point);
    if (id) select(id);
    else if (state.selected != null) go({ page: state.page });
  });
  // The opening text makes room as soon as the visitor takes hold of the map.
  const stepAside = (e) => {
    if (!e.originalEvent || state.page || state.selected != null || state.mapOnly) return;
    if (PHONE.matches) return setSheet('peek');
    state.mapOnly = true;
    document.body.classList.add('map-only');
  };
  for (const ev of ['dragstart', 'zoomstart', 'rotatestart']) map.on(ev, stepAside);
  // Any user gesture cancels a fly-along or Cap-Haïtien 3D train ride.
  for (const ev of ['mousedown', 'touchstart', 'wheel']) map.getCanvasContainer().addEventListener(ev, () => {
    if (flying) stopFly();
    if (cap3d?.riding) stopCap3dRide();
  }, { passive: true });
}

// Marching-ants dash on the selected route.
function animateDash() {
  const seq = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
  let step = -1;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  const tick = (ts) => {
    const s = Math.floor(ts / 70) % seq.length;
    if (s !== step && state.selected && map.style && map.getLayer('sel-dash')) {
      map.setPaintProperty('sel-dash', 'line-dasharray', seq[s]);
      step = s;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------
let selectToken = 0;
let profileMarker = null;

function setHashParam(key, val) {
  history.replaceState(history.state, '', hashWith(key, val));
}
function hashWith(key, val) {
  const params = location.hash.replace(/^#/, '').split('&').filter((p) => p && !p.startsWith(`${key}=`));
  if (val != null) params.push(`${key}=${val}`);
  return `${location.pathname}${location.search}#${params.join('&')}`;
}
// The address of a step: the page (p=routes, p=dept:Nord), the open item (f=41) and the street (street=water, street=all),
// so a shared link opens them.
function address(page, f, ov = null) {
  const rest = hashWith('f', f).split('#')[1].split('&').filter((x) => x && !/^(p|street)=/.test(x));
  if (isStreet(ov)) rest.push(`street=${ov.split(':')[1] ?? 'all'}`);
  if (page) rest.unshift(`p=${encodeURIComponent(page).replaceAll('%3A', ':').replaceAll('%40', '@')}`);
  return `${location.pathname}${location.search}#${rest.join('&')}`;
}
// The page a link names, if there is such a page.
function pageInHash() {
  const name = new URLSearchParams(location.hash.slice(1)).get('p') ?? '', i = name.indexOf(':');
  const type = i < 0 ? name : name.slice(0, i), key = i < 0 ? '' : name.slice(i + 1);
  const ok = type === 'dept' ? depts.features.some((f) => f.properties.name === key) : type === 'coll' ? !!key && collSet(key).length > 0 : i < 0 && Object.hasOwn(PAGES, name);
  return ok ? name : null;
}
function streetInHash() {
  const s = new URLSearchParams(location.hash.slice(1)).get('street');
  return s === 'all' ? 'street' : STREET.includes(s) ? `street:${s}` : null;
}
function idInHash() {
  const raw = new URLSearchParams(location.hash.slice(1)).get('f');
  const id = raw && itemId(raw);
  return byId.has(id) || devById.has(id) ? id : null;
}

// Camera moves: each tap moves only as much as it needs to, at one steady speed.
const MOVE = { duration: 1200, essential: true };
const NO_PAD = { top: 0, bottom: 0, left: 0, right: 0 };
function nearestPointOn(coords, p) {
  let best = coords[0], bd = Infinity;
  const sx = Math.cos(rad(p[1]));
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    const ax = (a[0] - p[0]) * sx, ay = a[1] - p[1], bx = (b[0] - p[0]) * sx, by = b[1] - p[1];
    const dx = bx - ax, dy = by - ay;
    const t = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1e-12), 0, 1);
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < bd) [bd, best] = [d, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]];
  }
  return best;
}
// opts.whole: frame the entire feature (the "Zoom to" button). Otherwise, if framing it would pull the
// camera far out, ease out at most ~1 zoom level and centre on the part of the feature nearest the view.
function fitFeature(f, opts = {}) {
  if (typeof stopCap3dRide === 'function') stopCap3dRide();
  const { whole, ...rest } = opts;
  const pitch = state.terrain ? 45 : 0;
  if (f.geometry.type === 'Point') {
    const target = rest.zoom ?? (f.properties.tier === 'local' ? 12.5 : 11.5);
    map.flyTo({ center: f.geometry.coordinates, zoom: Math.max(map.getZoom(), target), pitch, padding: pad(), ...MOVE, ...rest, zoom: Math.max(map.getZoom(), target) });
    return;
  }
  const b = f._bbox;
  const bounds = [[b[0], b[1]], [b[2], b[3]]];
  clearPadding();
  const cam = safeCam(bounds, { padding: pad(), maxZoom: 13.5 });
  const cur = map.getZoom();
  if (!whole && cam && cam.zoom < cur - 1) {
    const coords = flatCoords(f.geometry);
    const c = map.getCenter();
    map.easeTo({ center: nearestPointOn(coords.length > 1 ? coords : [coords[0], coords[0]], [c.lng, c.lat]), zoom: cur - 1, pitch, padding: pad(), ...MOVE, ...rest });
    return;
  }
  // The middle of the route goes to the middle of the free part of the map. (fitBounds works that out for a flat map,
  // and on a phone the tilt then pushed the lower end of a route under the page.)
  if (cam) map.easeTo({ center: new maplibregl.LngLatBounds(bounds).getCenter(), zoom: cam.zoom, bearing: cam.bearing, pitch, padding: pad(), ...MOVE, ...rest });
}

const saveView = () => ({ center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), padding: map.getPadding() });

// ---------------------------------------------------------------------------
// Where you are. One entry in the browser's history per step: { d: depth, page, sel: open item, ov: overlay }.
// show() draws exactly what an entry says, so Back (button, browser or phone), reloads and links all agree.
// ---------------------------------------------------------------------------
const views = []; // the camera and scroll position left behind at each depth
const here = () => (history.state?.app ? history.state : { app: true, d: 0, page: null, sel: null, ov: null });
const exists = (id) => id != null && (byId?.has(id) || devById.has(id) || hazById.has(id));

function go(next, { move = true, replace = false } = {}) {
  const cur = here();
  const to = { app: true, page: null, sel: null, ov: null, ...next };
  if (cur.page === to.page && cur.sel === to.sel && cur.ov === to.ov) replace = true;
  if (cur.ov && !to.ov) replace = true; // chosen from search or layers: it takes their place
  else views[cur.d] = { cam: saveView(), scroll: $('#panelBody').scrollTop };
  to.d = replace ? cur.d : cur.d + 1;
  if (isStreet(to.ov)) {
    to.in = isStreet(cur.ov) ? (cur.in ?? 1) + (replace ? 0 : 1) : 1; // how many steps back the map is
    to.list = !replace && cur.ov === 'street'; // chosen from the list, which is one step back
  }
  const f = to.sel != null && !hazById.has(to.sel) ? to.sel : null;
  history[replace ? 'replaceState' : 'pushState'](to, '', address(to.page, f, to.ov));
  show(to, { move });
}
function back() {
  if (here().d > 0) history.back();
  else go({}, { replace: true });
}
// An item: a route, a place, a development site, a storm or an earthquake.
function select(id, { move = true } = {}) {
  if (!exists(id)) return;
  const p = (byId.get(id) ?? devById.get(id) ?? hazById.get(id)).properties;
  // Something outside the open department would sit in its shade.
  const page = state.page?.startsWith('dept:') && p.dept !== state.page.slice(5) ? null : state.page;
  go({ page, sel: id }, { move });
}
const openPage = (name, opts) => go({ page: name }, opts);
const goHome = () => {
  state.mapOnly = false;
  go({});
};
const goDept = (name) => openPage(`dept:${name}`);

window.addEventListener('popstate', () => {
  // A link typed or pasted into this tab has no entry of ours yet.
  leaving = false;
  const typed = !history.state?.app, aimed = typed && /(?:^#|&)v=\d/.test(location.hash), asked = typed ? streetInHash() : null;
  if (typed) {
    history.replaceState({ app: true, d: 0, page: pageInHash(), sel: idInHash(), ov: null }, '', asked ? address(pageInHash(), idInHash()) : location.href);
    views.length = 0; // a fresh start: no camera of an earlier step to go back to
  }
  const st = here();
  const linked = st.d === 0 && !views[0] && !aimed && !street && !asked; // under the street the map stays where it was
  // The old address carries an old camera; keep the current one so the map glides back instead of jumping.
  const c = map.getCenter();
  if (!aimed) setHashParam('v', [map.getZoom().toFixed(2), c.lat.toFixed(5), c.lng.toFixed(5), map.getBearing().toFixed(1), map.getPitch().toFixed(0)].join('/'));
  const same = st.page === state.page && st.sel === state.selected;
  show(st, { move: linked });
  if (asked) return go({ page: st.page, sel: st.sel, ov: asked }, { move: false });
  const v = views[st.d];
  if (!v || same) return;
  setTimeout(() => {
    map.flyTo({ ...MOVE, ...v.cam });
    $('#panelBody').scrollTop = v.scroll;
  }, 0);
});

function show(st, { move = true } = {}) {
  stopFly();
  if (!$('#cap3dBar').hidden) closeCap3d();
  if (wayAt) closeWay();
  orbit3D.stop?.();
  returnPhoto();
  const pageChanged = st.page !== state.page;
  const selChanged = st.sel !== state.selected;
  if (selChanged || pageChanged) state.collapsed && setCollapsed(false);
  if (selChanged) clearItem();
  if (pageChanged) renderPage(st.page, { move: move && st.sel == null });
  else if (move && st.sel == null && st.page && !st.ov) renderPage(st.page, { move: true });
  if (st.sel != null && exists(st.sel)) openItem(st.sel, { move, fresh: selChanged });
  else if (selChanged) PAGES[(st.page ?? '').split(':')[0]]?.mark?.(st.page.slice(st.page.indexOf(':') + 1));
  setOverlay(st.ov ?? null);
  layout();
  if (!st.page && st.sel == null) {
    renderHome();
    if (move && !st.ov && (pageChanged || selChanged || !state.mapOnly)) homeView();
  }
  if ((pageChanged || selChanged) && !st.ov) {
    $('#panelBody').scrollTop = 0;
    if (PHONE.matches) setSheet(st.sel != null || !st.page || /^(trip|dev|dept|coll|tunnels)/.test(st.page) ? 'half' : 'full');
  }
  applyDevFilters();
}
function homeView(duration = MOVE.duration) {
  const cam = safeCam(HAITI_BOUNDS, { padding: homePad() });
  clearPadding();
  if (cam) map.easeTo({ center: cam.center, zoom: cam.zoom, pitch: 0, bearing: 0, padding: NO_PAD, duration, essential: true });
}

// Which parts are on screen, and which section is lit in the bar.
function layout() {
  const item = state.selected != null, page = state.page;
  document.body.dataset.view = item || page ? 'page' : 'home';
  document.body.classList.toggle('map-only', state.mapOnly);
  $('#home').hidden = item || !!page;
  $('#detail').hidden = !item;
  $('#page').hidden = item || !page || page === 'dev';
  $('#devHome').hidden = item || page !== 'dev';
  const on = sectionOf();
  document.querySelectorAll('#sections [data-nav]').forEach((b) => (b.dataset.nav === on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
}
function sectionOf() {
  const pg = state.page;
  if (pg) {
    if (/^dept:|^places|^coll:(g-|kind-|stations)/.test(pg)) return 'places';
    if (/^coll:|^tunnels$/.test(pg)) return 'routes';
    return pg;
  }
  if (state.selected == null) return null;
  const f = byId.get(state.selected);
  return f ? (f.geometry.type === 'LineString' ? 'routes' : 'places') : devById.has(state.selected) ? 'dev' : null;
}

function openItem(id, { move = true, fresh = true } = {}) {
  state.selected = id;
  const f = byId.get(id) ?? devById.get(id) ?? hazById.get(id);
  if (hazById.has(id)) markHaz(f);
  else if (devById.has(id)) markDev(f);
  else markPlan(f);
  if (fresh) $('#detail').scrollTop = 0;
  if (!move) return;
  const isPt = f.geometry.type === 'Point';
  requestAnimationFrame(() => {
    if (hazById.has(id)) fitFeature(f, isPt ? { zoom: Math.max(map.getZoom(), 8.5) } : { whole: true });
    else if (devById.has(id)) fitFeature(f, isPt ? { zoom: Math.max(map.getZoom(), 11) } : {});
    else fitFeature(f, { whole: !isPt });
  });
}
function markPlan(f) {
  const id = f.properties.id;
  const isPt = f.geometry.type === 'Point';
  for (const l of ['sel-glow', 'sel-line', 'sel-dash']) map.setFilter(l, isPt ? ['==', ['get', 'id'], -1] : ['all', ['==', ['get', 'id'], id], ['!=', ['geometry-type'], 'Point']]);
  map.setFilter('sel-point', isPt ? ['==', ['get', 'id'], id] : ['==', ['get', 'id'], -1]);
  // A hidden category should still be visible once chosen.
  if (state.hidden.delete(f.properties.category)) renderLayers();
  setDim(isPt ? null : [id]);
  renderDetail(f);
}
// Take an item's marks off the map.
function clearItem() {
  state.selected = null;
  if (!state.page) setToday(null);
  clearDevSelection();
  for (const l of ['sel-glow', 'sel-line', 'sel-dash', 'sel-point']) map.getLayer(l) && map.setFilter(l, ['==', ['get', 'id'], -1]);
  $('#detail').innerHTML = '';
  if (profileMarker) profileMarker.remove();
  showSec(null);
  setDim(null);
}

function connections(f) {
  const out = [];
  const g = f.geometry;
  const pad = 0.05;
  const [x0, y0, x1, y1] = f._bbox;
  for (const o of plan.features) {
    if (o === f || o.geometry.type !== 'LineString' || o.properties.category === 'border' || o.properties.tier === 'river') continue;
    const b = o._bbox;
    if (b[2] < x0 - pad || b[0] > x1 + pad || b[3] < y0 - pad || b[1] > y1 + pad) continue;
    const oc = o.geometry.coordinates;
    let hit = false;
    if (g.type === 'Point') hit = distToLineKm(g.coordinates, oc) < 3;
    else if (g.type === 'LineString') {
      const c = g.coordinates;
      hit = distToLineKm(oc[0], c) < 0.8 || distToLineKm(oc.at(-1), c) < 0.8 || distToLineKm(c[0], oc) < 0.8 || distToLineKm(c.at(-1), oc) < 0.8;
    }
    if (hit) out.push(o);
  }
  out.sort((a, b) => a.properties.sort - b.properties.sort || (b.properties.km ?? 0) - (a.properties.km ?? 0));
  return out.slice(0, 12);
}

// Numbers that are no longer on the map open what stands there now: 355 (the ring of Port-au-Prince never meets the Grise) the bridge
// beside it, and the second drawing of a river the one that stayed.
const OLD_ID = { 355: 354, 357: 69, 387: 5, 388: 396, r1: 67, r4: 20, r8: 8, r20: 64, r21: 65, r23: 69, r25: 68, r36: 'r5', r37: 8 };
const itemId = (v) => OLD_ID[v] ?? (/^[dr]\d+$/.test(v) ? v : Number(v));

function itemHTML(f, right) {
  if (devById.has(f.properties.id)) return devItemHTML(f);
  const p = f.properties;
  const rail = lines.isRail(f);
  const n = lines.title(f);
  const sub = rail ? n.sub || t('route.rail') : [displaySub(p), p.dept].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ') || catOne(p.category);
  return `<li><button class="item" data-id="${p.id}" style="--c:${colorOf(p)}">
      ${rail ? lines.no(p.id) : `<span class="ico-c">${ico(CAT_ICON[p.category])}</span>`}
      <span class="t"><b>${esc(n.text)}</b><small>${esc(sub)}</small></span>
      <span class="k">${right ?? sizeText(p)}${right == null && f.geometry.type === 'LineString' && engKind(p) ? `<small>≈ ${fmtMoney(routeMid(f))}</small>` : ''}</span></button></li>`;
}

// ---------- Pictures (pics.js): each one is a way into the 3D ----------
// The station picture was taken in the new town, so it opens the walk there, facing that station.
const STATION_VIEW = [44, -236, -2.45];
const canWalk = (key) => key === 'station' || MODEL_PLACES.some((m) => m.walk && m.type === key);
// The large picture on top of a page, with the page's own Back, share and close on it.
const coverOf = (key, name) => cover(key, { icon: ico(canWalk(key) ? 'walk' : { tunnel: 'train', bridge: 'train' }[key] ?? 'mountain'), label: t(canWalk(key) ? 'walk.go' : { tunnel: 'cap3d.ride', bridge: 'cap3d.ride' }[key] ?? 'btn.view3d'), top: name == null ? '' : headTop(name) });
const headOf = (key, name, look = false) => (key ? `<header class="place-head pictured">${look ? cover(key, { top: headTop(name) }) : coverOf(key, name)}` : `<header class="place-head">${headTop(name)}`);
// A tap on a picture: walk in where one can walk, else the ride or the 3D view of the place we have built.
function openPic(key) {
  if (canWalk(key)) return startWalk(key === 'station' ? 'town' : key, key === 'station' ? STATION_VIEW : null, { stay: true });
  const { rides, places } = expCards();
  [...rides, ...places].find((c) => c.key === key)?.go();
}
function openTun(ref) {
  const [id, n] = ref.split(':').map(Number);
  const x = tunnelList().find((g) => g.f.properties.id === id)?.list.find((k) => k.n === n);
  if (x) rideTunnel(x);
}
const longest = (list) => list.reduce((a, x) => (x.km > (a?.km ?? 0) ? x : a), null);
const tunWin = (list) => {
  const x = longest(list);
  return x && { key: 'tunnel', attrs: `data-tun="${x.f.properties.id}:${x.n}"`, name: `${t('tunnels.n', { n: x.n })} · ${fmtKm(x.km)}`, sub: list.length > 1 ? t('pic.longest', { n: list.length }) : `${esc(x.a)} – ${esc(x.b)}` };
};
// What a traveller meets on a numbered route, with its own figures.
function routeBand(f) {
  const p = f.properties, sec = numbers?.routes[p.id] ?? {}, list = tunnelList().find((g) => g.f === f)?.list ?? [];
  const stop = lines.line(f).stops.find((s) => s.station != null && byId.has(s.station));
  return band(t('pic.route'), [
    { key: 'train', attrs: `data-ride="${p.id}"`, name: t(RIDE_BOTH[p.id] ? 'road.open' : 'route.ride'), sub: `${fmtMin(lines.times(f).train)} · ${fmtKm(p.km)}` },
    tunWin(list),
    p.id === 41 ? { key: 'bridge', attrs: 'data-pic="bridge"', name: t('exp.bridge'), sub: '940 m' }
      : sec.viaduct >= 0.5 && { key: 'bridge', attrs: 'data-pic="bridge"', name: `${t('eng.viaduct')} · ${fmtKm(sec.viaduct)}`, sub: t('pic.example', { n: 41 }) },
    stop && { key: 'station', attrs: `data-item="${stop.station}"`, name: esc(stop.name), sub: t('exp.station') },
  ].filter(Boolean));
}
// The kinds of places the plan proposes, each with how many: Places, a department, Development, and a mixed list.
function plannedBand(dept, kinds = PLANNED) {
  const wins = kinds.map((kind) => [kind, (dev?.features ?? []).filter((f) => f.properties.kind === kind && f.properties.status === 'proposed' && (!dept || f.properties.dept === dept)).length])
    .filter(([kind, n]) => n && picOfKind(kind))
    .map(([kind, n]) => ({ key: picOfKind(kind), attrs: `data-coll="kind-${kind}${dept ? `@${esc(dept)}` : ''}"`, name: esc(t(`kind.${kind}`)), sub: t('pic.planned', { n }) }));
  return band(t('pic.kinds'), wins);
}

// The row on top of every item page: Back, share, close.
const headTop = (name) => `<div class="head-top">${backBtn()}<span class="grow"></span>
    <button class="round-btn" data-share="${esc(name)}" aria-label="${t('btn.share')}" title="${t('btn.share')}">${ICONS.share}</button>
    <button class="round-btn" data-close aria-label="${t('tour.close')}" title="${t('tour.close')}">${ICONS.close}</button></div>`;
const gmapsLink = (f) => {
  const g = f.geometry, b = f._bbox;
  if (g.type === 'Point') return `https://www.google.com/maps/search/?api=1&query=${g.coordinates[1]},${g.coordinates[0]}`;
  if (f.properties.category === 'water' && g.type === 'LineString') { const m = g.coordinates[g.coordinates.length >> 1]; return `https://www.google.com/maps/search/?api=1&query=${m[1]},${m[0]}`; } // a river has no driving directions
  if (g.type === 'LineString') return `https://www.google.com/maps/dir/?api=1&origin=${g.coordinates[0][1]},${g.coordinates[0][0]}&destination=${g.coordinates.at(-1)[1]},${g.coordinates.at(-1)[0]}`;
  return `https://www.google.com/maps/search/?api=1&query=${(b[1] + b[3]) / 2},${(b[0] + b[2]) / 2}`;
};

function renderDetail(f) {
  const p = f.properties;
  const g = f.geometry;
  const isLineF = g.type === 'LineString', isWater = p.category === 'water';
  const rail = lines.isRail(f);
  const token = ++selectToken;
  // On a route's page everything drawn of the route is in its colour (--r); buttons stay red.
  $('#detail').style.setProperty('--r', rail ? routeColor(p.id) : '');
  const name = rail ? `${t('route.n', { n: p.id })} · ${lines.title(f).text}` : displayName(p);
  // Each fact may do something when tapped: explain itself (info), open something (nav) or copy.
  const facts = [];
  if (g.type === 'Point') facts.push([`${g.coordinates[1].toFixed(4)}, ${g.coordinates[0].toFixed(4)}`, t('fact.latlon'), 'copy', 'pin']);
  if (p.km2) facts.push([`${p.km2.toLocaleString(locale())} km²`, t('fact.area'), null, 'mapf']);
  if (p.km) facts.push([fmtKm(p.km), t(/Polygon/.test(g.type) ? 'fact.perimeter' : 'fact.length'), null, 'ruler']);
  if (p.mode) facts.push([modeText(p), t('fact.mode'), engKind(p) ? 'mode' : null, CAT_ICON[p.category] ?? 'road']);
  facts.push([p.dept ?? t('fact.crossBorder'), t('fact.dept'), p.dept ? 'dept' : null, 'mapf']);
  const badges = isWater ? [] : [`<button class="badge tap info" data-act="tier">${t(p.tier === 'local' ? 'badge.local' : 'badge.national')}</button>`];
  if (p.tunnel) badges.push(`<button class="badge tap info" data-act="tunnel">${t('badge.tunnel')} · ${esc(tunnelName(p.tunnel))}</button>`);
  if (rail) badges.push(`<button class="badge tap info" data-act="rail">${t('badge.rail')}</button>`);
  if (p.about) badges.push(`<span class="badge proposed">${t(`about.${p.about}.badge`)}</span>`);
  const conns = connections(f);
  const place = stats?.places[p.id] && ['city', 'town', 'station'].includes(p.category);
  const profile = isLineF && !['border', 'ferry'].includes(p.category);
  const el = $('#detail');
  const actions = `<div class="actions">
      ${['city', 'town'].includes(p.category) ? `<button class="btn primary" id="btnTrip">${ICONS.route} ${t('btn.tripFrom')}</button>` : ''}
      ${isLineF && p.km > 2 ? `<button class="btn primary" id="btnFly">${ICONS.play} ${t(RIDE_BOTH[p.id] && rail ? 'road.open' : rail ? 'route.ride' : 'btn.fly')}</button>` : ''}
      ${rail && ROAD_RIDES[p.id] && !RIDE_BOTH[p.id] ? `<button class="btn primary" id="btnRoad">${ico('road')} ${t('road.go')}</button>` : ''}
      ${isLineF && ROAD_CATS.includes(p.category) && routeEnds(f) ? `<button class="btn" id="btnTripRoute">${ICONS.route} ${t('btn.trip')}</button>` : ''}
      ${hasView(p) ? `<button class="btn" id="btn3dView">${ico('mountain')} ${t('btn.view3d')}</button>` : ''}
      <button class="btn" id="btnZoom">${ICONS.zoom} ${t(rail ? 'route.whole' : 'btn.zoom')}</button>
      <a class="btn" href="${gmapsLink(f)}" target="_blank" rel="noopener">${ICONS.map} ${t(isLineF && !isWater ? 'btn.today' : 'btn.gmaps')}</a>
    </div>`;
  const about = `<div class="badges">${badges.join('')}</div>
    ${p.about ? `<p class="note">${t(`about.${p.about}`)}</p>` : ''}
    ${place ? glanceHTML(f, conns) : ''}
    ${p.derived ? `<p class="note">${t(`note.${p.category}`)}</p>` : ''}
    <div class="facts" ${place ? 'hidden' : ''}>${facts.slice(0, 3).map(([v, k, act, icon]) => factHTML(v, k, act, '', icon)).join('')}</div>`;
  const profileBox = profile ? `<section class="block profile" id="profile"><div class="block-head"><h3>${t('prof.title')}</h3></div><div class="loading">${t('prof.measuring')}</div></section>` : '';
  const more = conns.length ? `<section class="block"><h3 id="conns">${t(g.type === 'Point' ? 'list.within3' : 'list.connects')}</h3>${listMore(conns)}</section>` : '';
  el.innerHTML = rail
    ? `${signHTML(f, name)}
      ${actions}
      ${routeBand(f)}
      ${p.id === 41 ? `<div class="cap3d-card"><b>${t('route.bridge3d')}</b><div class="actions">
        <button class="btn primary" data-cap3d="ride">${ico('train')} ${t('cap3d.ride')}</button>
        <button class="btn" data-cap3d="viaduct">${ico('bridge')} ${t('cap3d.bridge')}</button></div></div>` : ''}
      ${LINE_PLACES[p.id] ? `<div class="cap3d-card"><b>${t('exp.title')}</b><p class="note">${t('pic.note')}</p><div class="actions">
        <button class="btn primary" data-way="${p.id}">${ico('train')} ${t('btn.view3d')}</button></div></div>` : ''}
      ${whyHTML(f)}
      ${lines.diagram(f)}
      ${profileBox}
      <section class="block" id="aboutRoute"><h3>${t('route.about')}</h3>${about}</section>
      ${more}`
    : `${/LineString/.test(g.type)
      ? `<header class="sign plain" style="--sign:${CATS[p.category].color}">${headTop(name)}<h2>${esc(displayName(p))}</h2><p class="sign-sub">${ico(CAT_ICON[p.category])}${esc([catOne(p.category), displaySub(p)].filter(Boolean).join(' · '))}</p></header>`
      : `${headOf(picOf(p), name)}<h2>${esc(displayName(p))}</h2><p class="sub">${ico(CAT_ICON[p.category])}${esc([catOne(p.category), displaySub(p)].filter(Boolean).join(' · '))}</p></header>`}
      ${actions}
      ${about}
      ${servedHTML(f)}
      ${p.category === 'ferry' ? engineeringHTML(f, null, null) : ''}
      ${profileBox}
      ${more}`;
  el.querySelector('#btnZoom').onclick = () => (showMap(), fitFeature(f, { whole: true }));
  el.querySelector('#btnFly')?.addEventListener('click', () => flyAlong(f));
  el.querySelector('#btnRoad')?.addEventListener('click', () => (stopFly(), go({ page: state.page, sel: p.id, ov: 'road' }, { move: false })));
  el.querySelector('#btnWhyToday')?.addEventListener('click', () => showTodayRoad(f));
  el.querySelector('#btnTripRoute')?.addEventListener('click', () => {
    [state.trip.from, state.trip.to] = routeEnds(f);
    openPage('trip');
  });
  el.querySelector('#btn3dView')?.addEventListener('click', () => orbit3D(f));
  el.querySelectorAll('[data-way]').forEach((b) => (b.onclick = () => openWay(+b.dataset.way, 0)));
  el.querySelectorAll('[data-cap3d]').forEach((b) => (b.onclick = () => openCap3d(b.dataset.cap3d)));
  el.querySelector('#btnTrip')?.addEventListener('click', () => {
    state.trip.from = canonicalPlace(p.id);
    if (state.trip.to === state.trip.from) state.trip.to = null;
    openPage('trip');
  });
  if (rail) wireStops(el, f);
  wireActs(el, f);
  el.querySelectorAll('.planned .chip').forEach((b) => (b.onclick = () => select(b.dataset.id)));
  if (profile) renderProfile(f, token);
}
// The route sign: its number, its two ends, its length.
function signHTML(f, name) {
  const L = lines.line(f), n = lines.title(f), h = lines.times(f);
  const [a, b] = [L.stops[0].name, L.stops.at(-1).name];
  return `<header class="sign" style="--r:${routeColor(f.properties.id)}">${headTop(name)}
    <div class="sign-main"><span class="sign-no" aria-label="${esc(t('route.n', { n: f.properties.id }))}">${f.properties.id}</span>
      ${n.a ? `<h2 class="sign-ends"><span>${esc(a)}</span><span>${esc(b)}</span></h2>` : `<h2>${esc(n.text)}</h2>`}</div>
    <p class="sign-sub"><b>${fmtMin(h.train)}</b> ${ico('train')} <span>${fmtKm(f.properties.km)}</span>${n.sub ? `<span>${esc(n.sub)}</span>` : ''}${n.a ? '' : `<span>${esc(a)} – ${esc(b)}</span>`}</p></header>`;
}
// The numbered routes that stop at a place, as rows of the departures board.
function servedHTML(f) {
  const p = f.properties;
  if (!['city', 'town', 'station'].includes(p.category)) return '';
  const ids = lines.linksAt(placeKey(p.category === 'station' ? p.city : p.name)).filter((id) => p.category !== 'station' || (p.serves ?? '').split(' · ').includes(byId.get(id).properties.name));
  return ids.length ? `<section class="block"><h3>${t('nav.routes')}</h3>${lines.board(ids.map((id) => byId.get(id)))}</section>` : '';
}
// Tapping a stop takes the map there; the page stays open on the route.
function wireStops(el, f) {
  const L = lines.line(f);
  el.querySelectorAll('[data-stop]').forEach((b) => (b.onclick = () => {
    const s = L.stops[b.dataset.stop], li = b.closest('.stop');
    const open = li.classList.contains('here');
    el.querySelectorAll('.stop.here').forEach((x) => {
      x.classList.remove('here');
      x.querySelector('.s-open').hidden = true;
    });
    if (open) return;
    li.classList.add('here');
    const id = s.place ?? s.station;
    if (id != null) {
      const more = li.querySelector('.s-open');
      more.innerHTML = `<button class="text-btn" data-item="${id}">${esc(t('stops.open', { name: s.name }))}</button>`;
      more.hidden = false;
    }
    stopFly();
    map.flyTo({ center: s.pt, zoom: 12.3, pitch: state.terrain ? 45 : 0, padding: pad(), ...MOVE, duration: 1600 });
  }));
  el.querySelectorAll('[data-river]').forEach((b) => (b.onclick = () => select(Number(b.dataset.river))));
  el.querySelector('[data-bridge3d]')?.addEventListener('click', () => openCap3d('viaduct'));
}

// ---------------------------------------------------------------------------
// Elevation profile (decodes Terrarium tiles directly so it works at any zoom)
// ---------------------------------------------------------------------------
let design41 = null;
const tileCache = new Map();
function demTile(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (!tileCache.has(key)) {
    tileCache.set(key, new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const { data } = ctx.getImageData(0, 0, 256, 256);
        repairPixels(key, data);
        resolve(data);
      };
      img.onerror = () => resolve(null);
      img.src = `${DEM_URL}${key}.png`;
    }));
  }
  return tileCache.get(key);
}
// Height of the ground at one point in metres, or null.
async function groundAt(p) {
  const [fx, fy] = tileXY(p, 14), tx = Math.floor(fx), ty = Math.floor(fy);
  const data = await demTile(14, tx, ty);
  const i = (Math.floor((fy - ty) * 256) * 256 + Math.floor((fx - tx) * 256)) * 4;
  return data && data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768;
}
function tileXY([lon, lat], z) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(rad(lat)) + 1 / Math.cos(rad(lat))) / Math.PI) / 2) * n;
  return [x, y];
}
async function sampleElevations(f) {
  const coords = f.geometry.coordinates;
  const cum = f._cum;
  const total = cum.at(-1);
  const n = clamp(Math.round(total * 5), 40, 180);
  const pts = Array.from({ length: n + 1 }, (_, i) => ({ d: (total * i) / n, p: along(coords, cum, (total * i) / n) }));
  let z = 12;
  for (; z > 8; z--) {
    const set = new Set(pts.map(({ p }) => tileXY(p, z).map(Math.floor).join('/')));
    if (set.size <= 14) break;
  }
  const out = await Promise.all(pts.map(async ({ d, p }) => {
    const [fx, fy] = tileXY(p, z);
    const tx = Math.floor(fx), ty = Math.floor(fy);
    const data = await demTile(z, tx, ty);
    if (!data) return { d, e: null, p };
    const px = clamp(Math.floor((fx - tx) * 256), 0, 255), py = clamp(Math.floor((fy - ty) * 256), 0, 255);
    const i = (py * 256 + px) * 4;
    return { d, e: data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768, p };
  }));
  return out.filter((s) => s.e != null);
}

async function renderProfile(f, token) {
  const box = $('#profile');
  let s;
  try {
    s = await sampleElevations(f);
  } catch {
    s = [];
  }
  if (token !== selectToken || !box) return;
  if (s.length < 5) {
    box.querySelector('.loading').textContent = t('prof.unavailable');
    return;
  }
  const color = colorOf(f.properties);
  const elev = s.map((v) => Math.max(0, v.e));
  // A route with one long low tunnel (numbers.base): the line shows how high the track lies, and in grey behind it the mountain it goes under.
  // The same for a route through a low valley (numbers.valley), only without a tunnel.
  if (f.properties.base || f.properties.valley) await numbersReady;
  if (token !== selectToken || !box.isConnected) return;
  const valley = numbers?.valley?.[f.properties.id], base = numbers?.base?.[f.properties.id] ?? valley;
  const railAt = (d) => { const i = Math.min(base.rail.length - 2, Math.floor(d / 0.2)); return base.rail[i] + (base.rail[i + 1] - base.rail[i]) * Math.min(1, (d - i * 0.2) / 0.2); };
  const sm = base ? s.map((v) => railAt(v.d)) : elev.map((_, i) => (elev[Math.max(0, i - 1)] + elev[i] + elev[Math.min(elev.length - 1, i + 1)]) / 3);
  const maxE = Math.max(...sm);
  const minE = Math.min(...sm);
  let climb = 0, descent = 0, grade = 0;
  for (let i = 1; i < sm.length; i++) {
    const dz = sm[i] - sm[i - 1];
    if (dz > 0) climb += dz;
    else descent -= dz;
  }
  const win = Math.max(1, Math.ceil(0.4 / (s[1].d - s[0].d))); // ~400 m windows
  for (let i = win; i < sm.length; i++) {
    const run = (s[i].d - s[i - win].d) * 1000;
    if (run > 0) grade = Math.max(grade, Math.abs(sm[i] - sm[i - win]) / run);
  }
  const water = s.filter((v) => v.e <= 0).length / s.length > 0.08;
  const W = 320, H = 96, top = 8, bottom = 18;
  const total = s.at(-1).d;
  const yMax = Math.max(50, (base ? Math.max(...elev) : maxE) * 1.1);
  const X = (d) => (d / total) * W;
  const Y = (e) => top + (1 - e / yMax) * (H - top - bottom);
  const line = sm.map((e, i) => `${i ? 'L' : 'M'}${X(s[i].d).toFixed(1)},${Y(e).toFixed(1)}`).join('');
  const peakI = sm.indexOf(maxE);
  const hill = base ? `<path d="${elev.map((e, i) => `${i ? 'L' : 'M'}${X(s[i].d).toFixed(1)},${Y(e).toFixed(1)}`).join('')}L${W},${Y(0)}L0,${Y(0)}Z" fill="#CDD3DA"/>` : '';
  box.innerHTML = `
    <div class="block-head"><h3>${t('prof.title')}</h3><span>${esc(fmtKm(total))}${water ? ` · ${t('prof.water')}` : ''}</span></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" id="profSvg" role="img" aria-label="${t('prof.title')}, ${t('prof.highest')} ${fmtM(maxE)}">
      <defs><linearGradient id="pg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity=".04"/></linearGradient></defs>
      <line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="#D9DEE3" stroke-width="1"/>
      ${hill}<path d="${line}L${W},${Y(0)}L0,${Y(0)}Z" fill="url(#pg)"/>
      <path d="${line}" fill="none" stroke="${color}" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
      <circle cx="${X(s[peakI].d)}" cy="${Y(maxE)}" r="2.8" fill="#14171C"/>
      <line id="profCursor" x1="0" x2="0" y1="${top}" y2="${Y(0)}" stroke="#14171C" stroke-width="1" vector-effect="non-scaling-stroke" opacity="0"/>
      <text x="2" y="${H - 4}" fill="#5B636E" font-size="9">${t('prof.start')}</text>
      <text x="${W - 2}" y="${H - 4}" fill="#5B636E" font-size="9" text-anchor="end">${t('prof.end')}</text>
    </svg>
    <div class="profile-stats">
      <span>${t('prof.highest')} <b>${fmtM(maxE)}</b></span>
      <span>${t('prof.climb')} <b>${fmtM(climb)}</b></span>
      <span>${t('prof.steepest')} <b>${base ? (grade * 100).toLocaleString(locale(), { maximumFractionDigits: 1 }) : (grade * 100).toFixed(0)}%</b></span>
    </div>
    <p class="note" style="margin:8px 0 0">${valley ? t('prof.noteValley') : base ? t(base.more ? 'prof.noteBase2' : 'prof.noteBase') : f.properties.tunnel ? t('prof.noteTunnel', { tunnel: esc(t('tunnel.phrase', { name: tunnelName(f.properties.tunnel) })) }) : t('prof.note')}</p>
    <div class="profile-stats" id="profRead" style="margin-top:4px;min-height:16px"><span>${minE < 5 ? t('prof.nearSea') : t('prof.lowest', { m: fmtM(minE) })} · ${t('prof.descent', { m: fmtM(descent) })}</span></div>`;

  // Route 41's mountain stretch has a designed line: its bridges and tunnels come from the design, not the estimate.
  if (f.properties.id === 41) design41 ??= await getJSON('data/route41-design.json').catch(() => null);
  if (token !== selectToken || !box.isConnected) return; // the card was closed meanwhile
  box.insertAdjacentHTML('afterend', engineeringHTML(f, s, sm));
  if (lines.isRail(f)) lines.addStructures(f, $('#detail'));

  // Scrub the profile to see where you are on the map.
  const svg = box.querySelector('#profSvg');
  const cursor = box.querySelector('#profCursor');
  const read = box.querySelector('#profRead');
  const onMove = (ev) => {
    const r = svg.getBoundingClientRect();
    const frac = clamp((ev.clientX - r.left) / r.width, 0, 1);
    const i = Math.round(frac * (s.length - 1));
    cursor.setAttribute('x1', X(s[i].d));
    cursor.setAttribute('x2', X(s[i].d));
    cursor.setAttribute('opacity', 0.8);
    read.innerHTML = `<span>${t('prof.read', { km: `<b>${fmtKm(s[i].d)}</b>`, m: `<b>${fmtM(sm[i])}</b>` })}</span>`;
    if (!profileMarker) {
      const dot = document.createElement('div');
      dot.style.cssText = 'width:14px;height:14px;border-radius:50%;background:#fff;border:4px solid #14171C;box-shadow:0 0 0 2px #fff';
      profileMarker = new maplibregl.Marker({ element: dot });
    }
    profileMarker.setLngLat(s[i].p).addTo(map);
  };
  // Mouse: hover to read. Finger: press and drag along the graph; the reading stays where you lift off.
  svg.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    onMove(e);
  });
  svg.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || svg.hasPointerCapture(e.pointerId)) onMove(e);
  });
  svg.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    cursor.setAttribute('opacity', 0);
    profileMarker?.remove();
  });
}

// ---------------------------------------------------------------------------
// Fly along a route
// ---------------------------------------------------------------------------
let flying = false;
let flyRaf = 0;
function stopFly() {
  if (typeof stopCap3dRide === 'function') stopCap3dRide();
  if (!flying) return;
  flying = false;
  cancelAnimationFrame(flyRaf);
  tunnel3d?.close();
  tunnelOverlay(false);
  map.off('moveend', flyStart);
  $('#flyBar').hidden = true;
  document.body.classList.remove('riding');
  lines?.follow(null, null);
  returnPhoto();
}
let flyStart = () => {};
// The inside of a tunnel (tunnel3d.js) on its own canvas over the map, with a button to switch between the train
// and the view from its cab.
let tunnel3d = null;
function openTunnel(sec) {
  tunnel3d?.close();
  const box = document.createElement('div');
  box.className = 'tunnel-3d';
  box.style.left = `${PHONE.matches ? 0 : leftCover()}px`;
  box.innerHTML = `<button type="button" class="btn tunnel-view">${ico('train')} <span>${t('tun.cab')}</span></button>`;
  document.querySelector('#map').append(box);
  const me = {
    ride: null, failed: false, seconds: clamp(11 + sec.km * 1.4, 14, 26),
    sync() {
      if (me.cab === me.ride.cab) return;
      me.cab = me.ride.cab;
      box.querySelector('span').textContent = t(me.cab ? 'tun.out' : 'tun.cab');
    },
    show(on) {
      if (me.on === on) return;
      me.on = on;
      box.classList.toggle('on', on);
      document.body.classList.toggle('in-tunnel', on);
    },
    close() {
      me.show(false);
      me.failed = true;
      if (tunnel3d === me) tunnel3d = null;
      const r = me.ride;
      me.ride = null;
      setTimeout(() => (r?.dispose(), box.remove()), 450); // after the fade
    },
  };
  const b = box.querySelector('button');
  b.onclick = () => {
    if (!me.ride) return;
    me.ride.setView(me.ride.cab ? 'out' : 'cab');
  };
  import('./tunnel3d.js?v=20261231a')
    .then((m) => m.tunnelRide(box, { km: sec.km, phone: PHONE.matches }))
    .then((r) => (me.failed ? r.dispose() : (me.ride = r)))
    .catch((e) => ((me.failed = true), console.warn('3D tunnel not loaded:', e)));
  return (tunnel3d = me);
}
// ---------------------------------------------------------------------------
// Walking inside a 3D place (walk3d.js), at eye height, over the whole screen. It is a step in the history, so Back
// closes it. Ways in: the place's page, the 3D experience page, and tapping the ground of a place up close.
// ---------------------------------------------------------------------------
let walk = null; // what is on screen
let walkGo = null; // where the last walk was asked for: { type, start: [u, v, direction] | null }
const walkable = (id) => MODEL_PLACES.find((m) => m.walk && (m.item ?? m.place) === id);
function startWalk(type, start = null, { stay = false } = {}) { // stay: closing it comes back to the page it was opened from
  modelPlaces ??= plan && dev ? resolveModelPlaces() : null;
  const place = modelPlaces?.find((p) => p.type === type);
  if (!place) return;
  walkGo = { type, start };
  walkPop?.remove();
  orbit3D.turn = (orbit3D.turn ?? 0) + 1; // a flight still waiting for its height stays put
  if (!stay && state.selected !== place.item.properties.id) select(place.item.properties.id, { move: false });
  go({ page: state.page, sel: state.selected, ov: 'walk' }, { move: false });
}
// Tapped the ground of a place, close enough to see its streets: offer to stand there.
let walkPop = null;
function offerWalk(e) {
  walkPop?.remove();
  if (!state.terrain || map.getZoom() < 16 || !modelPlaces) return false;
  for (const p of modelPlaces) {
    if (!p.walk || !window.__m3dSites?.some((s) => s.type === p.type && s.state === 'ready')) continue;
    const b = (p.brg * Math.PI) / 180, x = (e.lngLat.lng - p.center[0]) * 111320 * Math.cos((p.center[1] * Math.PI) / 180), y = (e.lngLat.lat - p.center[1]) * 110540;
    const u = x * Math.sin(b) + y * Math.cos(b), v = -x * Math.cos(b) + y * Math.sin(b);
    if (u < p.walk[0] || v < p.walk[1] || u > p.walk[2] || v > p.walk[3]) continue;
    const btn = document.createElement('button');
    btn.className = 'btn primary';
    btn.innerHTML = `${ico('walk')} ${t('walk.here')}`;
    btn.onclick = () => startWalk(p.type, [u, v, ((p.brg - map.getBearing()) * Math.PI) / 180]);
    walkPop = new maplibregl.Popup({ closeButton: false, offset: 10, className: 'walk-pop', maxWidth: 'none' }).setLngLat(e.lngLat).setDOMContent(btn).addTo(map);
    return true;
  }
  return false;
}
function openWalkScreen() {
  if (walk) return;
  const { type } = walkGo, place = modelPlaces.find((p) => p.type === type), focus = document.activeElement;
  const box = document.createElement('div');
  box.className = 'walk';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', `${t('walk.here')}: ${t(`exp.${type}`)}`);
  box.innerHTML = `<div class="walk-wait"><img src="${picFile(type, 480)}" alt=""><p role="status">${t('walk.wait')}</p></div>
    <div class="walk-top"><div class="walk-name"><b>${esc(t(`exp.${type}`))}</b><small>${t('walk.note')}</small></div><button class="round-btn" data-x aria-label="${t('tour.close')}" title="${t('tour.close')}">${ICONS.close}</button></div>
    <p class="walk-hint" hidden>${t(matchMedia('(pointer: coarse)').matches ? 'walk.touch' : 'walk.keys')}</p>
    <button class="walk-map" aria-label="${t('walk.map')}" title="${t('walk.map')}" hidden><canvas></canvas><i></i></button>`;
  document.body.append(box);
  const others = [...document.body.children].filter((c) => c !== box && !c.inert && c.tagName !== 'SCRIPT');
  for (const c of others) c.inert = true;
  box.querySelector('[data-x]').onclick = () => closeOverlay();
  box.querySelector('[data-x]').focus({ preventScroll: true });
  const me = (walk = {
    view: null, gone: false, tries: 0,
    close() {
      if (me.gone) return;
      me.gone = true;
      if (walk === me) walk = null;
      clearTimeout(me.hint);
      clearInterval(me.nap);
      delete map.triggerRepaint; // the map wakes up
      map.triggerRepaint();
      for (const c of others) c.inert = false;
      box.classList.add('off');
      const v = me.view;
      me.view = null;
      setTimeout(() => (v?.dispose(), box.remove(), map.triggerRepaint()), 260); // after the fade
      if (focus?.isConnected) focus.focus({ preventScroll: true });
    },
  });
  const fail = (e) => {
    console.warn('Walk not opened:', e);
    if (!me.gone) (box.classList.remove('on'), (box.querySelector('.walk-wait p').textContent = t('walk.fail')));
  };
  const load = (start) => import('./walk3d.js?v=20261231a')
    .then((m) => m.openWalk(box, { place, rail: type === 'town' ? modelPlaces.find((p) => p.id === '-town') : null, start, phone: PHONE.matches, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches }))
    .then((v) => {
      if (me.gone) return v.dispose();
      me.view = v;
      v.canvas.setAttribute('role', 'img');
      v.canvas.setAttribute('aria-label', `${t(`exp.${type}`)}. ${t('walk.keys')}`);
      box.classList.add('on');
      // The phone took the graphics memory back: build the place again where the visitor stands, twice at most.
      v.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (me.view !== v) return;
        me.view = null;
        box.classList.remove('on');
        const at = [v.me.u, v.me.v, v.me.yaw];
        setTimeout(() => (v.dispose(), me.gone || (me.tries++ < 2 ? load(at) : fail('graphics memory lost'))), 400);
      });
      // Once the map underneath has its pictures it stops drawing itself: all the work goes to the walk.
      const t0 = Date.now();
      clearInterval(me.nap);
      me.nap = setInterval(() => {
        if (!map.areTilesLoaded() && Date.now() - t0 < 6000) return;
        clearInterval(me.nap);
        map.triggerRepaint = () => {};
      }, 500);
      walkMap(box, v);
      const hint = box.querySelector('.walk-hint');
      hint.hidden = me.tries > 0;
      const away = () => (clearTimeout(me.hint), hint.classList.add('off'));
      me.hint = setTimeout(away, 9000);
      v.canvas.addEventListener('pointerup', () => setTimeout(away, 1200), { once: true });
    })
    .catch(fail);
  load(walkGo.start);
  // Under the walk the map moves to the place, so that is where Close leaves you.
  const view = modelView(place.item);
  if (view) groundAt(view.center).catch(() => null).then((h) => {
    if (me.gone) return;
    if (!state.terrain) toggleTerrain();
    if (PHONE.matches) setSheet('peek');
    if (!walkGo.start) map.jumpTo({ center: view.center, zoom: view.zoom, bearing: view.bearing, pitch: view.pitch, ...(h != null ? { elevation: h } : {}) });
  });
}
// The small plan of the place in the corner: where you are, which way you look; tap it to stand somewhere else.
function walkMap(box, v) {
  const btn = box.querySelector('.walk-map'), c = btn.querySelector('canvas'), dot = btn.querySelector('i'), W = v.whole, [u0, v0, u1, v1] = v.bounds;
  const most = PHONE.matches ? 118 : 190, k = most / Math.max(W.width, W.height), w = Math.round(W.width * k), h = Math.round(W.height * k), d = Math.min(2, devicePixelRatio || 1);
  c.width = w * d; c.height = h * d;
  btn.style.width = `${w}px`; btn.style.height = `${h}px`;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(W, 0, 0, c.width, c.height);
  btn.hidden = false;
  const mark = (m) => (dot.style.transform = `translate(${((m.u - u0) / (u1 - u0)) * w}px, ${((v1 - m.v) / (v1 - v0)) * h}px) rotate(${90 - (m.yaw * 180) / Math.PI}deg)`);
  mark(v.me);
  v.onTick(mark);
  btn.onclick = (e) => {
    if (!e.detail) return; // a key press has no place on the plan
    const r = c.getBoundingClientRect();
    v.goTo(u0 + ((e.clientX - r.left) / r.width) * (u1 - u0), v1 - ((e.clientY - r.top) / r.height) * (v1 - v0), { exact: true });
  };
}

// ---------------------------------------------------------------------------
// The rides by car (road3d.js) along routes 30 and 31, on 31 also on the train, over the whole screen. A step in the history, so Back closes it.
// `km`: start at the nearest place we have to that km of the line. While it is open `road.km` tells where we are, and the page gets the event
// 'ride-far' ({ route, km, way }) when somebody has zoomed out as far as it goes.
// ---------------------------------------------------------------------------
let road = null; // what is on screen
function openRoadScreen({ way = null, km = null } = {}) {
  if (road) return;
  const sel = here().sel, route = ROAD_RIDES[sel] ? sel : 30, f = byId.get(route), title = t(ROAD_RIDES[route]), ways = RIDE_BOTH[route] ?? ['car'];
  let now = ways.includes(way) ? way : ways[0], W = RIDE_WAYS[now];
  // The trip bar: the next place, the minutes to it at the plan's mean speed, and where we are on the line.
  const L = RIDE_BOTH[route] ? lines.line(f) : null, pauseBtn = '<button class="road-round" data-pause><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg></button>';
  const focus = document.activeElement, box = document.createElement('div'), $$ = (s) => box.querySelector(s);
  box.className = 'road-ride';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', title);
  box.innerHTML = `<div class="road-shade"></div>
    <header><div><b>${title}</b><p aria-live="polite" data-place></p>${ways.length > 1 ? `<div class="road-ways" role="group">${ways.map((k) => `<button data-way="${k}" aria-pressed="${k === now}">${t(RIDE_WAYS[k].word)}</button>`).join('')}</div>` : ''}</div><button class="round-btn" data-x aria-label="${t('tour.close')}" title="${t('tour.close')}">${ICONS.close}</button></header>
    <footer><div class="road-acts">${L ? '' : pauseBtn}<button class="road-pill" data-seat>${t(W.seat)}</button><div class="road-zoom"><button class="road-round" data-zoom="0.72" aria-label="${t('road.nearer')}" title="${t('road.nearer')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button><button class="road-round" data-zoom="1.39" aria-label="${t('road.farther')}" title="${t('road.farther')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button></div></div>
      ${L ? `<div class="road-trip" style="--r:${routeColor(route)};--r-sat:${routeColor(route, true)}"><div class="ride-top"><span class="no">${route}</span><div class="ride-text"><b data-next></b><small data-in></small></div>${pauseBtn}</div>
        <div class="ride-track"><i class="done"></i>${L.stops.map((s) => `<i class="tick" style="left:${((s.d / L.total) * 100).toFixed(1)}%"></i>`).join('')}<span class="run"><i class="dot"></i></span></div></div>` : '<div class="road-bar"><i></i></div>'}<p>${t('road.note')}<small>© OpenStreetMap contributors, terrain Mapzen</small></p></footer>
    <div class="road-cover wait"><p role="status">${t('road.wait')}</p></div>
    <div class="road-cover end" hidden><div><p role="status"></p><button data-again>${t('road.again')}</button></div></div>`;
  document.body.append(box);
  const others = [...document.body.children].filter((c) => c !== box && !c.inert && c.tagName !== 'SCRIPT');
  for (const c of others) c.inert = true;
  const wait = $$('.wait'), end = $$('.end'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let was = null, still = 0;
  const trip = (km) => { // `km` along the plan's line; at a soft cut the dot glides to the next place
    const d = clamp(L.flip((km * L.total) / f.properties.km), 0, L.total), now = performance.now(), far = was !== null && Math.abs(d - was) > 0.5;
    if (!far && now < still) return;
    was = d;
    still = now + (far && !calm ? 1500 : 200);
    const next = L.stops.find((s) => s.d > d) ?? L.stops.at(-1), put = (s, x) => { const o = $$(s); if (o.textContent !== x) o.textContent = x; };
    $$('.ride-track').classList.toggle('glide', far && !calm);
    $$('.ride-track .run').style.transform = `translateX(${(d / L.total) * 100}%)`;
    $$('.ride-track .done').style.transform = `scaleX(${d / L.total})`;
    put('[data-next]', t(next === L.stops.at(-1) ? 'ride.last' : 'ride.next', { name: next.name }));
    put('[data-in]', t(W.in, { time: fmtMin(((next.d - d) / L.total) * (f.properties.km / ENG.rail[W.speed])) }));
  };
  const me = (road = {
    ride: null, gone: false, route,
    get km() { return me.ride?.km ?? null; }, get way() { return now; },
    close() {
      if (me.gone) return;
      me.gone = true;
      if (road === me) road = null;
      clearInterval(me.nap);
      delete map.triggerRepaint; // the map wakes up
      map.triggerRepaint();
      for (const c of others) c.inert = false;
      box.classList.add('off');
      const r = me.ride;
      me.ride = null;
      r?.pause();
      setTimeout(() => (r?.dispose(), box.remove(), map.triggerRepaint()), 260); // after the fade
      if (focus?.isConnected) focus.focus({ preventScroll: true });
    },
  });
  const buttons = () => {
    const going = !!me.ride?.going;
    $$('[data-pause] path').setAttribute('d', going ? 'M8 5v14M16 5v14' : 'M8 5l11 7-11 7z');
    $$('[data-pause]').setAttribute('aria-label', t(going ? 'road.pause' : 'road.play'));
    for (const b of box.querySelectorAll('[data-pause], [data-seat], [data-zoom]')) b.disabled = !me.ride;
    $$('[data-seat]').textContent = t(me.ride?.inside ? W.behind : W.seat);
    for (const b of box.querySelectorAll('[data-way]')) b.setAttribute('aria-pressed', String(b.dataset.way === now));
  };
  const over = (key) => {
    if (me.gone) return;
    $$('.end p').textContent = t(key);
    wait.hidden = true;
    end.hidden = false;
    buttons();
    $$('[data-again]').focus({ preventScroll: true });
  };
  // Not opened, or the phone took the graphics memory back: say so, "again" tries once more.
  const fail = (e) => {
    console.warn('Road ride not opened:', e);
    if (me.gone) return;
    me.ride?.dispose();
    me.ride = null;
    box.querySelectorAll('canvas').forEach((c) => (c.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(), c.remove()));
    over(navigator.onLine ? 'road.bad' : 'street.bad'); // no internet, or the graphics stopped
  };
  const load = () => {
    wait.hidden = false;
    end.hidden = true;
    wait.classList.remove('done');
    import('./road3d.js?v=20261231a')
      .then((m) => m.openRoad(box, {
        route, train: now === 'train', km, phone: PHONE.matches, calm,
        onTime: (a, b) => L || ($$('.road-bar i').style.width = `${(a / b) * 100}%`),
        onWay: (km) => L && !me.gone && trip(km),
        onPlace: (k) => ($$('[data-place]').textContent = t(`road.${k}`)),
        onEnd: () => over('road.end'),
        onFar: (x) => dispatchEvent(new CustomEvent('ride-far', { detail: { route, km: x.km, way: now } })),
        onLost: () => fail('graphics memory lost'),
      }))
      .then((r) => {
        if (me.gone) return r?.dispose();
        me.ride = r;
        if (r.train !== (now === 'train')) r.kind(now === 'train'); // changed while it was loading
        wait.classList.add('done');
        setTimeout(() => (wait.hidden = true), 500);
        if (!calm) r.play();
        buttons();
        if (document.activeElement === $$('[data-x]')) $$('[data-pause]').focus({ preventScroll: true }); // the space bar pauses
      })
      .catch(fail);
  };
  $$('[data-x]').onclick = () => closeOverlay();
  $$('[data-pause]').onclick = () => {
    if (!me.ride) return;
    if (me.ride.going) me.ride.pause();
    else (end.hidden = true, me.ride.play());
    buttons();
  };
  $$('[data-seat]').onclick = () => me.ride && (me.ride.view(), buttons());
  for (const b of box.querySelectorAll('[data-zoom]')) b.onclick = () => me.ride?.zoom(+b.dataset.zoom);
  // Changing over: the ride goes on at the same place, and the bar counts the minutes of the other one.
  for (const b of box.querySelectorAll('[data-way]')) b.onclick = () => {
    if (b.dataset.way === now) return;
    now = b.dataset.way;
    W = RIDE_WAYS[now];
    was = null;
    still = 0;
    buttons();
    me.ride?.kind(now === 'train');
  };
  $$('[data-again]').onclick = () => {
    if (!me.ride) return load();
    end.hidden = true;
    me.ride.play();
    buttons();
    $$('[data-pause]').focus({ preventScroll: true });
  };
  buttons();
  $$('[data-x]').focus({ preventScroll: true });
  window.__road = me; // for the checks in tools/look
  load();
  // The map underneath rests: all the work goes to the ride.
  const t0 = Date.now();
  me.nap = setInterval(() => {
    if (!map.areTilesLoaded() && Date.now() - t0 < 6000) return;
    clearInterval(me.nap);
    map.triggerRepaint = () => {};
  }, 500);
}

// ---------------------------------------------------------------------------
// "How it reaches and leaves your home": the cut-open street (street-page.js), under the app's own bar. Each service is a
// step in the history ('street', 'street:water') with its own address; X and Esc go back to the map in one go.
// Ways in: the card on top of Development and the button on every drinking water and wastewater plant ([data-street]).
// ---------------------------------------------------------------------------
let street = null; // what is on screen
const STREET = ['water', 'dirty', 'rain', 'power', 'names', 'lights', 'gas', 'trash', 'net', 'fire', 'bus', 'shelter'];
const isStreet = (ov) => /^street(:|$)/.test(ov ?? '');
const STREET_OF = { waterPlant: 'water', sewagePlant: 'dirty' }; // which service a plant opens
const openStreet = (service) => go({ page: state.page, sel: state.selected, ov: service ? `street:${service}` : 'street' }, { move: false });
const streetCard = () => `<button class="street-card" data-street="all">${pic('street', true)}<span><b>${t('street.title')}</b><small>${t('street.note')}</small></span>${ICONS.chev}</button>`;
const streetBtn = (p) => (STREET_OF[p.kind] ? `<button class="btn street-btn" data-street="${STREET_OF[p.kind]}">${ico('home')} ${t(`street.${STREET_OF[p.kind]}`)}</button>` : '');
function openStreetScreen(service) {
  if (street) return street.show(service);
  const focus = document.activeElement, box = document.createElement('div');
  box.className = 'street';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', t('street.title'));
  box.innerHTML = `<button class="round-btn" data-x aria-label="${t('tour.close')}" title="${t('tour.close')}">${ICONS.close}</button>`;
  document.body.append(box);
  // The bar on top stays in use: name, language, share.
  const others = [...document.body.children].filter((c) => c !== box && !c.inert && !c.matches('.topbar, .toast, script'));
  for (const c of others) c.inert = true;
  const me = (street = {
    page: null, service, gone: false,
    show: (s) => ((me.service = s), me.page?.show(s)),
    again() {
      box.setAttribute('aria-label', t('street.title'));
      box.querySelector('[data-x]').title = t('tour.close');
      box.querySelector('[data-x]').setAttribute('aria-label', t('tour.close'));
      me.page?.again();
    },
    close() {
      if (me.gone) return;
      me.gone = true;
      if (street === me) street = null;
      clearInterval(me.nap);
      delete map.triggerRepaint; // the map wakes up
      map.triggerRepaint();
      for (const c of others) c.inert = false;
      box.classList.add('off');
      me.page?.stop();
      setTimeout(() => box.remove(), 260); // after the fade
      if (focus?.isConnected) focus.focus({ preventScroll: true });
    },
  });
  box.querySelector('[data-x]').onclick = () => closeOverlay();
  if (focus && focus !== document.body) box.querySelector('[data-x]').focus({ preventScroll: true }); // not for a link: a ring around the X would be all one sees
  streetFile().then((m) => {
    if (me.gone) return;
    me.page = m.openStreet(box, { phone: PHONE, lang: getLang, pick: openStreet, all: () => (here().list ? history.back() : go({ page: state.page, sel: state.selected, ov: 'street' }, { move: false, replace: true })) });
    me.page.show(me.service);
  }).catch((e) => (console.warn('Street not opened:', e), me.gone || (toast(t('street.bad')), closeOverlay())));
  // The map underneath rests, once it has its pictures and stands still.
  const t0 = Date.now();
  me.nap = setInterval(() => {
    if ((!map.areTilesLoaded() || map.isMoving()) && Date.now() - t0 < 6000) return;
    clearInterval(me.nap);
    map.triggerRepaint = () => {};
  }, 500);
}

// `sec`: ride only one stretch of the route (a tunnel), from a little before it to a little after it.
function flyAlong(route, sec) {
  stopFly();
  if (!sec && RIDE_BOTH[route.properties?.id]) return go({ page: state.page, sel: route.properties.id, ov: 'road' }, { move: false }); // the real ride
  const inside = sec ? openTunnel(sec) : null; // the 3D tunnel gets ready while we fly to its entrance
  const f = lines.track(route);
  const L = lines.isRail(route) ? lines.line(route) : null;
  const coords = f.geometry.coordinates;
  const cum = f._cum;
  const total = cum.at(-1);
  // Low and close, to enjoy the scenery; long routes are capped at about 90 s.
  const start = sec ? Math.max(0, sec.from - 1.5) : 0;
  const end = sec ? Math.min(total, sec.to + 1.5) : total;
  const span = end - start;
  // A tunnel ride: over the ground to the entrance, through the tunnel in 3D, and out on the other side.
  const TIN = 4500, TOUT = 4000, tunnelMs = sec ? inside.seconds * 1000 : 0;
  const dur = sec ? TIN + tunnelMs + TOUT : clamp(total * 420, 12000, 90000);
  const whereIn = (ms) => {
    if (ms < TIN) return start + (sec.from - start) * (ms / TIN);
    if (ms < TIN + tunnelMs) return sec.from + (sec.to - sec.from) * ((ms - TIN) / tunnelMs);
    return sec.to + (end - sec.to) * Math.min(1, (ms - TIN - tunnelMs) / TOUT);
  };
  let held = 0, lastTs = 0, exitReady = false;
  const zoom = span < 12 ? 15 : span < 40 ? 14.2 : 13.6;
  // Tunnel stretches (from the Engineering card's terrain analysis): a label shows while passing over them.
  const tunnels = sec ? [[sec.from, sec.to]] : (f._secs?.tunnel ?? []).map((run) => [projectOn(f, run[0]).d, projectOn(f, run.at(-1)).d].sort((a, b) => a - b)).filter(([a, b]) => b - a > 0.3);
  const tName = f.properties.tunnel ? tunnelName(f.properties.tunnel) : displayName(f.properties);
  const tunnelText = (km, i) => sec?.label ?? t('tunnel.inside', { name: i > 0 && f.properties.base ? displayName(f.properties) : tName, km: fmtKm(km) }); // the name belongs to the first long tunnel
  const look = Math.max(1, span * 0.05);
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  let brg = bearing(along(coords, cum, start), along(coords, cum, start + look));
  flying = true;
  if (!state.terrain) toggleTerrain();
  // The display on board: what comes next, and how far along the line we are.
  $('#rideNo').hidden = !L;
  $('#rideNo').textContent = f.properties.id ?? '';
  $('#flyBar').style.setProperty('--r', L ? routeColor(f.properties.id) : '');
  $('#flyBar').style.setProperty('--r-sat', L ? routeColor(f.properties.id, true) : '');
  $('#flyLabel').textContent = displayName(f.properties);
  $('#rideSub').textContent = '';
  $('#rideTrack').innerHTML = `<i class="done"></i>${(L?.stops ?? [{ d: 0 }, { d: total }]).map((s) => `<i class="tick" style="left:${((s.d / total) * 100).toFixed(1)}%"></i>`).join('')}<i class="dot"></i>`;
  $('#flyBar').hidden = false;
  document.body.classList.add('riding');
  lendPhoto();
  let shown = -1, lastBoard = 0;
  const board = (d, ts) => {
    if (ts - lastBoard < 120) return;
    lastBoard = ts;
    $('#rideTrack .done').style.width = $('#rideTrack .dot').style.left = `${((d / total) * 100).toFixed(2)}%`;
    if (!L) return;
    const at = lines.follow(route, d);
    const k = Math.min(L.stops.length - 1, L.stops.findIndex((s) => s.d > d));
    const next = L.stops[k < 0 ? L.stops.length - 1 : k];
    $('#rideSub').textContent = t('ride.in', { time: fmtMin(((next.d - d) / total) * (f.properties.km / ENG.rail.train)) });
    if (k === shown) return;
    shown = k;
    $('#flyLabel').textContent = t(next === L.stops.at(-1) ? 'ride.last' : 'ride.next', { name: next.name });
    if (at && !PHONE.matches) $('#panelBody').scrollTo({ top: $('#stops').offsetTop + at.y - 220, behavior: 'smooth' });
  };
  let t0 = null;
  const step = (ts) => {
    if (!flying) return;
    t0 ??= ts;
    // At the entrance, wait up to 6 s for the 3D tunnel; after that the ride goes over the mountain instead.
    if (sec && ts - t0 >= TIN && !inside.ride && !inside.failed && held < 6000) (held += ts - lastTs), (t0 += ts - lastTs);
    lastTs = ts;
    const t = Math.min(1, (ts - t0) / dur);
    const d = sec ? whereIn(ts - t0) : start + ease(t) * span;
    if (sec && inside.ride) {
      const p = (ts - t0 - TIN) / tunnelMs;
      const on = p >= 0 && p < 1 && !inside.ride.lost;
      inside.show(on);
      if (on) {
        inside.ride.frame(p);
        board(d, ts);
        tunnelOverlay(true, `${sec.name} · ${fmtKm(d - sec.from)} / ${fmtKm(sec.km)}`);
        inside.sync();
        if (p > 0.5 && !exitReady) {
          exitReady = true; // the ground at the exit loads while we are still inside
          brg = bearing(along(coords, cum, sec.to), along(coords, cum, end));
          map.jumpTo({ center: along(coords, cum, sec.to), bearing: brg, pitch: 72, zoom });
        }
        flyRaf = requestAnimationFrame(step);
        return;
      }
    }
    const p = along(coords, cum, d);
    const target = bearing(p, along(coords, cum, Math.min(total, d + look)));
    const diff = ((target - brg + 540) % 360) - 180;
    brg = (brg + diff * 0.05 + 360) % 360;
    map.jumpTo({ center: p, bearing: brg, pitch: 72, zoom });
    board(d, ts);
    const inT = tunnels.find(([a, b]) => d >= a && d <= b);
    tunnelOverlay(!!inT, inT ? tunnelText(inT[1] - inT[0], tunnels.indexOf(inT)) : null);
    if (t < 1) flyRaf = requestAnimationFrame(step);
    else {
      stopFly();
      if (sec) fitFeats([stretch(route, sec.from, sec.to)], { maxZoom: 12, duration: 2000 });
      else fitFeature(route, { duration: 2000, whole: true });
    }
  };
  flyStart = () => {
    if (flying) flyRaf = requestAnimationFrame(step);
  };
  map.once('moveend', flyStart);
  map.easeTo({ center: along(coords, cum, start), zoom, pitch: 72, bearing: brg, padding: { top: 0, bottom: 0, left: leftCover(), right: 0 }, duration: 1800, essential: true });
}
$('#flyStop').onclick = stopFly;

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------
// Two routes on one track (5 on 45): in every total the shared km count once.
const ownKm = (f) => (f.properties.km ?? 0) - (f.properties.shared ?? 0);
function catTotals(features) {
  const t = Object.fromEntries(CAT_KEYS.map((k) => [k, { count: 0, km: 0 }]));
  for (const f of features) {
    t[f.properties.category].count++;
    t[f.properties.category].km += /Polygon/.test(f.geometry.type) ? 0 : ownKm(f); // a shore is not a length of river
  }
  return t;
}


function buildPanel() {
  $('#devKeepIco').innerHTML = ico('leaf');
  renderLayers();
  renderDevPanel();
  renderHazards();
  syncLayersPanel();

  watchPics($('#panel'));
  // One listener for everything that leads somewhere, wherever it is drawn.
  document.addEventListener('click', (e) => {
    const x = e.target.closest?.('[data-street],[data-pic],[data-tun],[data-ride],[data-nav],[data-back],[data-close],[data-share],[data-coll],[data-dept],[data-item],[data-line],.item[data-id],.line-row[data-id],[data-page]');
    if (!x) return;
    const d = x.dataset;
    if (d.street) openStreet(d.street === 'all' ? null : d.street);
    else if (d.pic) openPic(d.pic);
    else if (d.tun) openTun(d.tun);
    else if (d.ride) flyAlong(byId.get(Number(d.ride)));
    else if (d.nav || d.page) openPage(d.nav ?? d.page);
    else if ('back' in d) back();
    else if ('close' in d) goHome();
    else if ('share' in d) share(d.share);
    else if (d.coll) openPage(`coll:${d.coll}`);
    else if (d.dept) goDept(d.dept);
    else select(itemId(d.item ?? d.line ?? d.id));
  });
  // Point at a route in a list and it lights up on the map.
  $('#panel').addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const x = e.target.closest?.('.item[data-id],.line-row[data-id],[data-line]');
    const id = x ? itemId(x.dataset.line ?? x.dataset.id) : -1;
    if (typeof id === 'number') map.setFilter('hover-line', ['==', ['get', 'id'], id]);
  });
  $('#panel').addEventListener('pointerleave', () => map.setFilter('hover-line', ['==', ['get', 'id'], -1]));

  $('#brand').onclick = goHome;
  $('#btnShare').onclick = () => share();
  $('#localAlways').onchange = (e) => {
    state.localAlways = e.target.checked;
    applyFilters();
  };

  // Search: a drop-down on a computer, a screen of its own on a phone.
  const input = $('#search');
  const openSearch = () => (setOverlay('search', { push: true }), runSearch(input.value));
  $('#searchOpen').onclick = () => (openSearch(), input.focus());
  input.addEventListener('focus', () => !PHONE.matches && openSearch());
  input.addEventListener('input', () => runSearch(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeOverlay();
      input.blur();
    }
    if (e.key === 'Enter') $('#results button')?.click();
  });
  $('#searchClose').onclick = closeOverlay;
  document.addEventListener('pointerdown', (e) => !PHONE.matches && document.body.dataset.ov === 'search' && !$('#searchBox').contains(e.target) && closeOverlay());

  // Map layers
  $('#layersClose').onclick = closeOverlay;
  document.querySelectorAll('[data-base]').forEach((b) => b.tagName === 'BUTTON' && (b.onclick = () => {
    photoLent = false;
    setBase(b.dataset.base);
    try {
      localStorage.setItem('base', state.base);
    } catch {
      /* storage unavailable */
    }
  }));
  const flip = (id, fn) => {
    $(id).onclick = fn;
    $(id).onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), fn());
  };
  flip('#popToggle', togglePop);
  flip('#devKeep', () => {
    state.devKeep = !state.devKeep;
    applyDevFilters();
    syncLayersPanel();
  });
  $('#devToLayers').onclick = () => toggleOverlay('layers');
  $('#allLayers').onclick = () => {
    const optional = CAT_KEYS.filter((k) => !ESSENTIAL.includes(k));
    const anyOn = optional.some((k) => !state.hidden.has(k)) || state.rail;
    optional.forEach((k) => (anyOn ? state.hidden.add(k) : state.hidden.delete(k)));
    state.rail = !anyOn;
    applyFilters();
    renderLayers();
  };

  // Development
  $('#popHint').textContent = t('dev.popHint', { n: fmtPeople(popData.total) });
  document.querySelectorAll('.status-chips button').forEach((c) => (c.onclick = () => {
    const st = c.dataset.status;
    state.devStatus.has(st) ? state.devStatus.delete(st) : state.devStatus.add(st);
    if (!state.devStatus.size) state.devStatus.add(st === 'proposed' ? 'existing' : 'proposed');
    applyDevFilters();
    renderDevPanel();
  }));
  $('#devIntroMore').onclick = () => $('#devIntroWrap').classList.add('open');
  $('#allThemes').onclick = () => {
    if (state.devThemes.size) state.devThemes.clear();
    else Object.keys(DEV_THEMES).forEach((k) => state.devThemes.add(k));
    applyDevFilters();
    renderDevPanel();
  };

  // Computers: fold the page away or make it wider.
  $('#edgeTab').onclick = () => {
    if (panelResize.dragged) return (panelResize.dragged = false);
    setCollapsed(!state.collapsed);
  };
  panelResize();
  setCollapsed(false);
  wireSheet();

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (cap3d?.riding) return stopCap3dRide();
    if (flying) return stopFly();
    if (document.body.dataset.ov) return closeOverlay();
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
    if (state.page || state.selected != null) back();
  });
}

// Phones: the page is a sheet over the map with three heights. It follows the finger and settles on the nearest.
function wireSheet() {
  const sheet = $('#panel');
  const heights = () => {
    const room = window.innerHeight - TABBAR;
    return { peek: PEEK, half: room * 0.52, full: room - 60 };
  };
  // Scrolled, the page's text passes under the handle: it then lies on a plain strip.
  $('#panelBody').addEventListener('scroll', () => sheet.classList.toggle('scrolled', $('#panelBody').scrollTop > 4), { passive: true });
  $('#sheetHandle').onclick = () => setSheet(sheet.dataset.state === 'full' ? 'half' : 'full');
  let drag = null, swallow = false;
  sheet.addEventListener('pointerdown', (e) => {
    swallow = false;
    if (!PHONE.matches || !e.target.closest('.sheet-handle, .sign, .place-head, .page-head, .home-head')) return;
    // Once the page has been scrolled its head is ordinary content.
    if ($('#panelBody').scrollTop > 4 && !e.target.closest('.sheet-handle')) return;
    drag = { y: e.clientY, last: e.clientY, h: sheet.getBoundingClientRect().height, moved: false, id: e.pointerId };
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.last = e.clientY;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dy) > 8) {
      drag.moved = true;
      sheet.setPointerCapture(drag.id);
      sheet.style.transition = 'none';
    }
    if (drag.moved) sheet.style.height = `${clamp(drag.h - dy, 90, heights().full)}px`;
  });
  const end = () => {
    if (!drag) return;
    const { moved, h, y, last } = drag;
    drag = null;
    sheet.style.transition = '';
    sheet.style.height = '';
    if (!moved) return;
    swallow = true;
    setTimeout(() => (swallow = false), 350);
    const at = h - (last - y);
    setSheet(Object.entries(heights()).reduce((a, b) => (Math.abs(b[1] - at) < Math.abs(a[1] - at) ? b : a))[0]);
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
  sheet.addEventListener('click', (e) => {
    if (!swallow) return;
    swallow = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);
}

// Search and layers open over whatever is there. On phones each is a step of its own, so Back closes it.
function setOverlay(name, { push = false } = {}) {
  if (name === 'walk' && !walkGo) name = null; // nothing to go back into
  if (name === 'walk') openWalkScreen();
  else walk?.close();
  if (name === 'road') openRoadScreen();
  else road?.close();
  if (name === 'tour') openTourScreen();
  else tour?.close();
  if (isStreet(name)) openStreetScreen(name.split(':')[1] ?? null);
  else street?.close();
  if (push && PHONE.matches && here().ov !== name) {
    const cur = here();
    return go({ page: cur.page, sel: cur.sel, ov: name }, { move: false });
  }
  if (name) document.body.dataset.ov = name.split(':')[0];
  else delete document.body.dataset.ov;
  $('#layersPanel').hidden = name !== 'layers';
  $('#btnLayers')?.classList.toggle('on', name === 'layers');
  $('#btnLayers')?.setAttribute('aria-expanded', String(name === 'layers'));
  if (name !== 'search') {
    $('#results').hidden = true;
    $('#search').value = '';
    if (document.activeElement === $('#search')) $('#search').blur();
  } else runSearch($('#search').value);
}
let leaving = false; // on the way out of the street: a second tap must not go one step too far
function closeOverlay() {
  const { ov, in: steps } = here();
  if (isStreet(ov)) {
    if (leaving) return;
    leaving = true;
    history.go(-(steps ?? 1));
  } else if (ov) history.back();
  else setOverlay(null);
}
const toggleOverlay = (name) => (document.body.dataset.ov === name ? closeOverlay() : setOverlay(name, { push: true }));

function setCollapsed(on) {
  state.collapsed = on;
  document.body.classList.toggle('folded', on);
  const label = t(on ? 'panel.show' : 'panel.hide');
  $('#edgeTab').setAttribute('aria-label', label);
  $('#edgeTab').title = on ? label : `${label} · ${t('panel.resize')}`;
}

function setSheet(s) {
  if (PHONE.matches) $('#panel').dataset.state = s;
}

// ---------- The opening ----------
// What grows around the routes: five small pictures, each opening those proposals on the map.
const homeThemes = () => `<nav class="themes" aria-label="${t('pic.kinds')}"><div>${[['water', 'drink', 'kind-waterPlant'], ['power', 'solar', 'g-energy'], ['farms', 'farm', 'kind-agriHub'], ['health', 'clinic', 'kind-healthGap'], ['towns', 'town', 'kind-newTown']]
  .map(([k, key, list]) => `<button data-coll="${list}">${pic(key)}<b>${t(`home.${k}`)}</b></button>`).join('')}</div><p>${t('pic.note')}</p></nav>`;
function homeBand() {
  const { rides, places } = expCards(), all = [...rides, ...places];
  const wins = ['tunnel', 'bridge', 'station', 'dam', 'campus', 'wind', 'airport', 'water'].map((k) => all.find((c) => c.key === k)).filter(Boolean);
  return band(t('exp.title'), wins.map((c) => ({ key: c.key, attrs: `data-pic="${c.key}"`, name: esc(c.name), sub: rides.includes(c) ? esc(c.sub) : t(canWalk(c.key) ? 'walk.go' : 'btn.view3d') })),
    { head: `<button class="x3d-banner" data-page="exp"><span><b>${t('exp.title')}</b><small>${t('exp.sub')}</small></span>${ICONS.chev}</button>` });
}
function renderHome() {
  const rail = lines.rail();
  const place = (id) => (id ? esc(placeName(byId.get(id).properties.name.replace(/\s*\(.*\)$/, ''))) : t('home.choose'));
  $('#home').innerHTML = `<div class="home-head"><h1>${t('home.h1')} <em>${t('home.more')}</em></h1><button class="tour-go" id="btnTour">${ICONS.play} ${t('btn.tour')}</button></div>
    <p class="lead">${t('home.sub', { n: rail.length, km: fmtKm(rail.reduce((a, f) => a + ownKm(f), 0)) })}</p>
    <div class="go-box">
      <button data-go="From"><small>${t('trip.from')}</small><b>${place(state.trip.from)}</b></button>
      <button data-go="To"><small>${t('trip.to')}</small><b>${place(state.trip.to)}</b></button>
      <button class="btn primary" data-page="trip">${t('home.go')}</button>
    </div>
    ${homeThemes()}
    ${homeBand()}
    <h2>${t('home.saved')}</h2>
    ${today ? lines.board(lines.sorted('saved').slice(0, 4)) : ''}
    <div class="actions"><button class="btn" data-page="routes">${t('home.all', { n: rail.length })}</button></div>
    <div class="lang-row">${LANGS.map((l) => `<button type="button" data-lang="${l.code}" lang="${l.code}" ${l.code === getLang() ? 'aria-current="true"' : ''}>${l.code === 'ht' ? 'Kreyòl' : l.label}</button>`).join('')}</div>
    <details class="fold"><summary>${t('sources')}</summary><p>${t('credits')}</p></details>`;
  $('#btnTour').onclick = startTour;
  $('#home').querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => {
    openPage('trip', { move: false });
    $(`#trip${b.dataset.go}`)?.focus();
  }));
}

function syncLayersPanel() {
  document.querySelectorAll('button[data-base]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.base === state.base)));
  $('#devKeep').classList.toggle('off', !state.devKeep);
  $('#devKeep').setAttribute('aria-checked', String(state.devKeep));
}

function renderLayers() {
  const tot = catTotals(plan.features);
  const anyOn = CAT_KEYS.filter((k) => !ESSENTIAL.includes(k)).some((k) => !state.hidden.has(k)) || state.rail;
  $('#allLayers').textContent = t(anyOn ? 'layers.allOff' : 'layers.allOn');
  // Only the main layers show at first; the rest open with "See all" (remembered on this device).
  const open = state.layersOpen;
  const keys = open ? [...TOP_LAYERS, ...CAT_KEYS.filter((k) => !TOP_LAYERS.includes(k))] : TOP_LAYERS;
  const more = CAT_KEYS.length + 1 - TOP_LAYERS.length;
  if (lines) $('#colourKey').innerHTML = lines.colourKey();
  $('#layers').innerHTML = keys.map((k) => {
    const c = CATS[k];
    const sw = { line: '<i></i>', rail: '<i class="rail"></i>', dash: '<i class="dash"></i>', thin: '<i class="thin"></i>', dot: '<i class="dot"></i>', ring: '<i class="ring"></i>', square: '<i class="square"></i>' }[c.swatch];
    const meta = tot[k].km > 0 && c.swatch !== 'dot' ? `${tot[k].count} · ${fmtKm(tot[k].km)}` : `${tot[k].count}`;
    return `<li class="layer ${state.hidden.has(k) ? 'off' : ''}" data-k="${k}" role="switch" tabindex="0" aria-checked="${!state.hidden.has(k)}">
      <span class="swatch" style="--c:${c.color}">${sw}</span>
      <span class="layer-name">${catLabel(k)}${catHint(k) ? `<small>${catHint(k)}</small>` : ''}</span>
      <span class="layer-meta">${meta}</span>
      <span class="switch"></span></li>`;
  }).join('') + (open ? `<li class="layer ${state.rail ? '' : 'off'}" data-k="__rail" role="switch" tabindex="0" aria-checked="${state.rail}">
      <span class="swatch" style="--c:${CATS.corridor.color}"><i class="rail"></i></span>
      <span class="layer-name">${t('rail.label')}<small>${t('rail.hint')}</small></span>
      <span class="layer-meta"></span><span class="switch"></span></li>` : '') +
    `<li><button class="layer-more" id="layersMore" aria-expanded="${!!open}">${esc(open ? t('layers.less') : t('layers.more', { n: more }))}<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'}"/></svg></button></li>`;
  $('#layersMore').onclick = () => {
    state.layersOpen = !state.layersOpen;
    try {
      localStorage.setItem('layersOpen', state.layersOpen ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
    renderLayers();
  };
  $('#layers').querySelectorAll('.layer').forEach((li) => {
    const toggle = () => {
      const k = li.dataset.k;
      if (k === '__rail') state.rail = !state.rail;
      else state.hidden.has(k) ? state.hidden.delete(k) : state.hidden.add(k);
      applyFilters();
      renderLayers();
    };
    li.onclick = toggle;
    li.onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle());
  });
}


// ---------- Departments ----------
// Each department by its outline, so it can be found by shape as well as by name.
// Three soft colours, given out so that no two neighbours share one.
const DEPT_TINT = { Artibonite: '#EBD99A', 'Nord-Est': '#EBD99A', 'Sud-Est': '#EBD99A', "Grand'Anse": '#EBD99A', Nord: '#B4D6A2', Ouest: '#B4D6A2', Sud: '#B4D6A2', Centre: '#D3C3E8', 'Nord-Ouest': '#D3C3E8', Nippes: '#D3C3E8' };
function deptShape(f) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const b = bboxOf(polys.flat(2)), kx = Math.cos(rad(b[1]));
  const w = (b[2] - b[0]) * kx, h = b[3] - b[1], k = Math.min(60 / w, 44 / h);
  const X = (x) => ((x - b[0]) * kx * k + (64 - w * k) / 2).toFixed(1), Y = (y) => ((b[3] - y) * k + (48 - h * k) / 2).toFixed(1);
  return `<svg class="shape" viewBox="0 0 64 48" aria-hidden="true" style="--d:${DEPT_TINT[f.properties.name]}"><path d="${polys.map((p) => `M${p[0].map(([x, y]) => `${X(x)} ${Y(y)}`).join('L')}Z`).join('')}"/></svg>`;
}
function placesHTML() {
  const names = depts.features.map((f) => f.properties.name).sort((a, b) => a.localeCompare(b));
  const by = new Map(depts.features.map((f) => [f.properties.name, f]));
  return `<div class="page-head"><h2>${t('nav.places')}</h2>${closeBtn()}</div>
    <p class="lead">${t('places.sub')}</p>
    <h3>${t('h.departments')}</h3>
    <div class="dept-grid">${names.map((n) => `<button data-dept="${esc(n)}">${deptShape(by.get(n))}<b>${esc(n)}</b><small>${t('places.people', { n: fmtPeople(stats?.depts[n]) })}</small></button>`).join('')}</div>
    ${plannedBand()}
    <h3>${t('h.browse')}</h3>
    ${groupsHTML()}`;
}
// "Find by type". Inside an open department it lists only that department's places.
function groupsHTML(d) {
  return `<ul class="kinds">${GROUPS.map((g) => [g, groupFeats(g, d).length]).filter(([, n]) => n).map(([g, n]) => `<li><button data-coll="g-${g.k}${d ? `@${esc(d)}` : ''}" style="--c:${groupColor(g)}"><span class="ico-c">${ico(g.icon)}</span><b>${esc(t(`grp.${g.k}`))}</b><span class="k">${n}</span>${ICONS.chev}</button></li>`).join('')}</ul>`;
}
function deptHTML(name) {
  const f = depts.features.find((x) => x.properties.name === name);
  const feats = plan.features.filter((x) => x.properties.dept === name && x.properties.tier !== 'river');
  const tt = catTotals(feats);
  const roadKm = ROAD_CATS.reduce((sum, k) => sum + tt[k].km, 0);
  const towns = tt.city.count + tt.town.count;
  // Main cities and towns of the department, largest first.
  const seen = new Set();
  const cities = feats
    .filter((x) => ['city', 'town'].includes(x.properties.category))
    .sort((a, b) => (stats?.places[b.properties.id]?.p5 ?? 0) - (stats?.places[a.properties.id]?.p5 ?? 0))
    .filter((x) => { const k = placeKey(x.properties.name); return seen.has(k) ? false : seen.add(k); })
    .slice(0, 12);
  // Every numbered route that stops here, not only those filed under the department.
  const keys = new Set(feats.filter((x) => ['city', 'town', 'station'].includes(x.properties.category)).map((x) => placeKey(x.properties.city ?? x.properties.name)));
  const served = lines.rail().filter((x) => x.properties.dept === name || lines.line(x).stops.some((st) => keys.has(st.key)));
  const others = feats.filter((x) => ROAD_CATS.includes(x.properties.category) && x.properties.tier === 'national' && !lines.isRail(x)).sort((a, b) => b.properties.km - a.properties.km);
  const cost = feats.filter((x) => x.geometry.type === 'LineString' && engKind(x.properties)).reduce((sum, x) => sum + ownMid(x), 0);
  return `<header class="place-head">${headTop(name)}<div class="dept-title"><div><h2>${esc(name)}</h2><p class="sub">${t('fact.dept')} · ${t('places.people', { n: fmtPeople(stats?.depts[name]) })}</p></div>${deptShape(f)}</div></header>
    ${cities.length ? `<section class="block"><h3>${t('dept.cities')}</h3><div class="chips">${cities.map((x) => `<button class="chip" data-item="${x.properties.id}">${esc(placeName(x.properties.name.replace(/\s*\(.*\)$/, '')))}</button>`).join('')}</div></section>` : ''}
    ${served.length ? `<section class="block"><h3>${t('nav.routes')}</h3>${lines.board(served)}</section>` : ''}
    ${plannedBand(name)}
    <section class="block"><h3>${t('num.network')}</h3>
      <div class="bar">${ROAD_CATS.filter((k) => tt[k].km).map((k) => `<span style="--c:${CATS[k].color};width:${(tt[k].km / roadKm) * 100}%" title="${catLabel(k)}: ${fmtKm(tt[k].km)}"></span>`).join('')}</div>
      <div class="legend-row legs">${ROAD_CATS.filter((k) => tt[k].km).map((k) => `<button class="leg" data-coll="cat-${k}@${esc(name)}" style="--c:${CATS[k].color}"><i></i>${catLabel(k)} ${fmtKm(tt[k].km)}</button>`).join('')}</div>
      <p class="note">${t('dept.summary', { n: feats.length, km: fmtKm(roadKm), towns })}. ${t('dept.cost', { cost: fmtMoney(cost) })}</p>
      ${others.length ? listMore(others) : ''}</section>
    <section class="block"><h3>${t('h.browse')}</h3>${groupsHTML(name)}</section>`;
}
function wireDept(box, name, move) {
  if (!move) return;
  const b = bboxOf(depts.features.find((x) => x.properties.name === name).geometry.coordinates.flat(2));
  const cam = safeCam([[b[0], b[1]], [b[2], b[3]]], { padding: pad() });
  if (cam) map.flyTo({ center: cam.center, zoom: cam.zoom, pitch: state.terrain ? 30 : 0, bearing: 0, padding: NO_PAD, ...MOVE });
}

// ---------- The departures board: all numbered routes ----------
function routesHTML() {
  const rail = lines.rail();
  const tot = catTotals(plan.features);
  const extra = [['cat-bridge', 'bridge'], ['cat-ferry', 'ferry'], ['islands', null], ['rings', 'ring'], ['cat-urban', 'urban'], ['cat-feeder', 'feeder']];
  return `<div class="page-head"><h2>${t('nav.routes')}</h2>${closeBtn()}</div>
    <p class="lead">${t('routes.sub')}</p>
    ${coverOf('bridge')}
    ${lines.colourKey()}
    <div class="segmented" role="group" aria-label="${t('sort.aria')}">${['id', 'saved', 'km'].map((k) => `<button type="button" data-order="${k}" aria-pressed="${state.sort === k}">${t(`sort.${k}`)}</button>`).join('')}</div>
    <div id="routeBoard">${lines.board(lines.sorted(state.sort))}</div>
    <p class="source">${t('why.note')}</p>
    <h3>${t('routes.more')}</h3>
    <ul class="kinds">${extra.map(([key, k]) => `<li><button data-coll="${key}" style="--c:${CATS[k ?? 'bridge'].color}"><span class="ico-c">${ico(k ? CAT_ICON[k] : 'island')}</span><b>${esc(collText(key).title)}</b><span class="k">${k ? tot[k].count : collSet(key).length}</span>${ICONS.chev}</button></li>`).join('')}
      ${numbers?.tunnels ? `<li><button data-page="tunnels" style="--c:${secColor('tunnel')}"><span class="ico-c">${ico('tunnel')}</span><b>${t('tunnels.title')}</b><span class="k">${numbers.tunnels.length}</span>${ICONS.chev}</button></li>` : ''}</ul>`;
}
function wireRoutes(box, key, move) {
  box.querySelectorAll('[data-order]').forEach((b) => (b.onclick = () => {
    state.sort = b.dataset.order;
    box.querySelectorAll('[data-order]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    box.querySelector('#routeBoard').innerHTML = lines.board(lines.sorted(state.sort));
  }));
  if (move) homeView();
}

// A search for a town first shows the places people look for there: the town, its airport, port, new town and stations.
// Everything else follows as before, so the cut at 40 results never hides them.
const FIND_FIRST = { city: -60, town: -60, airportHub: -55, airportNew: -55, airportUpgrade: -55, airportIntl: -54, airfield: -53, portHub: -50, port: -49, newTown: -45, terminal: -42, station: -40 };
const findFirst = (kind, names, terms) => {
  if (!(kind in FIND_FIRST)) return null;
  const first = terms[0].split(/[^a-z0-9]+/).find(Boolean); // "cap" of "cap-haitien"
  const hit = names.some((x) => { const n = norm(x); return terms.every((w) => n.includes(w)) && (kind === 'station' ? n.startsWith(terms[0]) || n.includes(`· ${terms.join(' ')}`) : n.split(/[^a-z0-9]+/).some((w) => w.startsWith(first))); });
  return hit ? FIND_FIRST[kind] : null;
};
// Words people use that the data does not have: the town of an airport named after a person, and other words for a kind of place.
const FIND_TOWN = { PAP: 'Port-au-Prince' };
const PAP_NAMES = /potoprens|puerto principe|porto principe/; // how the capital is called in Creole, Spanish and Portuguese
const FIND_ALSO = { hospital: 'hospital hôpital lopital', wind: 'éoliennes eolyen eólicos eólicas turbines' };
function runSearch(q) {
  const box = $('#results');
  const terms = norm(q).replace(PAP_NAMES, 'port-au-prince').split(/\s+/).filter(Boolean);
  if (!terms.length) {
    // Nothing typed yet: the biggest places, one tap away.
    const big = tripPlaces().filter((f) => f.properties.category === 'city').sort((a, b) => (stats?.places[b.properties.id]?.p5 ?? 0) - (stats?.places[a.properties.id]?.p5 ?? 0)).slice(0, 6);
    box.innerHTML = `<p class="results-head">${t('search.hint')}</p><ul class="list">${big.map((f) => itemHTML(f, '')).join('')}</ul>`;
    box.hidden = false;
    return;
  }
  const hits = [];
  for (const f of plan.features) {
    const p = f.properties;
    const no = lines.isRail(f) ? `${p.id} ${t('route.n', { n: p.id })} ${lines.title(f).full ?? lines.title(f).text}` : '';
    if (no && terms.length === 1 && terms[0] === String(p.id)) {
      hits.push([-100, f]);
      continue;
    }
    const own = officialName(p), sub = officialSub(p), names = [...new Set([own, creoleWords(own), placeName(own)])]; // all names of a place, in every language
    const hay = norm(`${no} ${creoleWords(no)} ${names.join(' ')} ${p.name} ${creoleWords(p.name)} ${sub} ${creoleWords(sub)} ${p.dept} ${p.original} ${catLabel(p.category)} ${modeText(p) ?? ''} ${p.mode ?? ''} ${p.tunnel ?? ''}`);
    if (terms.every((w) => hay.includes(w))) {
      const score = (names.some((x) => norm(x).startsWith(terms[0])) ? 0 : 10) + p.sort + (p.tier === 'local' ? 5 : 0);
      hits.push([findFirst(p.category, names, terms) ?? score, f]);
    }
  }
  const findDev = (more) => (dev?.features ?? []).forEach((f) => {
    const p = f.properties, town = FIND_TOWN[p.iata] ?? '';
    if (p.kind === 'protectedLabel' || (!p.name && p.status === 'existing')) return;
    const names = [p.name, p.place, placeOf(p), town], creole = names.map(creoleWords);
    const hay = norm(`${devName(p)} ${p.name ?? ''} ${p.place ?? ''} ${town} ${creole.join(' ')} ${p.dept ?? ''} ${t(`theme.${p.theme}`)[0]} ${more ? `${t(`kind.${p.kind}`)} ${FIND_ALSO[p.kind] ?? ''}` : ''}`);
    if (terms.every((w) => hay.includes(w))) hits.push([findFirst(p.kind, [...names, ...creole], terms) ?? (norm(devName(p)).startsWith(terms[0]) ? 5 : 20) + (p.status === 'existing' ? 5 : 0), f]);
  });
  findDev();
  if (!hits.length) findDev(true); // only when nothing was found, so other searches stay as they are
  hits.sort((a, b) => a[0] - b[0]);
  box.innerHTML = hits.length
    ? `<p class="results-head">${hits.length === 1 ? t('res.one') : t('res.count', { n: hits.length })}</p><ul class="list">${hits.slice(0, 40).map(([, f]) => itemHTML(f)).join('')}</ul>`
    : `<p class="empty">${t('res.none', { q: esc(q) })}</p>`;
  box.hidden = false;
  box.scrollTop = 0;
}

// The link the Share button gives. The street: only the street and the service. In Creole: the small page ht/, which shows
// the preview in Creole and opens the map in Creole. To take the Creole page out: the `ht` line here and the folder ht/.
function shareLink() {
  const url = new URL(location.href), { ov } = here();
  if (isStreet(ov)) url.hash = `street=${ov.split(':')[1] ?? 'all'}`;
  if (getLang() === 'ht') (url.searchParams.delete('lang'), (url.pathname = url.pathname.replace(/[^/]*$/, 'ht/')));
  return url.href;
}
async function share(name) {
  const url = shareLink();
  name ??= street?.page?.title();
  const title = name ? `${name} — ${t('app.title')}` : t('app.title');
  if (navigator.share && PHONE.matches) {
    try {
      await navigator.share({ title, url });
      return;
    } catch {
      /* cancelled */
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast(t('toast.copied'));
  } catch {
    toast(url);
  }
}

// ---------------------------------------------------------------------------
// Language
// ---------------------------------------------------------------------------
function applyControlText() {
  const set = (id, key) => {
    const b = $(id);
    if (b) {
      b.title = t(key);
      b.setAttribute('aria-label', t(key));
    }
  };
  set('#btn3d', 'ctl.terrain');
  set('#btnLayers', 'layers.title');
  set('#btnShare', 'ctl.share');
  set('#btnLang', 'ctl.lang');
  set('#brand', 'app.title');
  map.getCanvas().setAttribute('aria-label', t('map.name')); // no title: it would follow the mouse over the whole map
  set('.maplibregl-ctrl-attrib-button', 'map.sources');
  updateZoomToggle();
  $('#langCode').textContent = getLang().toUpperCase();
  document.querySelectorAll('#langMenu [data-lang]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.lang === getLang())));
}

function applyStaticText() {
  document.title = t('app.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document.querySelectorAll('[data-i18n-title]').forEach((el) => (el.title = t(el.dataset.i18nTitle)));
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  $('#search').placeholder = t('search.placeholder');
  applyControlText();
  if (typeof syncCap3dBarText === 'function') syncCap3dBarText();
}

function changeLang(code) {
  setLang(code, { remember: true });
  // The visitor's own choice takes the place of the one in the link (?lang=), also when the page is loaded again.
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) (url.searchParams.delete('lang'), history.replaceState(history.state, '', url));
  applyStaticText();
  const label = LANGS.find((l) => l.code === code)?.label;
  if (!plan) return;
  $('#popHint').textContent = t('dev.popHint', { n: fmtPeople(popData.total) });
  lines.reset(); // stop and river names are built in the current language
  renderLayers();
  renderDevPanel();
  renderHazards();
  setCollapsed(state.collapsed);
  if (map.getLayer('dev-labels')) map.setLayoutProperty('dev-labels', 'text-field', devLabelExpr());
  if (state.page) renderPage(state.page, { move: false });
  const f = byId.get(state.selected) ?? devById.get(state.selected);
  if (f) (byId.has(state.selected) ? renderDetail : renderDevDetail)(f);
  else if (hazById.has(state.selected)) renderHazDetail(hazById.get(state.selected));
  else if (!state.page) renderHome();
  layout();
  if (document.body.dataset.ov === 'search') runSearch($('#search').value);
  for (const L of DATA_LAYERS) if (L.type === 'symbol' && map.getLayer(L.id)) map.setLayoutProperty(L.id, 'text-field', planLabel(L));
  for (const id of ['osm-water', 'osm-towns', 'osm-islands', 'osm-villages', 'osm-suburbs']) map.getLayer(id) && map.setLayoutProperty(id, 'text-field', osmName());
  map.getLayer('osm-airports') && map.setLayoutProperty('osm-airports', 'text-field', ['concat', '✈ ', osmName()]);
  map.getLayer('osm-country') && map.setLayoutProperty('osm-country', 'text-field', osmCountryName());
  street?.again();
  toast(label);
}

applyStaticText();

// ---------------------------------------------------------------------------
// Development layers
// ---------------------------------------------------------------------------
const DEV_THEMES = {
  energy: '#FACC15',
  water: '#38BDF8',
  sanitation: '#D6A26B',
  agri: '#84CC16',
  housing: '#FB7185',
  economy: '#E879F9',
  connectivity: '#818CF8',
  air: '#93C5FD',
  health: '#2DD4BF',
  resilience: '#EF4444',
  environment: '#22C55E',
  strategic: '#94A3B8',
  mining: '#D97706',
};
// Minerals each get their own colour and chemical symbol (gold Au, copper Cu…), like the BME's own map,
// so a gold deposit never looks like a copper one. Everything else takes its theme's colour and icon.
// Shapes follow the BME map's own legend: circles for metals (with the chemical symbol), squares for building
// and industrial materials, triangles for fossil fuels.
const KIND_STYLE = {
  gold: { c: '#FBBF24', sym: 'Au', shape: 'circle' },
  copper: { c: '#EA7A3B', sym: 'Cu', shape: 'circle' },
  goldCopper: { c: '#FBBF24', c2: '#EA7A3B', shape: 'circle' },
  bauxite: { c: '#AAB2BF', sym: 'Al', shape: 'circle' },
  silver: { c: '#E5E7EB', sym: 'Ag', shape: 'circle' },
  nickel: { c: '#B7794B', sym: 'Ni', shape: 'circle' },
  clay: { c: '#A4FC78', shape: 'square' },
  marble: { c: '#FEBEBF', shape: 'square' },
  limestonePure: { c: '#E39904', shape: 'square' },
  granodiorite: { c: '#E701AA', shape: 'square' },
  aggregate: { c: '#C88380', shape: 'square' },
  gypsum: { c: '#A9A75C', shape: 'square' },
  cement: { c: '#C1E7FB', shape: 'square' },
  phosphate: { c: '#A855F7', shape: 'square' },
  pozzolan: { c: '#D946EF', shape: 'square' },
  silicaSand: { c: '#63B7F2', shape: 'square' },
  salt: { c: '#3B82F6', shape: 'square' },
  lignite: { c: '#22C55E', shape: 'triangle' },
  oil: { c: '#EF4444', shape: 'triangle' },
  tarSand: { c: '#CACF61', shape: 'triangle' },
  oilZone: { c: '#EF4444', shape: 'triangle' },
};
const devColorOf = (p) => KIND_STYLE[p.kind]?.c ?? DEV_THEMES[p.theme];
const devIco = (p) => {
  const k = KIND_STYLE[p.kind];
  if (!k) return ico(THEME_ICON[p.theme]);
  const bg = k.c2 ? `linear-gradient(90deg, ${k.c} 50%, ${k.c2} 50%)` : k.c;
  return `<i class="kshape ${k.shape}" style="background:${bg}">${k.sym ?? ''}</i>`;
};
const devColor = ['match', ['get', 'kind'], ...Object.entries(KIND_STYLE).flatMap(([k, v]) => [k, v.c]), ['match', ['get', 'theme'], ...Object.entries(DEV_THEMES).flat(), '#ffffff']];
const MINOR_KINDS = ['clinic', 'waterKiosk', 'waterTower', 'substation', 'university'];
const devLabelExpr = () => {
  const place = nameExpr('place', dev.features, Object.entries(PLACE_NAMES).map(([name, key]) => [name, t(key)]));
  return ['match', ['get', 'kind'], ...DEV_KIND_KEYS.flatMap((k) => [k, ['concat', t(`kind.${k}`), ' · ', place]]), place];
};
const DEV_KIND_KEYS = ['securityPost', 'coastGuard', 'protectZone', 'defenceBase', 'researchAgri', 'seismicStation', 'solar', 'wind', 'hydro', 'microgrid', 'waterPlant', 'sewagePlant', 'agriHub', 'portHub', 'dryPort', 'borderZone', 'techHub', 'ruralHub', 'healthGap', 'faultCross', 'airportUpgrade', 'airportHub', 'airportNew'];

function fmtPeople(n) {
  if (n == null) return '—';
  if (n >= 1e6) return `${(n / 1e6).toLocaleString(locale(), { maximumFractionDigits: 1 })} M`;
  if (n >= 10000) return (Math.round(n / 1000) * 1000).toLocaleString(locale());
  if (n >= 1000) return (Math.round(n / 100) * 100).toLocaleString(locale());
  return Math.round(n).toLocaleString(locale());
}

function addDevLayers() {
  map.addSource('dev', { type: 'geojson', data: dev });
  map.addSource('pop', { type: 'geojson', data: { type: 'FeatureCollection', features: popData.points.map(([x, y, v]) => ({ type: 'Feature', properties: { v }, geometry: { type: 'Point', coordinates: [x, y] } })) } });
  const before = 'casing-local';
  map.addLayer({ id: 'pop-heat', type: 'heatmap', source: 'pop', maxzoom: 14, layout: { visibility: 'none' }, paint: {
    'heatmap-weight': ['interpolate', ['linear'], ['get', 'v'], 0, 0, 3000, 0.35, 30000, 1],
    'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 6, 0.9, 11, 2],
    'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 6, 9, 9, 22, 12, 60],
    'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.15, 'rgba(250,204,21,0.35)', 0.4, 'rgba(245,158,11,0.6)', 0.7, 'rgba(239,68,68,0.75)', 1, 'rgba(255,255,255,0.9)'],
    'heatmap-opacity': 0.75,
  } }, before);
  map.addLayer({ id: 'dev-fill', type: 'fill', source: 'dev', filter: isPoly, paint: { 'fill-color': devColor, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14.6, ['match', ['get', 'kind'], 'floodZone', 0.42, 'mineralBelt', 0.13, 'oilZone', 0.07, 0.3], 15.6, ['match', ['get', 'kind'], 'floodZone', 0.42, 'mineralBelt', 0.13, 'oilZone', 0.07, 'newTown', 0, 'agriZone', 0.05, 0.3]] } }, before); // new towns and farmland: the tint clears up close
  const lineBase = { type: 'line', source: 'dev', layout: { 'line-join': 'round', 'line-cap': 'round' } };
  map.addLayer({ ...lineBase, id: 'dev-lines-solid', filter: ['in', ['get', 'kind'], ['literal', ['powerline', 'canal', 'runway']]], paint: { 'line-color': devColor, 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, ['match', ['get', 'kind'], 'runway', 2.5, 0.8], 12, ['match', ['get', 'kind'], 'runway', 9, 2.2], 15, ['match', ['get', 'kind'], 'runway', 40, 3]] } });
  map.addLayer({ ...lineBase, id: 'dev-lines-dashed', layout: { 'line-join': 'round' }, filter: ['in', ['get', 'kind'], ['literal', ['cable', 'fault', 'protected', 'oilZone']]], paint: { 'line-color': devColor, 'line-opacity': 0.9, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.2, 12, 2.4], 'line-dasharray': [2.5, 1.6] } });
  // Utility backbones laid in the same right of way as the rail + highway corridors (offset either side).
  const corridor = ['==', ['get', 'mode'], RAIL_MODE];
  map.addLayer({ id: 'backbone-power', type: 'line', source: 'plan', layout: { visibility: 'none', 'line-join': 'round' }, filter: corridor, paint: { 'line-color': DEV_THEMES.energy, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1, 12, 2], 'line-offset': ['interpolate', ['linear'], ['zoom'], 6, 3, 12, 7], 'line-dasharray': [4, 2] } });
  map.addLayer({ id: 'backbone-fiber', type: 'line', source: 'plan', layout: { visibility: 'none', 'line-join': 'round' }, filter: ['any', corridor, ['all', ['==', ['get', 'category'], 'ring'], ['==', ['get', 'tier'], 'national']]], paint: { 'line-color': DEV_THEMES.connectivity, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1, 12, 2], 'line-offset': ['interpolate', ['linear'], ['zoom'], 6, -3, 12, -7], 'line-dasharray': [1, 1.5] } });
  const pt = isPoint;
  const proposed = ['==', ['get', 'status'], 'proposed'];
  const potential = ['==', ['get', 'status'], 'potential'];
  // Proposed: solid colour, white ring. Existing: dark, coloured ring. Potential (government / studies): see-through colour.
  const circlePaint = {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, ['case', proposed, 4.5, potential, 4, 2.5], 12, ['case', proposed, 9, potential, 8, 5.5]],
    'circle-color': ['case', proposed, devColor, potential, devColor, '#ffffff'],
    'circle-opacity': ['case', potential, 0.35, 1],
    'circle-stroke-color': ['case', proposed, '#ffffff', devColor],
    'circle-stroke-width': ['case', proposed, 2, 2],
  };
  // Dots only appear from about department zoom, so the country view stays clean.
  map.addLayer({ id: 'dev-points-minor', type: 'circle', source: 'dev', minzoom: 10, filter: ['all', pt, ['in', ['get', 'kind'], ['literal', MINOR_KINDS]]], paint: circlePaint });
  map.addLayer({ id: 'dev-points-main', type: 'circle', source: 'dev', minzoom: 8, filter: ['all', pt, ['!=', ['get', 'kind'], 'protectedLabel'], ['!', ['in', ['get', 'kind'], ['literal', MINOR_KINDS]]]], paint: circlePaint });
  map.addLayer({ id: 'dev-sel', type: 'circle', source: 'dev', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': 15, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });
  map.addLayer({ id: 'dev-sel-line', type: 'line', source: 'dev', filter: ['==', ['get', 'id'], ''], paint: { 'line-color': '#ffffff', 'line-width': 1.4 } });
}

const DEV_LAYERS = ['icons-dev-main', 'icons-dev-minor', 'dev-fill', 'dev-lines-solid', 'dev-lines-dashed', 'dev-points-minor', 'dev-points-main', 'dev-labels'];
const DEV_BASE = {};
// Development sites have their own section. Elsewhere they stay off the map, unless the visitor keeps them on
// (Map layers), opens a list of them, or opens one of them.
function devScope() {
  const themes = new Set(), status = new Set();
  if (state.page === 'dev' || state.devKeep) {
    state.devThemes.forEach((k) => themes.add(k));
    state.devStatus.forEach((k) => status.add(k));
  }
  const open = devById.get(state.selected)?.properties;
  if (open) themes.add(open.theme), status.add(open.status);
  const g = state.page?.startsWith('coll:g-') && groupOf(state.page.slice(5).split('@')[0]);
  return { themes: [...themes], status: [...status], kinds: g?.dev ?? [] };
}
function applyDevFilters() {
  if (!map.getSource('dev')) return;
  const { themes, status, kinds } = devScope();
  for (const id of DEV_LAYERS) {
    if (!map.getLayer(id)) continue;
    DEV_BASE[id] ??= map.getFilter(id);
    map.setFilter(id, ['all', DEV_BASE[id], ['any', ['in', ['get', 'kind'], ['literal', kinds]], ['all', ['in', ['get', 'theme'], ['literal', themes]], ['in', ['get', 'status'], ['literal', status]]]]]);
  }
  const showProposed = status.includes('proposed') && (state.page === 'dev' || state.devKeep);
  map.setLayoutProperty('backbone-power', 'visibility', themes.includes('energy') && showProposed ? 'visible' : 'none');
  map.setLayoutProperty('backbone-fiber', 'visibility', themes.includes('connectivity') && showProposed ? 'visible' : 'none');
  map.setLayoutProperty('pop-heat', 'visibility', state.pop ? 'visible' : 'none');
}

function togglePop() {
  state.pop = !state.pop;
  applyDevFilters();
  renderDevPanel();
}


function renderDevPanel() {
  if (!dev) return;
  const counts = {};
  for (const f of dev.features) {
    const p = f.properties;
    if (p.kind === 'protectedLabel') continue;
    counts[p.theme] ??= { existing: 0, proposed: 0, potential: 0 };
    counts[p.theme][p.status]++;
  }
  counts.energy.proposed += 1; // the power backbone
  counts.connectivity.proposed += 1; // the fibre backbone
  $('#allThemes').textContent = t(state.devThemes.size ? 'layers.allOff' : 'layers.allOn');
  $('#devCountKey').innerHTML = t('dev.countKey');
  $('#popToggle').classList.toggle('off', !state.pop);
  $('#popToggle').setAttribute('aria-checked', String(state.pop));
  document.querySelectorAll('.status-chips button').forEach((c) => c.setAttribute('aria-pressed', String(state.devStatus.has(c.dataset.status))));
  if ($('#devPics').dataset.lang !== getLang()) { // not again at every switch: the pictures would blink
    $('#devPics').dataset.lang = getLang();
    $('#devPics').innerHTML = plannedBand();
    $('#devStreet').innerHTML = streetCard();
  }
  $('#devThemes').innerHTML = Object.entries(DEV_THEMES).map(([k, color]) => {
    const [name, hint] = t(`theme.${k}`);
    const on = state.devThemes.has(k);
    const c = counts[k] ?? { existing: 0, proposed: 0, potential: 0 };
    return `<li class="layer ${on ? '' : 'off'}" data-k="${k}" role="switch" tabindex="0" aria-checked="${on}">
      <span class="swatch theme-ico" style="--c:${color}">${ico(THEME_ICON[k])}</span>
      <span class="layer-name">${esc(name)}<small>${esc(hint)}</small></span>
      <span class="layer-meta">${c.existing ? `${fmtPeople(c.existing)} · ` : ''}${c.proposed ? `<b>${c.proposed}</b>` : ''}${c.potential ? `${c.proposed ? ' · ' : ''}<i class="pot-count" style="--c:${color}">${c.potential}</i>` : ''}</span>
      <span class="switch"></span></li>`;
  }).join('');
  $('#devThemes').querySelectorAll('.layer').forEach((li) => {
    const toggle = () => {
      const k = li.dataset.k;
      state.devThemes.has(k) ? state.devThemes.delete(k) : state.devThemes.add(k);
      applyDevFilters();
      renderDevPanel();
    };
    li.onclick = toggle;
    li.onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle());
  });
  $('#methodBody').innerHTML = Object.keys(DEV_THEMES).map((k) => `<p><b>${esc(t(`theme.${k}`)[0])}.</b> ${esc(t(`method.${k}`))}</p>`).join('');
}

const statusLabel = (p) => t(`dev.${p.status}`);
// Places of the plan whose name in the data is English: said in the chosen language wherever they show.
const PLACE_NAMES = { 'Artibonite Valley': 'place.artibonite' };
const placeOf = (p, inText) => (PLACE_NAMES[p.place] ? t(PLACE_NAMES[p.place] + (inText ? '.in' : '')) : placeName(p.place));
const NAME_FIX = { 'Port de Cap-Haitien': 'Port de Cap-Haïtien' }; // spelled wrong in the data
function devName(p) {
  if (p.kind === 'oilZone') return `${t('kind.oilZone')} ${p.zone} · ${placeOf(p)}`;
  if (p.status === 'potential') return `${t(`kind.${p.kind}`)} · ${placeName(p.name) ?? placeOf(p) ?? ''}`;
  if (p.status === 'proposed') return p.place ? `${t(`kind.${p.kind}`)} · ${placeOf(p)}` : t(`kind.${p.kind}`);
  return (p.kind === 'landing' ? placeName(p.name) : NAME_FIX[p.name] ?? p.name) ?? t(`kind.${p.kind}`); // hospitals, schools and airports keep their own name
}

function devItemHTML(f) {
  const p = f.properties;
  const sub = [statusLabel(p), t(`theme.${p.theme}`)[0], p.dept].filter(Boolean).join(' · ');
  return `<li><button class="item" data-id="${p.id}" style="--c:${devColorOf(p)}">
      <span class="ico-c">${devIco(p)}</span>
      <span class="t"><b>${esc(devName(p))}</b><small>${esc(sub)}</small></span>
      <span class="k"></span></button></li>`;
}

function devWhy(p) {
  if (p.status === 'potential') {
    if (p.kind === 'mineralBelt') return t('why.mineralBelt', { place: placeOf(p), km2: p.km2?.toLocaleString(locale()) });
    if (p.src === 'phe') return t('why.hydroPotential');
    if (p.kind === 'oilZone') return t('why.oilZone');
    if (p.kind === 'oil' || p.kind === 'tarSand') return t('why.oil');
    if (p.grade === 'mapped') return t('why.mapped');
    return t(p.grade === 'showing' ? 'why.showing' : 'why.deposit');
  }
  if (p.basis) return devWhyBase(p) + t(`why.basis.${p.basis}`);
  return devWhyBase(p);
}
// On the map today, but not things that work or stand idle: their page does not say "condition not checked".
const NO_CONDITION = new Set(['fault', 'protected', 'protectedLabel', 'cable', 'landing']);
const pageStatus = (p) => (p.status === 'existing' && !NO_CONDITION.has(p.kind) ? t('dev.unchecked').replace(/\.$/, '') : statusLabel(p));
const FLAT_SEWER = 2; // metres of fall per km: below it sewage hardly flows by itself
function devWhyBase(p) {
  if (p.status === 'existing') {
    if (p.kind === 'fault') return t('why.fault', { slip: p.slip ?? '—' });
    return p.approx ? t('dev.approx') : t('dev.mapped', { src: t(`src.${p.src}`) });
  }
  const v = {
    ...p, place: placeOf(p, true),
    serves: fmtPeople(p.serves), people: fmtPeople(p.people), load: fmtPeople(p.load),
    km: p.km?.toLocaleString(locale()), km2: p.km2?.toLocaleString(locale()), rail: p.rail?.toLocaleString(locale()),
    river: '', coast: '', landing: '',
    fault: p.fault ?? t('kind.fault').toLowerCase(),
    ring: placeName(p.ring) ?? '', porte: placeName(p.porte), capital: placeName(p.capital), metro: placeName(p.metro),
  };
  if (p.kind === 'waterPlant' && p.river && p.river !== 'canal') v.river = t('why.waterRiver', { river: p.river });
  if (p.kind === 'sewagePlant' && p.coast) v.coast = t('why.sewageCoast');
  if (p.kind === 'sewagePlant' && p.pump) return t('why.sewagePump', v);
  if (p.kind === 'sewagePlant' && p.drop / p.km < FLAT_SEWER) return t('why.sewageFlat', v);
  if (p.kind === 'techHub' && p.landing) v.landing = t('why.techLanding', { landing: placeName(p.landing) });
  if (p.kind === 'borderZone' && !p.corridor) return t('why.borderMarket', v);
  if (p.kind === 'airportUpgrade') {
    const w = { ...v, runway: p.runway?.toLocaleString(locale()), current: p.current?.toLocaleString(locale()) ?? '—', field: p.field };
    if (p.island) return t('why.airportIsland', w);
    if (p.side) return t('why.airportWest', { ...w, capital: placeName(p.capital ?? p.place) });
    if (p.runway === p.current) return t('why.airportBetter', w);
    if (p.strategic) return t('why.airportStrategic', w);
    return t('why.airportUpgrade', { ...w, capital: placeName(p.capital ?? p.place) });
  }
  if (['airportNew', 'airportHub'].includes(p.kind)) v.runway = p.runway?.toLocaleString(locale());
  // A new runway outside town, because the old airfield (its own item on the map) cannot grow.
  if (p.kind === 'airportNew' && p.field) return t(p.island ? 'why.airportMoved.island' : p.strategic ? 'why.airportMoved.sea' : 'why.airportMoved', { ...v, current: p.current?.toLocaleString(locale()) ?? '—' });
  if (p.kind === 'airportNew' && p.capital) return t('why.airportCapital', v);
  if (p.kind === 'airportNew') return t('why.airportFar', v);
  if (p.kind === 'runway') return t('why.runway.moved', { ...v, runway: p.runway?.toLocaleString(locale()) });
  if (p.id === 'd2513') return t('why.portHub.quay', v);
  if (p.kind === 'portHub') return t(p.quay === 'new' ? 'why.portHub.new' : 'why.portHub.pier', v);
  return t(`why.${p.kind}`, v);
}

// Size and history of a deposit named by the BME (numbers and units as published).
const mineFacts = (p) => [
  ...(p.qty ? [[p.qty, 'fact.reserves']] : []),
  ...(p.oz ? [[`${p.oz.toLocaleString(locale())} oz`, 'fact.goldOz']] : []),
  ...(p.past ? [[p.past, 'fact.mined']] : []),
];
function devFacts(p) {
  const km = (v) => (v == null ? '—' : `${v.toLocaleString(locale())} km`);
  const m = (v) => (v == null ? '—' : `${Math.round(v).toLocaleString(locale())} m`);
  const F = {
    solar: [['≈50 MW', 'fact.capacity'], [km(p.rail), 'fact.toCorridor'], [fmtPeople(p.load), 'fact.people']],
    wind: [[m(p.elev), 'fact.elevation'], ...(p.mw ? [[`≈${p.mw} MW`, 'fact.capacity']] : [])],
    hydro: p.status === 'potential' ? (p.count ? [[String(p.count), 'fact.sitesHere']] : []) : [[m(p.head), 'fact.drop'], [km(p.riverKm), 'fact.river'], ...(p.mw ? [[`≈${p.mw} MW`, 'fact.capacity']] : [])],
    gold: mineFacts(p), copper: mineFacts(p), bauxite: mineFacts(p), limestonePure: mineFacts(p), pozzolan: mineFacts(p),
    lignite: [...mineFacts(p), [`≈${p.mw} MW`, 'fact.capacity']],
    hotSpring: p.qty ? [[p.qty, 'fact.temp']] : [],
    microgrid: [[fmtPeople(p.people), 'fact.people']],
    waterPlant: [[fmtPeople(p.serves), 'fact.serves'], [m(p.head), 'fact.head'], [km(p.km), 'fact.distance']],
    sewagePlant: [[fmtPeople(p.serves), 'fact.serves'], [m(p.drop), 'fact.drop'], [km(p.km), 'fact.distance']],
    agriZone: [[`${p.km2} km²`, 'fact.area'], [fmtPeople(p.people), 'fact.people']],
    agriHub: [[`${p.km2} km²`, 'fact.area'], [km(p.rail), 'fact.toCorridor']],
    tod: [[`${p.km2} km²`, 'fact.area'], [fmtPeople(p.people), 'fact.people']],
    newTown: [[`${p.km2} km²`, 'fact.area'], [km(p.km), 'fact.distance'], [km(p.rail), 'fact.toCorridor']],
    techHub: [[fmtPeople(p.people), 'fact.people']],
    ruralHub: [[km(p.km), 'fact.fromFibre'], [fmtPeople(p.people), 'fact.people']],
    healthGap: [[fmtPeople(p.people), 'fact.people'], [km(p.km), 'fact.toHospital']],
    faultCross: [[p.fault ?? '—', 'fact.fault']],
    floodZone: [[fmtPeople(p.people), 'fact.people'], [`${p.km2} km²`, 'fact.area']],
    borderZone: p.people ? [[fmtPeople(p.people), 'fact.people']] : [],
    defenceBase: [[km(p.km), 'fact.distance'], [km(p.rail), 'fact.toCorridor']],
    researchAgri: [[`${p.km2} km²`, 'fact.area']],
    seismicStation: [[p.fault ?? '—', 'fact.fault']],
    mineralBelt: [[`${p.km2} km²`, 'fact.area']],
    forestZone: [[`${p.km2} km²`, 'fact.area']],
    plant: [[p.source ?? '—', 'fact.type'], ...(p.mw ? [[`${p.mw} MW`, 'fact.capacity']] : [])],
    airportIntl: [[p.runway ? m(p.runway) : '—', 'fact.runway'], [t(`surf.${p.surface}`) === `surf.${p.surface}` ? p.surface ?? '—' : t(`surf.${p.surface}`), 'fact.surface'], ...(p.iata ? [[p.iata, 'fact.iata']] : [])],
    airfield: [[p.runway ? m(p.runway) : '—', 'fact.runway'], [p.surface ? (t(`surf.${p.surface}`) === `surf.${p.surface}` ? p.surface : t(`surf.${p.surface}`)) : '—', 'fact.surface'], ...(p.iata ? [[p.iata, 'fact.iata']] : [])],
    // Island strips: people within 15 km would count the mainland across the channel, so no count there.
    airportUpgrade: [[m(p.runway), 'fact.runwayPlan'], [p.current ? m(p.current) : '—', 'fact.runwayNow'], ...(p.island ? [] : [[fmtPeople(p.people), 'fact.people15']])],
    airportHub: [[m(p.runway), 'fact.runwayPlan'], [fmtPeople(p.people), 'fact.people60'], [km(p.rail), 'fact.toCorridor']],
    airportNew: p.field ? [[m(p.runway), 'fact.runwayPlan'], [m(p.current), 'fact.runwayNow'], ...(p.island ? [] : [[fmtPeople(p.people), 'fact.people15']])] : [[m(p.runway), 'fact.runwayPlan'], [fmtPeople(p.people), 'fact.peopleGain'], [km(p.rail), 'fact.toCorridor']],
    runway: [[m(p.runway), 'fact.runwayPlan']],
  }[p.kind] ?? [];
  const facts = F.map(([v, k]) => [v, t(k)]);
  if (facts.length < 3 && p.dept) facts.push([p.dept, t('fact.dept')]);
  return facts.slice(0, 3);
}

function clearDevSelection() {
  for (const l of ['haz-sel-line', 'haz-sel-pt']) map.getLayer(l) && map.setFilter(l, ['==', ['get', 'id'], '']);
  if (!map.getLayer('dev-sel')) return;
  map.setFilter('dev-sel', ['==', ['get', 'id'], '']);
  map.setFilter('dev-sel-line', ['==', ['get', 'id'], '']);
}

function markDev(f) {
  const { id } = f.properties;
  const isPt = f.geometry.type === 'Point';
  map.setFilter('dev-sel', isPt ? ['==', ['get', 'id'], id] : ['==', ['get', 'id'], '']);
  map.setFilter('dev-sel-line', isPt ? ['==', ['get', 'id'], ''] : ['==', ['get', 'id'], id]);
  renderDevDetail(f);
}

function renderDevDetail(f) {
  const p = f.properties;
  const facts = devFacts(p);
  const el = $('#detail');
  el.innerHTML = `
    ${headOf(picOf(p), devName(p), lookOnly(p.kind))}<h2>${esc(devName(p))}</h2><p class="sub" style="--c:${devColorOf(p)}"><span class="ico-c">${devIco(p)}</span>${esc(t(`theme.${p.theme}`)[0])}</p></header>
    <div class="actions">
      ${walkable(p.id) ? `<button class="btn primary" id="btnWalk">${ico('walk')} ${t('walk.here')}</button>` : ''}
      ${hasView(p) ? `<button class="btn ${walkable(p.id) ? '' : 'primary'}" id="btn3dView">${ico('mountain')} ${t('btn.view3d')}</button>` : ''}
      ${streetBtn(p)}
      <button class="btn" id="btnZoom">${ICONS.zoom} ${t('btn.zoom')}</button>
      <a class="btn" href="${gmapsLink(f)}" target="_blank" rel="noopener">${ICONS.map} ${t('btn.gmaps')}</a>
    </div>
    <div class="badges"><span class="badge ${p.status}">${esc(pageStatus(p))}</span></div>
    <p class="lead">${esc(devWhy(p))}</p>
    ${p.id === 'd9025' || p.farm ? `<p class="lead">${esc(t(p.farm ? 'why.farmland' : 'why.airportHub.site'))}</p>` : ''}
    ${facts.length ? `<div class="facts">${facts.map(([v, k]) => factHTML(v, esc(k), k === t('fact.dept') && v === p.dept ? 'dept' : null, '', k === t('fact.dept') ? 'mapf' : null)).join('')}</div>` : ''}
    ${p.status === 'proposed' ? `<p class="source">${esc(t('dev.screening'))}</p>` : ''}
    ${p.status === 'potential' ? `<p class="source">${esc(t('dev.potentialNote'))}</p>` : ''}
    <p class="source">${esc(t('dev.source', { src: p.status === 'proposed' ? t('src.rules') : t(`src.${p.src}`) }))}</p>`;
  el.querySelector('#btnZoom').onclick = () => (showMap(), fitFeature(f, f.geometry.type === 'Point' ? { zoom: 13 } : { whole: true }));
  el.querySelector('#btn3dView')?.addEventListener('click', () => orbit3D(f));
  el.querySelector('#btnWalk')?.addEventListener('click', () => startWalk(walkable(p.id).type));
  wireActs(el, f);
}

// ---------------------------------------------------------------------------
// Engineering & cost card for routes; "at a glance" card for cities
// ---------------------------------------------------------------------------
// Indicative unit costs in US$ million per km by section type, and design assumptions per kind of route.
// Order-of-magnitude figures from typical international costs; not a budget.
const ENG = {
  rail: { spec: 'spec.rail', grade: 0.025, cost: { surface: 14, viaduct: 45, tunnel: 90 }, car: 90, train: 130, tunnels: true },
  ringNat: { spec: 'spec.ringNat', grade: 0.05, cost: { surface: 10, viaduct: 35, tunnel: 70 }, car: 70, tunnels: true },
  ringLocal: { spec: 'spec.ringLocal', grade: 0.07, cost: { surface: 3, viaduct: 15, mountain: 6 }, car: 50 },
  urban: { spec: 'spec.urban', grade: 0.07, cost: { surface: 6, viaduct: 25, mountain: 10 }, car: 30 },
  feeder: { spec: 'spec.feeder', grade: 0.08, cost: { surface: 1.5, viaduct: 12, mountain: 3.5 }, car: 50 },
  bridge: { spec: 'spec.bridge', grade: 0.05, cost: { surface: 3, viaduct: 40 }, car: 60 },
  ferry: { spec: 'spec.ferry' },
};
const ENG_COLORS = { surface: '#A9B1BB', viaduct: '#2F86C9', tunnel: '#14171C', mountain: '#B7791F' };
// Ink disappears on the satellite photo, so highlighted tunnels turn amber there.
const secColor = (k) => (state.base === 'satellite' && k === 'tunnel' ? '#F5A524' : ENG_COLORS[k]);
function engKind(p) {
  if (p.mode === RAIL_MODE) return 'rail';
  if (p.category === 'ring') return p.tier === 'local' ? 'ringLocal' : 'ringNat';
  return ENG[p.category] ? p.category : null;
}
// The steepest the train line gets, for the words of the card: 2.5 %, or what was measured on a valley way that is steeper (route 34: 3 %).
const railGrade = (p) => ({ grade: (numbers?.valley?.[p.id]?.grade ?? ENG.rail.grade * 100).toLocaleString(locale(), { maximumFractionDigits: 1 }) });
const fmtB = (v) => (v / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 });
const fmtRange = (a, b) => (a >= 1000 ? `$${fmtB(a)}–${fmtB(b)} B` : b >= 1000 ? `$${Math.round(a)} M–${fmtB(b)} B` : `$${Math.round(a)}–${Math.round(b)} M`);
const fmtMoney = (m) => (m >= 1000 ? `$${(m / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} B` : `$${Math.round(m).toLocaleString(locale())} M`);
const fmtMin = (h) => (h >= 1 ? `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : `${Math.max(1, Math.round(h * 60))} min`);

function engineeringHTML(f, s, sm) {
  const p = f.properties;
  const k = engKind(p);
  if (!k) return '';
  const e = ENG[k];
  const km = p.km ?? 0;
  const parts = {};
  if (k === 'ferry') {
    // Two drive-on terminals plus vessels.
    return `<section class="block eng">
      <h3>${t('eng.title')}</h3>
      <p class="eng-spec">${esc(t(e.spec))}</p>
      <div class="eng-tiles"><div class="cost tap info" data-act="ferry" role="button" tabindex="0"><b>${fmtRange(25, 45)}</b><span>${ico('coin')}${t('eng.cost')}</span></div><div class="tap info" data-act="ferry" role="button" tabindex="0"><b>${fmtMin(km / 30 + 0.5)}</b><span>${ico('ship')}${t('eng.crossing')}</span></div></div>
      ${costNote()}</section>`;
  }
  // A grade-limited track line through the terrain: where the ground is far above it → tunnel (or a
  // mountain section for ordinary roads); far below it or under water → viaduct / bridge; else at grade.
  const n = sm.length;
  const types = [];
  const dx = n > 1 ? (s[1].d - s[0].d) * 1000 : 1000;
  const g = e.grade * dx;
  // Start from the terrain averaged over a few km (a line follows the land's broad shape), then
  // limit its grade in both directions so it stays close to the ground.
  const win = Math.max(1, Math.round((e.tunnels ? 1500 : 400) / dx));
  const avg = sm.map((_, i) => {
    let sum = 0, c = 0;
    for (let j = Math.max(0, i - win); j <= Math.min(n - 1, i + win); j++) (sum += sm[j]), c++;
    return sum / c;
  });
  const base = numbers?.base?.[p.id] ?? numbers?.valley?.[p.id]; // one long low tunnel, or a low valley: its place and its bridges are measured, not estimated here
  const own = p.id === 41 && design41 ? [design41.startKm, design41.startKm + design41.sections.at(-1).to] : base ? [0, s.at(-1).d] : null;
  const F = avg.slice(), Bk = avg.slice();
  for (let i = 1; i < n; i++) F[i] = clamp(avg[i], F[i - 1] - g, F[i - 1] + g);
  for (let i = n - 2; i >= 0; i--) Bk[i] = clamp(avg[i], Bk[i + 1] - g, Bk[i + 1] + g);
  for (let i = 0; i < n; i++) {
    const diff = sm[i] - (F[i] + Bk[i]) / 2;
    // Embankments up to 25 m and cuttings up to 40 m count as at-grade construction.
    const type = s[i].e <= 0 || diff < -25 ? 'viaduct' : diff > 40 ? (e.tunnels ? 'tunnel' : 'mountain') : 'surface';
    parts[type] = (parts[type] ?? 0) + 1;
    types.push(own && s[i].d >= own[0] && s[i].d <= own[1] ? null : type);
  }
  // Where each kind of section lies, as map lines (tap a legend entry to see them).
  const runs = {};
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && types[j + 1] === types[i]) j++;
    if (types[i]) (runs[types[i]] ??= []).push(s.slice(Math.max(0, i - 1), Math.min(n, j + 2)).map((v) => v.p));
    i = j + 1;
  }
  if (base) {
    const cum = f._cum, piece = (a, b) => [along(f.geometry.coordinates, cum, a), ...f.geometry.coordinates.filter((_, i) => cum[i] > a && cum[i] < b), along(f.geometry.coordinates, cum, b)];
    const built = [...base.bridges.map((q) => ['viaduct', ...q]), ...(base.from == null ? [] : [base, ...(base.more ?? [])]).map((q) => ['tunnel', q.from, q.to])].sort((a, b) => a[1] - b[1]);
    let d = 0;
    for (const [type, a, b] of [...built, ['', cum.at(-1), cum.at(-1)]]) {
      if (a - d > 0.02) (runs.surface ??= []).push(piece(d, a));
      if (type) (runs[type] ??= []).push(piece(a, b));
      d = b;
    }
  } else if (own) for (const q of design41.sections) {
    const at = (km) => Math.round((km * 1000) / design41.stepM);
    (runs[{ bridge: 'viaduct', tunnel: 'tunnel', ground: 'surface' }[q.type]] ??= []).push(design41.points.slice(at(q.from), at(q.to) + 1).map((v) => v.slice(0, 2)));
  }
  f._secs = runs;
  // Shares of the sampled points, applied to the route's measured length.
  for (const key of Object.keys(parts)) parts[key] = (parts[key] / n) * km;
  // Use the precomputed construction mix (tools/build-numbers.mjs) when there is one, so this card, the lists
  // and Plan in numbers all show the same cost. The live profile still places the sections on the map.
  const pre = numbers?.routes[p.id];
  if (pre) {
    for (const key of Object.keys(parts)) delete parts[key];
    Object.assign(parts, pre);
  }
  const mid = Object.entries(parts).reduce((sum, [key, len]) => sum + len * (e.cost[key] ?? e.cost.surface), 0);
  const order = ['surface', 'mountain', 'viaduct', 'tunnel'].filter((key) => parts[key] > 0.05);
  f._eng = { kind: k, parts, mid, order };
  const tile = (b, label) => `<div class="tap info" data-act="speed" role="button" tabindex="0"><b>${b}</b><span>${label}</span></div>`;
  const times = [tile(fmtMin(km / e.car), ico('car') + t('eng.car'))];
  if (e.train) times.push(tile(fmtMin(km / e.train), ico('train') + t('eng.train')));
  return `<section class="block eng">
    <h3>${t('eng.title')}</h3>
    <p class="eng-spec">${esc(t(e.spec, railGrade(p)))}</p>
    <div class="bar">${order.map((key) => `<span style="--c:${ENG_COLORS[key]};width:${(parts[key] / km) * 100}%" title="${t(`eng.${key}`)}"></span>`).join('')}</div>
    <div class="legend-row legs" title="${esc(t('ex.sec'))}">${order.map((key) => `<button class="leg" data-act="sec" data-k="${key}" style="--c:${ENG_COLORS[key]}"><i></i>${t(`eng.${key}`)} ${fmtKm(parts[key])}</button>`).join('')}</div>
    <div class="eng-tiles">
      <div class="cost tap info" data-act="cost" role="button" tabindex="0"><b>${fmtRange(mid * 0.7, mid * 1.5)}</b><span>${ico('coin')}${t('eng.cost')}</span></div>
      ${times.join('')}
    </div>
    ${costNote()}
  </section>`;
}

function glanceHTML(f, conns) {
  const p = f.properties;
  const st = stats.places[p.id];
  const here = f.geometry.coordinates;
  let hosp = null, hospId = null;
  for (const h of dev?.features ?? []) {
    if (h.properties.kind !== 'hospital') continue;
    const d = haversine(here, h.geometry.coordinates);
    if (hosp == null || d < hosp) [hosp, hospId] = [d, h.properties.id];
  }
  const key = norm(p.name.replace(/\s*\(.*\)$/, '').split(/\s*[—\/·]\s*/)[0]);
  const planned = (dev?.features ?? []).filter((d) => d.properties.status === 'proposed' && d.geometry.type === 'Point' && d.properties.place && norm(d.properties.place).startsWith(key) && haversine(here, d.geometry.coordinates) < 20).slice(0, 8);
  const seen = planned.filter((d) => picOf(d.properties)), chips = planned.filter((d) => !picOf(d.properties));
  return `<div class="glance">
    <div class="eng-tiles three">
      ${[['p5', 'city.p5'], ['p10', 'city.p10'], ['p25', 'city.p25']].map(([k, l]) => `<div class="tap info" data-act="people" role="button" tabindex="0"><b>${fmtPeople(st[k])}</b><span>${ico('people')}${t(l)}</span></div>`).join('')}
    </div>
    <div class="facts">
      ${factHTML(p.dept ?? '—', t('fact.dept'), p.dept ? 'dept' : null, '', 'mapf')}
      ${factHTML(conns.length, t('city.routes'), conns.length ? 'routes' : null, '', 'road')}
      ${factHTML(hosp == null ? '—' : fmtKm(hosp), t('city.hospital'), hospId ? 'hospital' : null, hospId ? `data-id="${hospId}"` : '', 'hospital')}
    </div>
    ${band(t('city.planned'), seen.map((d) => ({ key: picOf(d.properties), attrs: `data-item="${d.properties.id}"`, name: esc(t(`kind.${d.properties.kind}`)), sub: statusLabel(d.properties) })))}
    ${chips.length ? `${seen.length ? '' : `<h3>${t('city.planned')}</h3>`}<div class="chips planned">${chips.map((d) => `<button class="chip" data-id="${d.properties.id}" style="--c:${devColorOf(d.properties)}"><i></i>${esc(t(`kind.${d.properties.kind}`))}</button>`).join('')}</div>` : ''}
  </div>`;
}

// ===========================================================================
// Tappable details: explanations, highlights, shortcuts
// ===========================================================================
const EMPTY = { type: 'FeatureCollection', features: [] };

// A fact tile. act: what a tap does (info = explain, nav = open something, copy = copy the value).
function factHTML(v, label, act, extra = '', icon = null) {
  if (icon) label = `${ico(icon)}${label}`;
  const kind = { dept: 'nav', routes: 'nav', hospital: 'nav', copy: 'copy' }[act] ?? 'info';
  const attrs = act ? ` class="fact tap ${kind}" data-act="${act}" role="button" tabindex="0" ${extra}` : ' class="fact"';
  return `<div${attrs}><b title="${esc(v)}">${esc(v)}</b><span>${label}</span></div>`;
}

// Opens a short explanation right under the row of tiles or tags that was tapped; tapping again closes it.
function explainAt(x, key, html) {
  const host = x.closest('.facts, .badges, .eng-tiles, .legend-row') ?? x.parentElement;
  const next = host.nextElementSibling;
  host.querySelectorAll('.on').forEach((n) => n.classList.remove('on'));
  if (next?.classList.contains('explain')) {
    const same = next.dataset.k === key;
    next.remove();
    if (same) return;
  }
  host.insertAdjacentHTML('afterend', `<div class="explain" data-k="${key}">${html}</div>`);
  x.classList.add('on');
}

// The details card is re-filled for every item, so its listeners are attached once and read the current item.
function wireActs(el, f) {
  el._actItem = f;
  if (el._actWired) return;
  el._actWired = true;
  const run = (x) => onAct(x, el._actItem, el);
  el.addEventListener('click', (e) => {
    const x = e.target.closest('[data-act]');
    if (x && el.contains(x)) run(x);
  });
  el.addEventListener('keydown', (e) => {
    const x = e.target.closest?.('[data-act][role="button"]');
    if (x && (e.key === 'Enter' || e.key === ' ')) (e.preventDefault(), run(x));
  });
}

function onAct(x, f, el) {
  const p = f.properties;
  const act = x.dataset.act;
  const k = engKind(p);
  if (act === 'copy') {
    const v = x.querySelector('b').textContent;
    navigator.clipboard?.writeText(v).then(() => toast(t('toast.coords')), () => toast(v));
  } else if (act === 'dept') goDept(p.dept);
  else if (act === 'mode') explainAt(x, act, esc(t(ENG[k].spec, railGrade(p))));
  else if (act === 'tier') explainAt(x, act, t(p.tier === 'local' ? 'ex.local' : 'ex.national'));
  else if (act === 'rail') explainAt(x, act, t('ex.rail', railGrade(p)));
  else if (act === 'tunnel') {
    const has = !!f._secs?.tunnel;
    explainAt(x, act, `${t(p.base ? (p.base.length > 2 ? 'ex.tunnelBase2' : 'ex.tunnelBase') : 'ex.tunnel', { name: esc(tunnelName(p.tunnel)) })}${has ? ` ${t('ex.tunnelMap')}` : ''}`);
    if (has) showSec(x.classList.contains('on') ? 'tunnel' : null);
  } else if (act === 'sec') showSec(secShown === x.dataset.k ? null : x.dataset.k, true);
  else if (act === 'cost') explainAt(x, act, costHTML(f));
  else if (act === 'speed') explainAt(x, act, `${t('ex.speed', { car: ENG[k].car })}${ENG[k].train ? ` ${t('ex.speedTrain', { train: ENG[k].train })}` : ''}`);
  else if (act === 'ferry') explainAt(x, act, t('ex.ferry'));
  else if (act === 'people') explainAt(x, act, t('ex.people'));
  else if (act === 'routes') (el.querySelector('#conns') ?? el.querySelector('.list'))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  else if (act === 'hospital') select(x.dataset.id);
}

function costHTML(f) {
  const { kind, parts, mid, order } = f._eng;
  const c = ENG[kind].cost;
  const rows = order.map((key) => {
    const per = c[key] ?? c.surface;
    return `<tr><td><i style="--c:${ENG_COLORS[key]}"></i>${t(`eng.${key}`)}</td><td>${fmtKm(parts[key])}</td><td>× $${per} M/km</td><td>${fmtMoney(parts[key] * per)}</td></tr>`;
  }).join('');
  return `<table class="calc">${rows}<tr class="total"><td colspan="3">${t('ex.costTotal')}</td><td>${fmtMoney(mid)}</td></tr></table><p>${t('ex.costRange')}</p>`;
}

// Highlight layers: 'hl' for pages (lists, trips, the tour), 'sec' for one kind of construction on a route.
function addHighlightLayers() {
  map.addSource('hl', { type: 'geojson', data: EMPTY });
  map.addSource('sec', { type: 'geojson', data: EMPTY });
  const lineL = { type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' } };
  map.addSource('today', { type: 'geojson', data: EMPTY });
  map.addLayer({ id: 'today-line', type: 'line', source: 'today', layout: { 'line-join': 'round' }, paint: { 'line-color': '#FCA5A5', 'line-width': 3, 'line-opacity': 0.9, 'line-dasharray': [2, 1.6] } }, 'sel-glow');
  map.addLayer({ ...lineL, id: 'hl-glow', source: 'hl', filter: isLine, paint: { 'line-color': ['get', 'c'], 'line-width': widthPlus(12), 'line-blur': 7, 'line-opacity': 0.55 } }, 'sel-glow');
  map.addLayer({ ...lineL, id: 'hl-line', source: 'hl', filter: isLine, paint: { 'line-color': ['get', 'c'], 'line-width': widthPlus(2.5) } }, 'sel-glow');
  map.addLayer({ id: 'hl-point', type: 'circle', source: 'hl', filter: isPoint, paint: { 'circle-radius': 10, 'circle-color': ['get', 'c'], 'circle-opacity': 0.3, 'circle-stroke-color': ['get', 'c'], 'circle-stroke-width': 2.5 } });
  map.addLayer({ ...lineL, id: 'sec-glow', source: 'sec', paint: { 'line-color': ['get', 'c'], 'line-width': 18, 'line-blur': 9, 'line-opacity': 0.7 } });
  map.addLayer({ ...lineL, id: 'sec-line', source: 'sec', paint: { 'line-color': ['get', 'c'], 'line-width': 6 } });
}
const SAT_INK = { '#14171C': '#ffffff', ...Object.fromEntries(Object.values(ROUTE_GROUPS).map((g) => [g.map, g.sat])) };
function setHL(feats = [], color) {
  // Remembered, so a change of map style can redraw it in the right ink.
  setHL.last = [feats, color];
  const sat = state.base === 'satellite';
  const inkOf = (c) => (sat ? SAT_INK[c] ?? c : c);
  const ids = feats.filter((f) => f.geometry.type === 'LineString').map((f) => f.properties.id ?? f.properties.of).filter((v) => v != null);
  if (state.selected == null) setDim(ids.length ? ids : null);
  map.getSource('hl')?.setData({ type: 'FeatureCollection', features: feats.map((f) => ({ type: 'Feature', geometry: f.geometry, properties: { id: f.properties.id ?? f.properties.of ?? -1, category: f.properties.category, c: inkOf(color ?? f.properties.c ?? colorOf(f.properties) ?? (devById.has(f.properties.id) ? devColorOf(f.properties) : null) ?? '#14171C') } })) });
}
function fitFeats(feats, opts = {}) {
  const b = bboxOf(feats.flatMap((f) => flatCoords(f.geometry)));
  if (!Number.isFinite(b[0])) return;
  fitView([[b[0], b[1]], [b[2], b[3]]], { padding: pad(), maxZoom: 12, pitch: state.terrain ? 30 : 0, bearing: 0, ...MOVE, ...opts });
}

let secShown = null;
function showSec(k, move = false) {
  secShown = k;
  const f = state.selected != null && byId?.get(state.selected);
  const runs = k && f?._secs?.[k];
  map.getSource('sec')?.setData(runs ? { type: 'FeatureCollection', features: runs.map((c) => ({ type: 'Feature', properties: { c: secColor(k) }, geometry: { type: 'LineString', coordinates: c } })) } : EMPTY);
  document.querySelectorAll('#detail .leg').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
  if (runs && move) fitFeats(runs.map((c) => ({ geometry: { type: 'LineString', coordinates: c } })), { maxZoom: 13 });
}

// ===========================================================================
// Smart zoom button
// ===========================================================================
function updateZoomToggle() {
  const b = $('#btnZoomT');
  if (!b) return;
  const zoomIn = map.getZoom() < ZOOM_SPLIT;
  b.innerHTML = zoomIn ? ICONS.zoom : ICONS.zoomOut;
  b.title = t(zoomIn ? 'ctl.zoomIn' : 'ctl.zoomOut');
  b.setAttribute('aria-label', b.title);
}
function zoomToggle() {
  stopFly();
  if (map.getZoom() < ZOOM_SPLIT) {
    const f = state.selected != null && (byId?.get(state.selected) ?? devById.get(state.selected));
    const center = f ? (f.geometry.type === 'Point' ? f.geometry.coordinates : nearestPointOn(flatCoords(f.geometry), [map.getCenter().lng, map.getCenter().lat])) : map.getCenter();
    map.flyTo({ center, zoom: clamp(map.getZoom() + 2.5, 9.5, 12), pitch: state.terrain ? 45 : 0, padding: pad(), ...MOVE });
  } else {
    fitView(HAITI_BOUNDS, { padding: homePad(), pitch: state.terrain ? 38 : 0, bearing: 0, ...MOVE });
  }
}

// ===========================================================================
// Pages in the panel: lists, trip planner, plan in numbers. Each has its own Back step.
// ===========================================================================
let numbers = null;
// Today's road for each rail + highway corridor (tools/build-today.mjs): the "Why this corridor" box.
let today = null;
getJSON('data/today.json').then((d) => {
  today = d.routes;
  refreshTimes();
}).catch(() => {});
const numbersReady = getJSON('data/numbers.json').then((d) => {
  numbers = d;
  refreshTimes();
}).catch(() => {});

// Times and costs arrive a moment after the map: fill them in wherever they are on screen.
function refreshTimes() {
  if (!lines) return;
  if (state.selected != null && lines.isRail(byId.get(state.selected) ?? { properties: {}, geometry: {} })) renderDetail(byId.get(state.selected));
  else if (['routes', 'numbers', 'tunnels', 'exp'].includes(state.page)) renderPage(state.page, { move: false });
  else if (!state.page) renderHome();
}

// Draw a page (null: none). Departments, lists and trips also mark the map.
function renderPage(name, { move = true } = {}) {
  const box = $('#page');
  state.page = name;
  const i = (name ?? '').indexOf(':');
  const type = i < 0 ? name : name.slice(0, i);
  const key = i < 0 ? '' : name.slice(i + 1);
  state.dept = type === 'dept' ? key : type === 'coll' ? key.split('@')[1] ?? null : null;
  setHL([]);
  showSec(null);
  setToday(null);
  applyFilters();
  applyDevFilters();
  const page = PAGES[type];
  box.innerHTML = page?.html?.(key) ?? '';
  if (page) layoutForPad();
  page?.mark?.(key);
  page?.wire?.(box, key, move);
}
// The camera asks how wide the page is, so it has to be on screen before the map moves.
const layoutForPad = () => (document.body.dataset.view = 'page');
const closeBtn = () => `<button class="round-btn page-close" data-close aria-label="${t('tour.close')}" title="${t('tour.close')}">${ICONS.close}</button>`;

// A long list inside a card shows its first few rows; "See all N" opens the rest in place (nothing is removed).
function listMore(feats, n = 5) {
  if (feats.length <= n + 1) return `<ul class="list">${feats.map((f) => itemHTML(f)).join('')}</ul>`;
  return `<ul class="list more-list">${feats.map((f, i) => (i < n ? itemHTML(f) : itemHTML(f).replace(/^<li/, '<li data-more hidden'))).join('')}</ul>
    <button class="layer-more see-all" data-n="${feats.length}">${esc(t('list.seeAll', { n: feats.length }))}${ICONS.chevDown}</button>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.see-all');
  if (!b) return;
  const ul = b.previousElementSibling;
  const open = !b.classList.contains('open');
  ul.querySelectorAll('[data-more]').forEach((li) => (li.hidden = !open));
  b.classList.toggle('open', open);
  b.innerHTML = `${esc(open ? t('list.fewer') : t('list.seeAll', { n: b.dataset.n }))}${ICONS.chevDown}`;
});
// Cost estimates always say plainly what they are; the longer explanation is one tap away.
const costNote = (style = '') => `<details class="source cost-note" ${style ? `style="${style}"` : ''}><summary>${t('eng.costShort')} <span class="i-dot">i</span></summary>${t('eng.costNote')}</details>`;

// "Why this corridor": the same trip on today's roads next to the plan, with the main reason in plain words
// (tunnels instead of climbing, a more direct line, or the same line made faster). Rail + highway corridors only.
function whyHTML(f) {
  const p = f.properties;
  const r = today?.[p.id];
  if (p.mode !== RAIL_MODE || !r || r.snapKm > 3 || !p.km) return '';
  const e = ENG.rail;
  const car = p.km / e.car, train = p.km / e.train, now = r.min / 60;
  const shorter = Math.round((1 - p.km / r.km) * 100);
  const sec = numbers?.routes[p.id] ?? {};
  const tunnel = sec.tunnel ?? 0, viaduct = sec.viaduct ?? 0;
  const base = numbers?.base?.[p.id], tens = (m, up) => (Math[up ? 'ceil' : 'round'](m / 10) * 10).toLocaleString(locale());
  let reason;
  if (base) reason = t(base.more ? (base.one ? 'why.base2' : 'why.base2b') : base.to - base.from < 2 ? 'why.baseShort' : 'why.base', { peak: tens(base.peak), tunnel: fmtKm(tunnel), saved: fmtKm(Math.round(r.km - p.km)), high: tens(base.high, true), ...(base.one && { more: fmtKm(base.one.km - p.km), top: tens(base.one.high, true) }) }); // one: the way with the first tunnel only
  else if (numbers?.valley?.[p.id]) reason = t(numbers.valley[p.id].coast ? 'why.coast' : 'why.valley', { high: tens(numbers.valley[p.id].high, true) });
  else if (tunnel >= 5) reason = t('why.tunnels', { tunnel: fmtKm(tunnel), viaduct: fmtKm(viaduct) });
  else if (shorter >= 15) reason = t('why.direct', { n: (r.km / r.crowKm).toLocaleString(locale(), { maximumFractionDigits: 1 }) });
  else reason = t('why.same');
  const climb = r.topM >= 300 ? t('why.climb', { top: r.topM.toLocaleString(locale()), climb: r.climbM.toLocaleString(locale()) }) : '';
  return `<section class="block why"><h3>${t('route.time')}</h3>
    ${lines.bars([{ cls: 'today', label: t('board.today'), h: now }, { cls: 'car', label: t('board.car'), h: car }, { cls: 'train', label: t('board.plan'), h: train }])}
    ${now > train ? `<p class="gain">${t('route.saved', { time: fmtMin(now - train) })}</p>` : ''}
    <p>${shorter >= 5 && !base ? `${t('why.shorter', { n: shorter })} ` : ''}${climb} ${reason}</p>
    <button class="text-btn" id="btnWhyToday">${t('why.show')}</button>
    <p class="source">${t('why.note')}</p>
  </section>`;
}
// Draw today's road for a corridor on the map (live OSRM route, the same dashed line as Plan a trip).
async function showTodayRoad(f) {
  const c = f.geometry.coordinates;
  const [a, b] = [c[0], c.at(-1)].map((p) => p.map((v) => v.toFixed(5)).join(','));
  try {
    const res = await fetch(`https://routing.openstreetmap.de/routed-car/route/v1/driving/${a};${b}?overview=simplified&geometries=geojson`);
    const j = await res.json();
    if (j.code !== 'Ok' || state.selected !== f.properties.id) return;
    setToday(j.routes[0].geometry);
    showMap();
    const all = [...c, ...j.routes[0].geometry.coordinates];
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    fitView([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: pad(), maxZoom: 12, pitch: 0, bearing: 0, ...MOVE });
  } catch {
    /* routing server unavailable: nothing to draw */
  }
}

// The same Back button everywhere: item cards, pages and departments.
const backBtn = () => `<button class="back-btn" data-back>${ICONS.back}<span>${t('btn.back')}</span></button>`;

// ---------- Lists ----------
const ISLAND_RX = /vache|cayemite|tortue|gonave/;
// "Find by type": every main kind of place, in the plan and in today's infrastructure, as one list each
// (like a department's towns). `plan`: plan categories; `dev`: development kinds, in the order they are listed.
const GROUPS = [
  { k: 'airports', icon: 'plane', theme: 'air', dev: ['airportIntl', 'airportHub', 'airportNew', 'airportUpgrade', 'airfield'] },
  { k: 'ports', icon: 'anchor', cat: 'terminal', dev: ['portHub', 'port', 'dryPort'], plan: ['terminal'] },
  { k: 'stations', icon: 'station', cat: 'station', plan: ['station'] },
  { k: 'cities', icon: 'city', cat: 'city', plan: ['city', 'town'] },
  { k: 'hospitals', icon: 'hospital', theme: 'health', dev: ['healthGap', 'hospital'] },
  { k: 'universities', icon: 'people', theme: 'connectivity', dev: ['university'] },
  { k: 'energy', icon: 'bolt', theme: 'energy', types: true, dev: ['hydro', 'solar', 'wind', 'microgrid', 'plant', 'dam', 'lignite', 'oilZone', 'oil', 'tarSand'] },
  { k: 'minerals', icon: 'mountain', theme: 'mining', types: true, dev: ['gold', 'goldCopper', 'copper', 'silver', 'nickel', 'bauxite', 'limestonePure', 'marble', 'granodiorite', 'cement', 'clay', 'gypsum', 'pozzolan', 'silicaSand', 'aggregate', 'phosphate', 'salt', 'lignite', 'hotSpring', 'mineralBelt'] },
  { k: 'water', icon: 'drop', theme: 'water', dev: ['waterPlant', 'sewagePlant'] },
  { k: 'bridges', icon: 'bridge', cat: 'bridge', plan: ['bridge', 'rivercross'] },
  { k: 'tolls', icon: 'coin', cat: 'toll', plan: ['toll'] },
  { k: 'borders', icon: 'flag', theme: 'economy', dev: ['borderZone'] },
  { k: 'security', icon: 'shield', theme: 'strategic', dev: ['securityPost', 'coastGuard', 'defenceBase'] },
  { k: 'farming', icon: 'leaf', theme: 'agri', dev: ['agriHub', 'researchAgri'] },
];
const groupColor = (g) => (g.cat ? CATS[g.cat].color : DEV_THEMES[g.theme]);
// A site that holds both gold and copper is listed under each of them.
const TYPE_ALSO = { gold: ['goldCopper'], copper: ['goldCopper'] };
const groupOf = (k) => GROUPS.find((x) => k.split('~')[0] === `g-${x.k}`);
function typeFeats(feats, kind) {
  const kinds = [kind, ...(TYPE_ALSO[kind] ?? [])];
  return feats.filter((f) => kinds.includes(f.properties.kind));
}
// The type buttons on top of a group page (Gold 12, Copper 9…), counted inside the open department if any.
function groupTypes(g, feats) {
  const kinds = g.dev.filter((k) => k !== 'goldCopper');
  return kinds.map((k) => [k, typeFeats(feats, k).length]).filter(([, n]) => n);
}
const typeIco = (g, kind) => (KIND_STYLE[kind] ? devIco({ kind }) : ico(THEME_ICON[g.theme]));
function groupFeats(g, dept) {
  const order = [...(g.plan ?? []), ...(g.dev ?? [])];
  const rank = (f) => order.indexOf(f.properties.category ?? f.properties.kind);
  const people = (f) => stats?.places[f.properties.id]?.p5 ?? 0;
  const feats = [
    ...plan.features.filter((f) => g.plan?.includes(f.properties.category)),
    ...(dev?.features ?? []).filter((f) => g.dev?.includes(f.properties.kind) && (f.properties.name || f.properties.status !== 'existing')),
  ].filter((f) => !dept || f.properties.dept === dept);
  const name = (f) => (devById.has(f.properties.id) ? devName(f.properties) : displayName(f.properties));
  return feats.sort((a, b) => rank(a) - rank(b) || people(b) - people(a) || name(a).localeCompare(name(b)));
}
function collSet(key) {
  const [k, dept] = key.split('@');
  const cat = (f) => f.properties.category;
  let feats;
  const g = groupOf(k);
  if (g) {
    const kind = k.split('~')[1];
    return kind ? typeFeats(groupFeats(g, dept), kind) : groupFeats(g, dept);
  }
  if (k.startsWith('kind-')) return (dev?.features ?? []).filter((f) => f.properties.kind === k.slice(5) && f.properties.status === 'proposed' && (!dept || f.properties.dept === dept)).sort((a, b) => devName(a.properties).localeCompare(devName(b.properties)));
  if (k === 'trunks') feats = plan.features.filter((f) => ['corridor', 'trunk'].includes(cat(f)));
  else if (k === 'rings') feats = plan.features.filter((f) => cat(f) === 'ring');
  else if (k === 'stations') feats = plan.features.filter((f) => cat(f) === 'station');
  else if (k === 'islands') feats = plan.features.filter((f) => ['bridge', 'ferry', 'terminal'].includes(cat(f)) || (cat(f) === 'corridor' && ISLAND_RX.test(norm(`${f.properties.name} ${f.properties.original}`))));
  else feats = plan.features.filter((f) => cat(f) === k.replace(/^cat-/, ''));
  if (dept) feats = feats.filter((f) => f.properties.dept === dept);
  return feats.sort((a, b) => (a.properties.tier === 'local') - (b.properties.tier === 'local') || a.properties.sort - b.properties.sort || (b.properties.km ?? 0) - (a.properties.km ?? 0));
}
function collText(key) {
  const [k, dept] = key.split('@');
  if (k.startsWith('g-')) {
    const [gk, kind] = k.slice(2).split('~');
    const title = kind ? `${t(`kind.${kind}`)}` : t(`grp.${gk}`);
    return { title: dept ? `${title} · ${dept}` : title, note: '', up: kind ? t(`grp.${gk}`) : '' };
  }
  if (k.startsWith('kind-')) return { title: `${t(`kind.${k.slice(5)}`)}${dept ? ` · ${dept}` : ''}`, note: t('dev.screening') };
  const named = ['trunks', 'rings', 'stations', 'islands'].includes(k);
  const c = k.replace(/^cat-/, '');
  const title = named ? t(`coll.${k}`) : catLabel(c);
  return { title: dept ? `${title} · ${dept}` : title, note: named ? t(`coll.${k}.note`) : catHint(c) };
}
// A long "Find by type" list is split by department, in the order of the department buttons.
function collListHTML(key, feats) {
  // One type (e.g. Gold) is always split by department, so you see at once where it is found.
  const byDept = key.includes('~') ? feats.length > 0 : feats.length > 15;
  if (!/^(g|kind)-/.test(key) || key.includes('@') || !byDept) return `<ul class="list">${feats.map((f) => itemHTML(f)).join('')}</ul>`;
  const by = new Map();
  for (const f of feats) {
    const d = f.properties.dept ?? '';
    if (!by.has(d)) by.set(d, []);
    by.get(d).push(f);
  }
  const names = [...by.keys()].sort((a, b) => (!a) - (!b) || a.localeCompare(b));
  return names.map((d) => `<h3>${esc(d || t('grp.noDept'))} · ${by.get(d).length}</h3><ul class="list">${by.get(d).map((f) => itemHTML(f)).join('')}</ul>`).join('');
}
// ---------- Tunnels ----------
// Every tunnel of 1 km or more on the numbered routes (data/numbers.json, worked out from the terrain), by route and
// in the direction the route is named. Tap one to ride the train through it.
let tunnelRows = [];
function tunnelList() {
  if (!numbers?.tunnels) return [];
  return lines.rail().map((f) => {
    const T = lines.track(f), total = T._cum.at(-1), rev = T !== f, stops = lines.line(f).stops;
    const list = numbers.tunnels.filter((x) => x.route === f.properties.id)
      .map((x) => ({ f, km: x.km, from: rev ? total - x.to : x.from, to: rev ? total - x.from : x.to }))
      .sort((a, b) => a.from - b.from);
    list.forEach((x, i) => {
      const mid = (x.from + x.to) / 2;
      x.n = i + 1;
      x.a = stops.filter((q) => q.d <= mid).at(-1)?.name ?? stops[0].name;
      x.b = stops.find((q) => q.d > mid)?.name ?? stops.at(-1).name;
    });
    return { f, list };
  }).filter((g) => g.list.length);
}
// The stretch of a route between two distances, as a map line.
function stretch(f, from, to) {
  const T = lines.track(f), c = T.geometry.coordinates;
  return { type: 'Feature', properties: { c: secColor('tunnel') }, geometry: { type: 'LineString', coordinates: [along(c, T._cum, from), ...c.filter((_, i) => T._cum[i] > from && T._cum[i] < to), along(c, T._cum, to)] } };
}
function tunnelsHTML() {
  const groups = tunnelList();
  tunnelRows = groups.flatMap((g) => g.list);
  let i = 0;
  return `${headOf('tunnel', t('tunnels.title'))}<h2>${t('tunnels.title')}</h2>
    <p class="sub">${numbers ? t('coll.count', { n: tunnelRows.length }) : t('num.loading')}</p></header>
    <p class="lead">${t('tunnels.sub')}</p>
    ${groups.map(({ f, list }) => `<h3 class="tun-head">${lines.no(f.properties.id)}<span>${esc(lines.title(f).text)}</span></h3>
    <ul class="kinds tunnels">${list.map((x) => `<li><button data-tunnel="${i++}"><span class="ico-c">${ico('train')}</span><span class="t"><b>${t('tunnels.n', { n: x.n })}</b><small>${esc(x.a)} – ${esc(x.b)}</small></span><span class="k">${fmtKm(x.km)}</span>${ICONS.chev}</button></li>`).join('')}</ul>`).join('')}
    <p class="source">${t('tunnels.note')}</p>`;
}
function wireTunnels(box, key, move) {
  box.querySelectorAll('[data-tunnel]').forEach((b) => (b.onclick = () => rideTunnel(tunnelRows[b.dataset.tunnel])));
  if (move) homeView();
}
const rideTunnel = (x) => flyAlong(x.f, { ...x, name: t('tunnels.n', { n: x.n }), label: `${t('tunnels.n', { n: x.n })} · ${fmtKm(x.km)}` });
const markTunnels = () => map.getSource('sec')?.setData({ type: 'FeatureCollection', features: tunnelRows.map((x) => stretch(x.f, x.from, x.to)) });
// ---------- 3D experience: every 3D ride and place, one tap away ----------
function expCards() {
  modelPlaces ??= plan && dev ? resolveModelPlaces() : null;
  const at = (type) => modelPlaces?.find((p) => p.type === type);
  const station = plan.features.find((f) => f.properties.name === MODEL_SITE.station && f.geometry.type === 'Point');
  const site = (type) => at(type)?.item;
  const t41 = tunnelList().find((g) => g.f.properties.id === 41)?.list[0];
  const place = (key, f, name) => f && { key, name: t(`exp.${key}`), sub: name ?? devName(f.properties), walk: at(key)?.walk && (() => startWalk(key)), go: () => (select(f.properties.id, { move: false }), orbit3D(f)) };
  return {
    rides: [
      { key: 'bridge', name: t('exp.bridge'), sub: `${t('route.n', { n: 41 })} · 940 m`, go: () => (select(41, { move: false }), openCap3d('ride')) },
      t41 && { key: 'tunnel', name: t('exp.tunnel'), sub: `${t('route.n', { n: 41 })} · ${fmtKm(t41.km)}`, go: () => rideTunnel(t41) },
      // The car ride's card. To take it out: this line, 'pic.road' in i18n-net.js and assets/pics/road-*.webp.
      byId.has(30) && { key: 'road', name: t('road.go'), sub: `${t('route.n', { n: 30 })} · ${lines.title(byId.get(30)).text}`, go: () => (select(30), go({ page: state.page, sel: 30, ov: 'road' }, { move: false })) },
      site('town') && { key: 'walk', name: t('exp.walk'), sub: devName(site('town').properties), go: () => startWalk('town') },
    ].filter(Boolean),
    places: [place('station', station, station && displayName(station.properties)), ...['town', 'clinic', 'campus', 'drink', 'farm', 'airport', 'ship', 'dam', 'wind', 'solar', 'water'].map((k) => place(k, site(k)))].filter(Boolean),
  };
}
function expHTML() {
  const { rides, places } = expCards();
  // walk and station keep their own card: the station card opens Gonaïves, so it shows Gonaïves
  const card = (c) => `<button class="x3d-card" data-x3d="${c.key}">${['walk', 'station'].includes(c.key) ? `<img src="assets/cards/${c.key}.jpg?v=1" alt="" width="640" height="400" loading="lazy">` : pic(c.key)}<b>${esc(c.name)}</b><small>${esc(c.sub)}</small></button>`;
  const spot = (c) => (c.walk ? `<div class="x3d-spot">${card(c)}<button class="x3d-walk" data-x3dwalk="${c.key}" aria-label="${esc(`${t('walk.here')}: ${c.name}`)}">${ico('walk')} ${t('walk.go')}</button></div>` : card(c));
  const row = (page, icon, name, n) => `<li><button data-page="${page}" style="--c:${CATS.corridor.color}"><span class="ico-c">${ico(icon)}</span><b>${esc(name)}</b><span class="k">${n}</span>${ICONS.chev}</button></li>`;
  return `<div class="page-head"><h2>${t('exp.title')}</h2>${closeBtn()}</div>
    <p class="lead">${t('exp.sub')}</p>
    <h3>${t('exp.rides')}</h3>
    <div class="x3d-grid">${rides.map(card).join('')}</div>
    <ul class="kinds">${numbers?.tunnels ? row('tunnels', 'tunnel', t('exp.allTunnels'), numbers.tunnels.length) : ''}${row('routes', 'train', t('exp.allRoutes'), lines.rail().length)}</ul>
    <h3>${t('exp.places')}</h3>
    <div class="x3d-grid">${places.map(spot).join('')}</div>
    <p class="source">${t('exp.note')}</p>
    <p class="source">© OpenStreetMap · <a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX (modified Copernicus Sentinel data 2016 &amp; 2017), CC BY 4.0 · <a href="https://github.com/dvictor2/haiti-infrastructure-map/blob/main/ASSET_CREDITS.md" target="_blank" rel="noopener">3D models: 3DAssets.dev, Poly Haven (CC0), Sketchfab artists (CC BY 4.0)</a></p>`;
}
function wireExp(box, key, move) {
  box.querySelectorAll('[data-x3d]').forEach((b) => (b.onclick = () => {
    const { rides, places } = expCards();
    [...rides, ...places].find((c) => c.key === b.dataset.x3d)?.go();
  }));
  box.querySelectorAll('[data-x3dwalk]').forEach((b) => (b.onclick = () => startWalk(b.dataset.x3dwalk)));
  if (move) homeView();
}
const PAGES = {
  exp: { html: expHTML, wire: wireExp },
  tunnels: { html: tunnelsHTML, wire: wireTunnels, mark: markTunnels },
  coll: {
    html(key) {
      const feats = collSet(key);
      const { title, note, up } = collText(key);
      const km = feats.reduce((s, f) => s + (f.geometry.type === 'LineString' ? ownKm(f) : 0), 0);
      const [k, dept] = key.split('@');
      const g = groupOf(k);
      const inDepts = k.includes('~') && !dept ? new Set(feats.map((f) => f.properties.dept).filter(Boolean)).size : 0;
      const types = g?.types && !k.includes('~') ? groupTypes(g, feats) : [];
      const picture = k.startsWith('kind-') ? picOfKind(k.slice(5)) : /^(cat-station|stations|g-stations)$/.test(k) ? 'station' : null;
      return `${headOf(picture, title, lookOnly(k.slice(5)))}<h2>${esc(title)}</h2>
        <p class="sub">${up ? `${esc(up)} · ` : ''}${t('coll.count', { n: feats.length })}${km ? ` · ${fmtKm(km)}` : ''}${inDepts ? ` · ${t('grp.inDepts', { n: inDepts })}` : ''}</p></header>
        ${note ? `<p class="lead">${esc(note)}</p>` : ''}
        ${types.length > 1 ? `<h3>${t('grp.types')}</h3><div class="chips" id="typeChips">${types.map(([kind, n]) => `<button class="chip type-chip kind-chip" data-kind="${kind}" style="--c:${KIND_STYLE[kind]?.c ?? groupColor(g)}">${typeIco(g, kind)}${esc(t(`kind.${kind}`))}<small>${n}</small></button>`).join('')}</div>` : ''}
        ${g && !k.includes('~') && new Set((g.dev ?? []).map(picOfKind).filter(Boolean)).size > 1 ? plannedBand(dept, g.dev) : ''}
        ${collListHTML(key, feats)}`;
    },
    mark(key) {
      const g = groupOf(key.split('@')[0]);
      setHL(collSet(key), g && !g.types ? groupColor(g) : undefined);
    },
    wire(box, key, move) {
      const [k, dept] = key.split('@');
      if (move) fitFeats(collSet(key));
      box.querySelectorAll('.kind-chip').forEach((b) => (b.onclick = () => openPage(`coll:${k}~${b.dataset.kind}${dept ? `@${dept}` : ''}`)));
    },
  },
  routes: { html: routesHTML, wire: wireRoutes },
  places: { html: placesHTML, wire: (box, key, move) => move && homeView() },
  dept: { html: deptHTML, wire: wireDept },
  numbers: { html: numbersHTML, wire: wireNumbers },
  trip: { html: tripHTML, wire: wireTrip, mark: () => $('#tripOut') && runTrip(false) },
  dev: { wire: (box, key, move) => move && fitView(HAITI_BOUNDS, { padding: homePad(), pitch: state.terrain ? 30 : 0, bearing: 0, ...MOVE }) },
};

// ---------- Plan in numbers ----------
const ownMid = (f) => routeMid(f) - (numbers?.shared?.[f.properties.id] ? routeMid(f, numbers.shared[f.properties.id]) : 0); // without the track of another route
function routeMid(f, parts = numbers?.routes[f.properties.id] ?? { surface: f.properties.km ?? 0 }) {
  const p = f.properties;
  const k = engKind(p);
  if (!k) return 0;
  if (k === 'ferry') return 35;
  const c = ENG[k].cost;
  return Object.entries(parts).reduce((s, [key, len]) => s + len * (c[key] ?? c.surface), 0);
}
const numSort = { key: 'people', dir: -1 };
function numbersHTML() {
  if (!numbers) return `<div class="page-head"><h2>${t('num.title')}</h2>${closeBtn()}</div><p class="note">${t('num.loading')}</p>`;
  const lines = plan.features.filter((f) => f.geometry.type === 'LineString' && ROAD_CATS.includes(f.properties.category));
  let mid = 0;
  const sec = { surface: 0, mountain: 0, viaduct: 0, tunnel: 0 };
  for (const f of lines) {
    mid += ownMid(f);
    for (const [k, v] of Object.entries(numbers.routes[f.properties.id] ?? {})) sec[k] += v - (numbers.shared?.[f.properties.id]?.[k] ?? 0);
  }
  const natKm = lines.filter((f) => f.properties.tier === 'national').reduce((s, f) => s + ownKm(f), 0);
  const localKm = lines.filter((f) => f.properties.tier === 'local').reduce((s, f) => s + ownKm(f), 0);
  const secTot = Object.values(sec).reduce((a, b) => a + b, 0) || 1;
  const order = ['surface', 'mountain', 'viaduct', 'tunnel'].filter((k) => sec[k] > 0.5);
  const tot = catTotals(plan.features);
  const cv = numbers.cover.total;
  const pct = (a, b) => `${Math.round((100 * a) / (b || 1))}%`;
  // Department table
  const names = depts.features.map((f) => f.properties.name);
  const rows = names.map((name) => {
    const feats = lines.filter((f) => f.properties.dept === name);
    const c = numbers.cover[name] ?? {};
    return { name, people: stats.depts[name] ?? c.people ?? 0, km: feats.reduce((s, f) => s + ownKm(f), 0), cost: feats.reduce((s, f) => s + ownMid(f), 0), st: c.people ? c.st5 / c.people : 0 };
  });
  rows.sort((a, b) => (numSort.key === 'name' ? a.name.localeCompare(b.name) * -numSort.dir : (a[numSort.key] - b[numSort.key]) * numSort.dir));
  const between = lines.filter((f) => !f.properties.dept).reduce((s, f) => s + routeMid(f), 0);
  const col = (key, label) => `<th><button data-sort="${key}" class="${numSort.key === key ? 'on' : ''}">${label}${numSort.key === key ? (numSort.dir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`;
  const rings = plan.features.filter((f) => f.properties.category === 'ring');
  const national = rings.filter((f) => f.properties.tier === 'national').length;
  const fig = (b, label, coll) => `<button data-coll="${coll}"><b>${b}</b><span>${label}</span>${ICONS.chev}</button>`;
  return `<div class="page-head"><h2>${t('num.title')}</h2>${closeBtn()}</div>
    <p class="lead">${t('num.sub')}</p>
    <div class="big-fig"><b>${fmtRange(mid * 0.7, mid * 1.5)}</b><span>${t('num.cost')}</span></div>
    ${costNote()}
    <h3>${t('num.network')}</h3>
    <div class="figs">
      ${fig(fmtKm(tot.corridor.km + tot.trunk.km), t('stat.rail'), 'trunks')}
      ${fig(tot.corridor.count, `${esc(catLabel('corridor'))} · ${fmtKm(tot.corridor.km)}`, 'cat-corridor')}
      ${fig(tot.trunk.count, `${esc(catLabel('trunk'))} · ${fmtKm(tot.trunk.km)}`, 'cat-trunk')}
      ${fig(national, t('stat.rings', { n: rings.length - national }), 'rings')}
      ${fig(tot.station.count, t('stat.stations'), 'stations')}
      ${fig(4, t('stat.islands'), 'islands')}
    </div>
    <p class="note">${fmtKm(natKm)} ${t('num.nat')} · ${fmtKm(localKm)} ${t('num.local')}</p>
    <h3>${t('num.people')}</h3>
    ${[[cv.road10, 'num.road10'], [cv.st5, 'num.st5']].map(([v, k]) => `<div class="share"><b>${pct(v, cv.people)}</b><span class="share-line"><i style="width:${pct(v, cv.people)}"></i></span><span>${t(k)}</span></div>`).join('')}
    <h3>${t('num.build')}</h3>
    <div class="bar">${order.map((k) => `<span style="--c:${ENG_COLORS[k]};width:${(sec[k] / secTot) * 100}%"></span>`).join('')}</div>
    <div class="legend-row">${order.map((k) => `<span style="--c:${ENG_COLORS[k]}"><i></i>${t(`eng.${k}`)} ${fmtKm(sec[k])}</span>`).join('')}</div>
    ${band(t('num.build'), [['viaduct', 'bridge', 'data-pic="bridge"'], ['tunnel', 'tunnel', 'data-page="tunnels"']].filter(([k]) => sec[k] > 0.5).map(([k, key, attrs]) => ({ key, attrs, name: fmtKm(sec[k]), sub: t(`eng.${k}`) })), { head: ' ' })}
    <h3>${t('num.byType')}</h3>
    <ul class="list">${ROAD_CATS.map((k) => `<li><button class="item" data-coll="cat-${k}" style="--c:${CATS[k].color}"><span class="ico-c">${ico(CAT_ICON[k])}</span><span class="t"><b>${catLabel(k)}</b><small>${esc(catHint(k))}</small></span><span class="k">${tot[k].count}<small>${fmtKm(tot[k].km)}</small></span></button></li>`).join('')}</ul>
    <h3>${t('num.depts')}</h3>
    <p class="source" style="margin:0 0 6px">${t('num.deptHint')}</p>
    <div class="table-wrap"><table class="dept-table">
      <thead><tr>${col('name', t('num.col.dept'))}${col('people', t('num.col.people'))}${col('km', t('num.col.km'))}${col('cost', t('num.col.cost'))}${col('st', t('num.col.st'))}</tr></thead>
      <tbody>${rows.map((r) => `<tr data-dept="${esc(r.name)}" tabindex="0"><td>${esc(r.name)}</td><td>${fmtPeople(r.people)}</td><td>${fmtKm(r.km)}</td><td>${fmtMoney(r.cost)}</td><td>${Math.round(r.st * 100)}%</td></tr>`).join('')}
      ${between >= 1 ? `<tr class="muted"><td>${t('num.between')}</td><td></td><td></td><td>${fmtMoney(between)}</td><td></td></tr>` : ''}</tbody>
    </table></div>`;
}
function wireNumbers(box, key, move) {
  if (move) homeView();
  box.querySelectorAll('[data-sort]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.sort;
    numSort.dir = numSort.key === k ? -numSort.dir : k === 'name' ? 1 : -1;
    numSort.key = k;
    const at = $('#panelBody').scrollTop;
    renderPage('numbers', { move: false });
    $('#panelBody').scrollTop = at;
  }));
  box.querySelectorAll('tr[data-dept]').forEach((r) => {
    r.onkeydown = (e) => e.key === 'Enter' && goDept(r.dataset.dept);
  });
}

// ---------- Trip planner ----------
// Crossings that are junctions though no line ends there: the ring road of Fond-des-Nègres and route 45; road 212 from Bombardopolis and route 33, 0.9 km east of Baie-de-Henne;
// the places where route 5 comes on to the track of route 45 and leaves it (docs/route-5-low-way.md)
const TRIP_JOINS = [[-73.2234, 18.3567], [-73.1995, 19.6635], [-73.45598, 18.27581], [-73.47752, 18.26451], [-73.63724, 18.26288]];
const TRIP_ROADS = ['corridor', 'trunk', 'bridge', 'ferry', 'ring', 'urban', 'feeder'];
const placeKey = (name) => norm(name.replace(/\s*\(.*\)$/, ''));
let placesCache = null;
function tripPlaces() {
  if (placesCache) return placesCache;
  const seen = new Map();
  for (const f of plan.features) {
    if (!['city', 'town'].includes(f.properties.category)) continue;
    const k = placeKey(f.properties.name);
    if (!seen.has(k) || f.properties.category === 'city') seen.set(k, f);
  }
  placesCache = [...seen.values()].sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  return placesCache;
}
function canonicalPlace(id) {
  const f = byId.get(id);
  return tripPlaces().find((g) => placeKey(g.properties.name) === placeKey(f.properties.name))?.properties.id ?? id;
}
// Nearest point on a line, with its distance along the line (km).
function projectOn(f, p) {
  const c = f.geometry.coordinates, cum = f._cum;
  const sx = 111.32 * Math.cos(rad(p[1])), sy = 110.57;
  let best = { dist: Infinity };
  for (let i = 1; i < c.length; i++) {
    const ax = (c[i - 1][0] - p[0]) * sx, ay = (c[i - 1][1] - p[1]) * sy;
    const bx = (c[i][0] - p[0]) * sx, by = (c[i][1] - p[1]) * sy;
    const dx = bx - ax, dy = by - ay;
    const u = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1e-12), 0, 1);
    const dist = Math.hypot(ax + u * dx, ay + u * dy);
    if (dist < best.dist) best = { dist, d: cum[i - 1] + u * (cum[i] - cum[i - 1]), pt: [c[i - 1][0] + u * (c[i][0] - c[i - 1][0]), c[i - 1][1] + u * (c[i][1] - c[i - 1][1])] };
  }
  return best;
}
const tripSpeed = (p) => (p.category === 'ferry' ? 30 : ENG[engKind(p)]?.car ?? 50);

// Road graph of the planned network. Lines are cut wherever another line ends on them and where a town
// sits next to them; nodes closer than ~1 km merge.
let graph = null;
const inBase = (f, d) => !!f.properties.base?.some((a, i, b) => i % 2 === 0 && d > a + 0.02 && d < b[i + 1] - 0.02); // base: in, out (two tunnels: in, out, in, out)
function buildGraph() {
  const lines = plan.features.filter((f) => f.geometry.type === 'LineString' && TRIP_ROADS.includes(f.properties.category));
  const nodes = [];
  const cells = new Map();
  const TOL = 0.9;
  const nodeAt = (pt) => {
    const cx = Math.floor(pt[0] / 0.01), cy = Math.floor(pt[1] / 0.01);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of cells.get(`${cx + i},${cy + j}`) ?? []) if (haversine(nodes[n].pt, pt) < TOL) return n;
    nodes.push({ pt, edges: [] });
    const key = `${cx},${cy}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(nodes.length - 1);
    return nodes.length - 1;
  };
  const near = (f, p, padDeg) => p[0] > f._bbox[0] - padDeg && p[0] < f._bbox[2] + padDeg && p[1] > f._bbox[1] - padDeg && p[1] < f._bbox[3] + padDeg;
  const cuts = new Map(lines.map((f) => [f, [{ d: 0, pt: f.geometry.coordinates[0] }, { d: f._cum.at(-1), pt: f.geometry.coordinates.at(-1) }]]));
  const ends = [...lines.flatMap((f) => [f.geometry.coordinates[0], f.geometry.coordinates.at(-1)]), ...TRIP_JOINS];
  for (const f of lines) {
    const total = f._cum.at(-1);
    for (const e of ends) {
      if (!near(f, e, 0.02)) continue;
      const r = projectOn(f, e);
      if (inBase(f, r.d)) continue; // no road joins inside a long low tunnel
      if (r.dist < TOL && r.d > 0.3 && r.d < total - 0.3) cuts.get(f).push({ d: r.d, pt: e });
    }
  }
  const placeAt = new Map();
  for (const pl of tripPlaces()) {
    const pt = pl.geometry.coordinates;
    let best = null;
    for (const f of lines) {
      if (!near(f, pt, 0.06)) continue;
      let r = projectOn(f, pt);
      if (inBase(f, r.d)) { // over the tunnel: one gets on outside, at the nearer mouth
        r = f.properties.base.map((d) => ({ d, pt: along(f.geometry.coordinates, f._cum, d) })).map((m) => ({ ...m, dist: haversine(m.pt, pt) })).reduce((a, b) => (b.dist <= a.dist ? b : a));
      }
      // Prefer a national route when one passes close by, so trips start on the main network.
      r.score = r.dist + (f.properties.tier === 'local' ? 1.5 : 0);
      if (!best || r.score < best.r.score) best = { f, r };
    }
    // A town with one station of its own: one gets on there, not where the line passes nearest (Anse-Rouge). A city with several stations stays as it is.
    const gates = best ? plan.features.filter((g) => g.properties.category === 'station' && placeKey(g.properties.city) === placeKey(pl.properties.name)) : [];
    const gate = gates.length === 1 && projectOn(best.f, gates[0].geometry.coordinates);
    if (gate && gate.dist < 0.05) best.r = { ...gate, dist: haversine(gates[0].geometry.coordinates, pt) };
    if (best && best.r.dist < 5) cuts.get(best.f).push({ d: best.r.d, pt: best.r.pt, place: pl.properties.id, access: best.r.dist });
  }
  for (const f of lines) {
    const list = cuts.get(f).sort((a, b) => a.d - b.d);
    const ids = list.map((c) => nodeAt(c.pt));
    list.forEach((c, i) => c.place != null && placeAt.set(c.place, { node: ids[i], access: c.access }));
    for (let i = 1; i < list.length; i++) {
      if (ids[i] === ids[i - 1]) continue;
      const km = list[i].d - list[i - 1].d;
      const e = { a: ids[i - 1], b: ids[i], f, d0: list[i - 1].d, d1: list[i].d, km, hrs: km / tripSpeed(f.properties) + (f.properties.category === 'ferry' ? 0.5 : 0) };
      nodes[e.a].edges.push(e);
      nodes[e.b].edges.push(e);
    }
  }
  return { nodes, placeAt };
}
function findTrip(fromId, toId) {
  graph ??= buildGraph();
  const A = graph.placeAt.get(fromId), B = graph.placeAt.get(toId);
  if (!A || !B) return null;
  const n = graph.nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Array(n).fill(null);
  const done = new Uint8Array(n);
  dist[A.node] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === B.node) break;
    done[u] = 1;
    for (const e of graph.nodes[u].edges) {
      const v = e.a === u ? e.b : e.a;
      if (dist[u] + e.hrs < dist[v]) [dist[v], prev[v]] = [dist[u] + e.hrs, { e, from: u }];
    }
  }
  if (A.node !== B.node && !prev[B.node]) return null;
  const steps = [];
  for (let v = B.node; v !== A.node; v = prev[v].from) steps.unshift({ ...prev[v].e, fwd: prev[v].e.b === v });
  return { steps, access: (A.access ?? 0) + (B.access ?? 0) };
}
function sliceLine(f, a, b) {
  const c = f.geometry.coordinates, cum = f._cum;
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const out = [along(c, cum, lo)];
  for (let i = 0; i < c.length; i++) if (cum[i] > lo && cum[i] < hi) out.push(c[i]);
  out.push(along(c, cum, hi));
  return a <= b ? out : out.reverse();
}

function tripHTML() {
  const name = (id) => (id ? esc(placeName(byId.get(id)?.properties.name) ?? '') : '');
  const field = (id, label, val) => `<div class="combo"><span>${label}</span>
      <input id="${id}" type="text" inputmode="search" autocomplete="off" spellcheck="false" placeholder="${t('trip.choose')}" value="${name(val)}" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${id}List">
      <ul class="combo-list" id="${id}List" role="listbox" hidden></ul></div>`;
  return `<div class="page-head"><h2>${t('trip.title')}</h2>${closeBtn()}</div>
    <p class="lead">${t('trip.sub')}</p>
    <div class="trip-form">
      ${field('tripFrom', t('trip.from'), state.trip.from)}
      <button class="round-btn" id="tripSwap" title="${t('trip.swap')}" aria-label="${t('trip.swap')}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg></button>
      ${field('tripTo', t('trip.to'), state.trip.to)}
    </div>
    <div id="tripOut"></div>`;
}
// Type-to-search town picker: matches as you type (accents and case ignored, department names too),
// tap a suggestion or press Enter for the first one; arrow keys move through the list.
function wireCombo(input, key) {
  const list = input.nextElementSibling;
  let items = [], active = -1;
  const label = (id) => (id ? placeName(byId.get(id)?.properties.name) ?? '' : '');
  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    active = -1;
  };
  const choose = (id) => {
    state.trip[key] = id;
    input.value = label(id);
    close();
    input.blur();
    runTrip(true);
  };
  const render = () => {
    const q = norm(input.value).trim();
    const all = tripPlaces();
    const starts = (f) => norm(f.properties.name).startsWith(q) || creoleWords(f.properties.name).startsWith(q);
    items = (q ? all.filter((f) => norm(`${f.properties.name} ${f.properties.dept ?? ''}`).includes(q) || creoleWords(f.properties.name).includes(q)) : [...all])
      // Names that start with what was typed come first.
      .sort((a, b) => !starts(a) - !starts(b) || placeName(a.properties.name).localeCompare(placeName(b.properties.name)))
      .slice(0, 200);
    list.innerHTML = items.length
      ? items.map((f, i) => `<li role="option" data-id="${f.properties.id}" class="${i === active ? 'on' : ''}"><span class="ico-c" style="--c:${CATS[f.properties.category].color}">${ico(CAT_ICON[f.properties.category])}</span><b>${esc(placeName(f.properties.name))}</b><small>${esc(f.properties.dept ?? '')}</small></li>`).join('')
      : `<li class="empty">${t('res.none', { q: esc(input.value) })}</li>`;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };
  input.addEventListener('focus', () => {
    if (PHONE.matches) setSheet('full');
    input.select();
    render();
  });
  input.addEventListener('input', () => ((active = -1), render()));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = clamp(active + (e.key === 'ArrowDown' ? 1 : -1), 0, items.length - 1);
      render();
      list.children[active]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const f = items[Math.max(0, active)];
      if (f) choose(f.properties.id);
    } else if (e.key === 'Escape') {
      input.value = label(state.trip[key]);
      close();
    }
  });
  // Touch: the list scrolls freely and a tap (click) chooses. Mouse: keep the input focused while clicking.
  let inList = false;
  list.addEventListener('pointerdown', (e) => {
    inList = true;
    if (e.pointerType === 'mouse') e.preventDefault();
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    inList = false;
    if (li) choose(Number(li.dataset.id));
  });
  const dismiss = () => {
    input.value = label(state.trip[key]);
    close();
  };
  // Leaving the field closes the list, unless the finger is on the list (scrolling it, or about to tap).
  input.addEventListener('blur', () => setTimeout(() => !inList && dismiss(), 150));
  document.addEventListener('pointerdown', (e) => {
    if (list.hidden || e.target === input || list.contains(e.target)) return;
    inList = false;
    dismiss();
  });
}
function wireTrip(box, key, move) {
  const from = box.querySelector('#tripFrom'), to = box.querySelector('#tripTo');
  wireCombo(from, 'from');
  wireCombo(to, 'to');
  box.querySelector('#tripSwap').onclick = () => {
    [state.trip.from, state.trip.to] = [state.trip.to, state.trip.from];
    from.value = state.trip.from ? placeName(byId.get(state.trip.from).properties.name) : '';
    to.value = state.trip.to ? placeName(byId.get(state.trip.to).properties.name) : '';
    runTrip(true);
  };
  runTrip(move);
}
function runTrip(move) {
  const out = $('#tripOut');
  if (!out) return;
  const { from, to } = state.trip;
  const ends = [from, to].filter(Boolean).map((id) => byId.get(id));
  setHL(ends, '#14171C');
  setToday(null);
  if (!from || !to) {
    out.innerHTML = cover('train', { attrs: 'data-page="exp"', icon: ico('train'), label: t('exp.title') });
    if (move && ends.length) fitFeature(ends[0]);
    return;
  }
  if (from === to) return (out.innerHTML = `<p class="note">${t('trip.same')}</p>`);
  const r = findTrip(from, to);
  if (!r) return (out.innerHTML = `<p class="note">${t('trip.none')}</p>`);
  // Group consecutive pieces of the same route into one leg.
  const legs = [];
  for (const s of r.steps) {
    const last = legs.at(-1);
    if (last && last.f === s.f) (last.km += s.km), (last.hrs += s.hrs), last.pieces.push(s);
    else legs.push({ f: s.f, km: s.km, hrs: s.hrs, pieces: [s] });
  }
  const accessKm = r.access * 1.3;
  const km = legs.reduce((a, l) => a + l.km, 0) + accessKm;
  const car = legs.reduce((a, l) => a + l.hrs, 0) + accessKm / 30;
  const train = legs.reduce((a, l) => a + (l.f.properties.mode === RAIL_MODE ? l.km / ENG.rail.train : l.hrs), 0) + accessKm / 30;
  const usesRail = legs.some((l) => l.f.properties.mode === RAIL_MODE && l.km > 5);
  let tun = 0, via = 0;
  for (const l of legs) {
    const parts = numbers?.routes[l.f.properties.id];
    if (!parts || !l.f.properties.km) continue;
    tun += ((parts.tunnel ?? 0) * l.km) / l.f.properties.km;
    via += ((parts.viaduct ?? 0) * l.km) / l.f.properties.km;
  }
  // The tunnels this trip really goes through.
  const onTrip = legs.filter((l) => lines.isRail(l.f)).flatMap((l) => {
    const parts = l.pieces.map((x) => [x.d0, x.d1].map(lines.line(l.f).flip).sort((a, b) => a - b));
    return (tunnelList().find((g) => g.f === l.f)?.list ?? []).filter((x) => parts.some(([a, b]) => (x.from + x.to) / 2 > a && (x.from + x.to) / 2 < b));
  });
  const ferry = legs.some((l) => l.f.properties.category === 'ferry');
  // The journey, leg by leg: which numbered route to take, and where to change.
  const nameAt = (l, end) => {
    if (!lines.isRail(l.f)) return null;
    const piece = end ? l.pieces.at(-1) : l.pieces[0];
    const d = lines.line(l.f).flip(end === piece.fwd ? piece.d1 : piece.d0);
    const near = lines.line(l.f).stops.map((x) => [Math.abs(x.d - d), x]).sort((a, b) => a[0] - b[0])[0];
    return near && near[0] < 4 ? near[1].name : null;
  };
  const cleanName = (id) => placeName(byId.get(id).properties.name.replace(/\s*\(.*\)$/, ''));
  const legMin = (l) => (l.f.properties.mode === RAIL_MODE ? l.km / ENG.rail.train : l.hrs);
  out.innerHTML = `<section class="block"><h3>${t('route.time')}</h3><div id="tripToday"><p class="note">${t('trip.checking')}</p></div></section>
    <section class="block"><h3>${t('trip.steps')}</h3>
      <ol class="legs-list">${legs.map((l, i) => {
        const rail = lines.isRail(l.f);
        return `<li class="${rail ? 'rail' : 'road'}" style="--c:${colorOf(l.f.properties)}"><b class="leg-at">${esc(i ? nameAt(l, false) ?? nameAt(legs[i - 1], true) ?? '' : cleanName(from))}</b>
          <button class="leg-row" data-item="${l.f.properties.id}">${rail ? lines.no(l.f.properties.id) : `<span class="ico-c">${ico(CAT_ICON[l.f.properties.category])}</span>`}<span class="t"><b>${esc(lines.title(l.f).text)}</b><small>${fmtMin(legMin(l))} · ${fmtKm(l.km)}</small></span>${ICONS.chev}</button></li>`;
      }).join('')}<li class="last"><b class="leg-at">${esc(cleanName(to))}</b></li></ol>
      <div class="actions"><button class="btn primary" id="tripFly">${ICONS.play} ${t('btn.fly')}</button></div>
      ${tun > 0.5 || via > 0.5 ? `<p class="note">${t(tun < 0.05 ? 'trip.builtVia' : via < 0.05 ? 'trip.builtTun' : 'trip.built', { tun: fmtKm(tun), via: fmtKm(via) })}</p>` : ''}
      ${ferry ? `<p class="note">${t('trip.ferry')}</p>` : ''}
      <p class="source">${t('trip.note')}</p></section>
    ${usesRail ? band(t('pic.trip'), [
      { key: 'train', attrs: 'data-tripfly', name: t('btn.fly'), sub: `${fmtMin(train)} · ${fmtKm(km)}` },
      tunWin(onTrip),
      via > 0.5 && { key: 'bridge', attrs: 'data-pic="bridge"', name: `${t('eng.viaduct')} · ${fmtKm(via)}`, sub: t('pic.example', { n: 41 }) },
    ].filter(Boolean)) : ''}`;
  const pathFeats = r.steps.map((s) => ({ geometry: { type: 'LineString', coordinates: sliceLine(s.f, s.fwd ? s.d0 : s.d1, s.fwd ? s.d1 : s.d0) }, properties: { category: s.f.properties.category, of: s.f.properties.id, c: colorOf(s.f.properties) } }));
  setHL([...pathFeats, ...ends]);
  if (move) fitFeats(pathFeats);
  // The whole trip as one line, so the camera can fly it from start to finish.
  const coords = [];
  for (const pf of pathFeats) for (const c of pf.geometry.coordinates) if (!coords.length || haversine(coords.at(-1), c) > 0.005) coords.push(c);
  const trip = {
    geometry: { type: 'LineString', coordinates: coords },
    properties: { name: `${byId.get(from).properties.name} → ${byId.get(to).properties.name}`, category: 'corridor' },
    _cum: cumulative(coords),
    _bbox: bboxOf(coords),
  };
  out.querySelectorAll('#tripFly, [data-tripfly]').forEach((b) => (b.onclick = () => flyAlong(trip)));
  compareToday(byId.get(from), byId.get(to), { car, train: usesRail ? train : null, km });
}

// ===========================================================================
// The tour (tour.js): a film over the whole screen, in place of the map. A step in the history, so Back closes it.
// ===========================================================================
let tour = null; // what is on screen
const TOUR_PICS = '7'; // raise it when the tour's pictures are taken again
// The first picture is fetched once the page is quiet, so that the film starts at once.
setTimeout(() => navigator.connection?.saveData || (new Image().src = `assets/tour/today-${innerWidth <= 760 && innerHeight > innerWidth ? 'tall' : 'wide'}.webp?v=${TOUR_PICS}`), 6000);
const startTour = () => (state.page || state.selected != null ? goHome() : null, go({ ov: 'tour' }, { move: false }));
// What the film draws and says, all of it worked out from the plan's own data.
function tourData() {
  modelPlaces ??= resolveModelPlaces();
  const R = lines.rail(), at = (id) => byId.get(id).geometry.coordinates, name = (id) => placeName(byId.get(id).properties.name.replace(/\s*\(.*\)$/, ''));
  const [pap, cap] = [/^Port-au-Prince/, /^Cap-Ha/].map((rx) => tripPlaces().find((f) => rx.test(f.properties.name)).properties.id);
  // Both times run between the edges of the two cities, along the routes the trip planner picks: the same figures as on those routes' own pages.
  const legs = [...new Set(findTrip(pap, cap).steps.map((e) => e.f))].filter((f) => lines.isRail(f)), ids = legs.map((f) => f.properties.id), took = legs.map((f) => lines.times(f));
  const count = (kind) => fmtN(dev.features.filter((f) => f.properties.kind === kind && f.properties.status === 'proposed').length), sum = (l, f) => l.reduce((x, y) => x + f(y), 0);
  const line = (f, color) => ({ id: f.properties.id, coords: f.geometry.coordinates, color }), isl = (f) => ['bridge', 'ferry'].includes(f.properties.category), hospital = devById.get('d2549').properties;
  const meet = plan.features.filter((f) => f.properties.category === 'station' && f.properties.tier !== 'local');
  const whole = (time) => time.replace(/ /g, '\u00a0'); // "3 h 47" never breaks over two lines
  return {
    list: modelPlaces, tunnelKm: 3, land: depts.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((x) => x[0])),
    country: {
      routes: R.map((f) => line(f, routeColor(f.properties.id, true))), rings: plan.features.filter((f) => f.properties.category === 'ring' && f.properties.tier !== 'local').map((f) => line(f, '#ffd23f')), links: plan.features.filter(isl).map((f) => line(f, '#ffffff')),
      stations: meet.map((f) => f.geometry.coordinates), route41: byId.get(41), trip: { ids, a: { at: at(pap), name: name(pap), side: -1 }, b: { at: at(cap), name: name(cap), side: -1 } },
      islands: [['Île de la Tortue', [-72.8, 20.04], 1], ['La Gonâve', [-73.05, 18.84], 0], ['Cayemites', [-73.75, 18.61], 0], ['Île-à-Vache', [-73.63, 18.07], 1]].map(([n, p, side]) => ({ name: placeName(n), at: p, side })),
    },
    numbers: {
      today: took.every((h) => h.now) ? whole(fmtMin(sum(took, (h) => h.now))) : '—', plan: whole(fmtMin(sum(took, (h) => h.train))), km: fmtKm(sum(R, ownKm)),
      tunnels: fmtN(sum(tunnelList(), (g) => g.list.length)), towns: count('newTown'), hospitals: count('healthGap'), people: fmtN(Math.round(hospital.people / 1000) * 1000), drink: count('waterPlant'), waste: count('sewagePlant'),
      hydro: count('hydro'), wind: count('wind'), solar: count('solar'), farms: count('agriHub'), campuses: count('researchAgri'), ports: count('portHub'),
    },
  };
}
function openTourScreen() {
  if (tour) return;
  const focus = document.activeElement, box = document.createElement('div');
  box.className = 'tour';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', t('btn.tour'));
  document.body.append(box);
  const others = [...document.body.children].filter((c) => c !== box && !c.inert && c.tagName !== 'SCRIPT');
  for (const c of others) c.inert = true;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, saving = !!navigator.connection?.saveData, data = tourData();
  const place = { bridge: () => placeName('Hinche – Cap-Haïtien'), drink: 'd2350', water: 'd2363', dam: 'd2463', clinic: 'd2549', farm: 'd2415', campus: 'd2620', airport: () => t(PLACE_NAMES['Artibonite Valley']), takeoff: () => t(PLACE_NAMES['Artibonite Valley']), port: 'd2513', station: 'd2512', town: 'd2512', street: 'd2512' };
  const me = (tour = {
    film: null, gone: false,
    close() {
      if (me.gone) return;
      me.gone = true;
      if (tour === me) tour = null;
      clearInterval(me.nap);
      delete map.triggerRepaint; // the map wakes up
      map.triggerRepaint();
      for (const c of others) c.inert = false;
      box.classList.add('off');
      me.film?.stop();
      setTimeout(() => (me.film?.dispose(), (me.film = null), window.__tour === me && delete window.__tour, box.remove(), map.triggerRepaint()), 260); // after the fade
      if (focus?.isConnected) focus.focus({ preventScroll: true });
    },
  });
  window.__tour = me;
  import('./tour.js?v=20261231a').then((m) => {
    if (me.gone) return;
    me.film = m.openTour(box, {
      ...data, t, v: TOUR_PICS, phone: PHONE.matches, still, no3d: still || saving,
      icons: { ...ICONS, cube: ico('mountain') },
      kick: (s) => {
        if (s.id === 'today' || s.id === 'net') return `${data.country.trip.a.name} → ${data.country.trip.b.name}`;
        if (s.id === 'links' || s.id === 'end') return t('tour.links.k');
        const p = place[s.id], type = t(`exp.${{ port: 'ship', takeoff: 'airport', street: 'town' }[s.id] ?? s.id}`);
        return p ? `${type} · ${typeof p === 'function' ? p() : placeOf(devById.get(p).properties)}` : type;
      },
      close: () => closeOverlay(),
      go: (to) => (to === 'map' ? closeOverlay() : openPage(to)),
    });
    box.querySelector('[data-p]:not([hidden]), [data-n]').focus({ preventScroll: true });
  }).catch((e) => (console.warn('Tour not opened:', e), me.gone || closeOverlay()));
  // The map underneath rests: all the work goes to the film.
  const t0 = Date.now();
  me.nap = setInterval(() => {
    if (!map.areTilesLoaded() && Date.now() - t0 < 2500) return;
    clearInterval(me.nap);
    map.triggerRepaint = () => {};
  }, 300);
}

// MapLibre's fitBounds adds the map's own padding (left over from earlier eased moves) to the padding it is
// given, which can exceed a phone screen. Drop the map's padding first without moving the view, then fit.
function clearPadding() {
  const pd = map.getPadding();
  if (!pd.top && !pd.bottom && !pd.left && !pd.right) return;
  map.stop();
  const c = map.getCanvas();
  map.jumpTo({ center: map.unproject([c.clientWidth / 2, c.clientHeight / 2]), padding: NO_PAD });
}
function fitView(bounds, opts) {
  if (typeof stopCap3dRide === 'function') stopCap3dRide();
  clearPadding();
  const { maxZoom, ...move } = opts;
  const cam = safeCam(bounds, { padding: opts.padding, bearing: opts.bearing, ...(maxZoom ? { maxZoom } : {}) });
  if (cam) map.easeTo({ ...move, center: new maplibregl.LngLatBounds(bounds).getCenter(), zoom: cam.zoom - (opts.pitch ? 0.12 : 0) }); // see fitFeature
}
// MapLibre 5 throws (instead of returning nothing) when the padding leaves no room; retry without the
// map's leftover padding, and give up quietly if it still does not fit.
function safeCam(bounds, opts) {
  try {
    return map.cameraForBounds(bounds, opts);
  } catch {
    clearPadding();
    try {
      return map.cameraForBounds(bounds, opts);
    } catch {
      return undefined;
    }
  }
}

// ===========================================================================
// Today vs. the plan: the same trip on today's roads (OSRM routing on OpenStreetMap, FOSSGIS server)
// ===========================================================================
const todayCache = new Map();
function setToday(geom) {
  map.getSource('today')?.setData(geom ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: geom }] } : EMPTY);
}
async function compareToday(fromF, toF, { car, train, km }) {
  const key = `${fromF.properties.id}-${toF.properties.id}`;
  const box = () => (state.trip.from === fromF.properties.id && state.trip.to === toF.properties.id ? $('#tripToday') : null);
  let r = todayCache.get(key);
  if (!r) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 9000);
      const [a, b] = [fromF, toF].map((f) => f.geometry.coordinates.map((v) => v.toFixed(5)).join(','));
      const res = await fetch(`https://routing.openstreetmap.de/routed-car/route/v1/driving/${a};${b}?overview=simplified&geometries=geojson`, { signal: ctl.signal });
      clearTimeout(timer);
      const j = await res.json();
      if (j.code !== 'Ok' || !j.routes?.length) throw new Error(j.code);
      r = { hrs: j.routes[0].duration / 3600, km: j.routes[0].distance / 1000, geom: j.routes[0].geometry };
      todayCache.set(key, r);
    } catch {
      r = null; // today's road is unknown: show the plan alone
    }
  }
  const el = box();
  if (!el) return;
  const best = train ?? car;
  const gain = r ? r.hrs - best : 0;
  el.innerHTML = `${lines.bars([
    ...(r ? [{ cls: 'today', label: t('board.today'), h: r.hrs }] : []),
    { cls: 'car', label: t('board.car'), h: car },
    ...(train ? [{ cls: 'train', label: t('board.plan'), h: train }] : []),
  ])}
    ${gain > 0.15 ? `<p class="gain">${t('route.saved', { time: fmtMin(gain) })}</p>` : ''}
    <p class="source">${fmtKm(km)}${r ? `. ${t('trip.todayNote')}` : ''}</p>`;
  if (r) setToday(r.geom);
}

// ===========================================================================
// Hazards: hurricane tracks (NOAA IBTrACS, built by tools/build-hazards.mjs), active storms (NOAA NHC map
// service) and earthquakes (USGS catalog, fetched live). Shown from the Development tab.
// ===========================================================================
const hazById = new Map();
state.haz = { storms: false, quakes: false };
const haz = { storms: null, quakes: null, live: null, status: {} };
const STORM_COLORS = { '-1': '#7DD3FC', 0: '#FACC15', 1: '#FDBA74', 2: '#FB923C', 3: '#F97316', 4: '#EF4444', 5: '#D946EF' };
const stormColorExpr = ['match', ['get', 'cat'], ...Object.entries(STORM_COLORS).flatMap(([k, v]) => [Number(k), v]), '#FACC15'];
const stormCat = (c) => (c < 0 ? t('haz.td') : c === 0 ? t('haz.ts') : t('haz.cat', { n: c }));
const fmtDate = (d) => new Date(d).toLocaleDateString(locale(), { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

function addHazardLayers() {
  for (const id of ['haz-storms', 'haz-quakes', 'haz-live']) map.addSource(id, { type: 'geojson', data: EMPTY });
  const hidden = { visibility: 'none' };
  const before = 'casing-local';
  map.addLayer({ id: 'haz-storms', type: 'line', source: 'haz-storms', layout: { ...hidden, 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': stormColorExpr, 'line-width': ['interpolate', ['linear'], ['get', 'cat'], -1, 1.2, 0, 1.6, 5, 4], 'line-opacity': 0.8 } }, before);
  map.addLayer({ id: 'haz-live-cone', type: 'fill', source: 'haz-live', filter: isPoly, layout: hidden, paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.12 } }, before);
  map.addLayer({ id: 'haz-live-track', type: 'line', source: 'haz-live', filter: isLine, layout: hidden, paint: { 'line-color': '#ffffff', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } }, before);
  map.addLayer({ id: 'haz-sel-line', type: 'line', source: 'haz-storms', filter: ['==', ['get', 'id'], ''], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.9 } }, before);
  const magR = ['interpolate', ['exponential', 1.8], ['get', 'mag'], 4.5, 2.5, 6, 7, 7.5, 16];
  map.addLayer({ id: 'haz-quakes', type: 'circle', source: 'haz-quakes', layout: hidden, paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, ['*', 0.7, magR], 10, ['*', 1.5, magR]],
    'circle-color': ['interpolate', ['linear'], ['get', 'yr'], 1900, '#FDE68A', 1990, '#FB923C', 2026, '#EF4444'],
    'circle-opacity': 0.55, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1, 'circle-stroke-opacity': 0.8,
  } });
  map.addLayer({ id: 'haz-quake-labels', type: 'symbol', source: 'haz-quakes', filter: ['>=', ['get', 'mag'], 6.5], layout: { ...hidden, 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': PHONE.matches ? 13 : 11, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#FECACA', 'text-halo-color': '#05070a', 'text-halo-width': 1.5 } });
  map.addLayer({ id: 'haz-sel-pt', type: 'circle', source: 'haz-quakes', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': 16, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });
}

async function loadStorms() {
  if (haz.storms) return;
  haz.status.storms = 'loading';
  try {
    const d = await getJSON('data/storms.json');
    haz.storms = d.storms.map((s, i) => {
      const f = { type: 'Feature', properties: { id: `hs${i}`, kind: 'storm', name: s.name, year: s.year, cat: s.cat, wind: s.wind, km: s.km, date: s.date }, geometry: { type: 'LineString', coordinates: s.coords } };
      // Frame the part of the track around Haiti, not the whole journey across the Atlantic.
      const near = s.coords.filter(([x, y]) => x > -79 && x < -67 && y > 15 && y < 23);
      f._bbox = bboxOf(near.length > 1 ? near : s.coords);
      hazById.set(f.properties.id, f);
      return f;
    });
    // Strongest drawn last, so they sit on top.
    map.getSource('haz-storms').setData({ type: 'FeatureCollection', features: [...haz.storms].sort((a, b) => a.properties.cat - b.properties.cat) });
    haz.status.storms = 'ok';
  } catch {
    haz.status.storms = 'error';
  }
}
async function loadLiveStorms() {
  haz.status.live = 'loading';
  renderHazards();
  const BASE = 'https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer';
  // Atlantic storm slots AT1–AT5: forecast track and cone layers.
  const ids = [7, 8, 33, 34, 59, 60, 85, 86, 111, 112];
  try {
    const parts = await Promise.all(ids.map((id) => fetch(`${BASE}/${id}/query?where=1%3D1&outFields=*&f=geojson`).then((r) => r.json()).catch(() => null)));
    const feats = parts.flatMap((p) => p?.features ?? []).filter((f) => f.geometry);
    haz.live = feats;
    const p = feats[0]?.properties ?? {};
    haz.liveName = p.STORMNAME ?? p.stormname ?? p.NAME ?? p.name ?? null;
    map.getSource('haz-live').setData({ type: 'FeatureCollection', features: feats });
    haz.status.live = 'ok';
  } catch {
    haz.status.live = 'error';
  }
  renderHazards();
}
async function loadQuakes() {
  if (haz.quakes) return;
  haz.status.quakes = 'loading';
  renderHazards();
  try {
    const url = 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minlatitude=16.5&maxlatitude=21.2&minlongitude=-75.8&maxlongitude=-68&minmagnitude=4.5&starttime=1900-01-01&orderby=time';
    const d = await getJSON(url);
    haz.quakes = d.features.map((q, i) => {
      const [lon, lat, depth] = q.geometry.coordinates;
      const yr = new Date(q.properties.time).getUTCFullYear();
      const mag = Math.round(q.properties.mag * 10) / 10;
      const f = { type: 'Feature', properties: { id: `hq${i}`, kind: 'quake', mag, yr, time: q.properties.time, place: q.properties.place, url: q.properties.url, depth, label: `M${mag.toFixed(1)} · ${yr}` }, geometry: { type: 'Point', coordinates: [lon, lat] } };
      f._bbox = [lon, lat, lon, lat];
      hazById.set(f.properties.id, f);
      return f;
    });
    // Smaller and older drawn first, so big recent ones stay on top.
    map.getSource('haz-quakes').setData({ type: 'FeatureCollection', features: [...haz.quakes].sort((a, b) => a.properties.mag - b.properties.mag) });
    haz.status.quakes = 'ok';
  } catch {
    haz.status.quakes = 'error';
  }
}

// Storms and earthquakes: all of Haiti in the free part of the map, between the page and the layers panel.
function hazView() {
  const p = homePad();
  const panel = $('#layersPanel');
  if (!PHONE.matches && !panel.hidden) {
    const right = window.innerWidth - panel.getBoundingClientRect().left + 92; // room for the names at the border
    if (window.innerWidth - p.left - right > 260) p.right = right; // on a narrow window nothing would be left between them
  }
  fitView(HAITI_BOUNDS, { padding: p, pitch: 0, bearing: 0, ...MOVE });
}
async function toggleHaz(k) {
  state.haz[k] = !state.haz[k];
  const on = state.haz[k];
  const vis = (ids) => ids.forEach((id) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
  renderHazards();
  if (k === 'storms') {
    if (on) {
      hazView(); // at once, not after the list has come in
      await loadStorms();
      loadLiveStorms();
    }
    vis(['haz-storms', 'haz-live-cone', 'haz-live-track']);
  } else {
    if (on) {
      if (map.getZoom() < 9) hazView(); // someone looking at one town stays there
      await loadQuakes();
    }
    vis(['haz-quakes', 'haz-quake-labels']);
  }
  renderHazards();
}

function renderHazards() {
  const ul = $('#hazards');
  if (!ul) return;
  const meta = (k, n) => (haz.status[k] === 'loading' ? t('haz.loading') : haz.status[k] === 'error' ? '—' : n ?? '');
  ul.innerHTML = [
    ['storms', t('haz.storms'), t('haz.stormsHint'), ico('storm'), meta('storms', haz.storms?.length), '#F97316'],
    ['quakes', t('haz.quakes'), t('haz.quakesHint'), ico('quake'), meta('quakes', haz.quakes?.length), '#EF4444'],
  ].map(([k, name, hint, sw, m, col]) => `<li class="layer ${state.haz[k] ? '' : 'off'}" data-h="${k}" role="switch" tabindex="0" aria-checked="${state.haz[k]}">
      <span class="swatch theme-ico" style="--c:${col}">${sw}</span>
      <span class="layer-name">${esc(name)}<small>${esc(hint)}</small></span>
      <span class="layer-meta">${m}</span><span class="switch"></span></li>`).join('');
  ul.querySelectorAll('[data-h]').forEach((li) => {
    li.onclick = () => toggleHaz(li.dataset.h);
    li.onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggleHaz(li.dataset.h));
  });
  const notes = [];
  if (state.haz.storms) {
    notes.push(`<div class="haz-legend">${[-1, 0, 1, 2, 3, 4, 5].map((c) => [c, STORM_COLORS[c]]).map(([c, col]) => `<span style="--c:${col}"><i></i>${c < 0 ? 'TD' : c == 0 ? 'TS' : `Cat ${c}`}</span>`).join('')}</div>`);
    const live = haz.status.live === 'loading' ? t('haz.loading') : haz.status.live === 'error' ? t('haz.unavailable') : haz.live?.length ? `<b>${esc(t('haz.live', { name: haz.liveName ?? '' }))}</b> ${esc(t('haz.liveNote'))}` : t('haz.noLive');
    notes.push(`<p class="count-key">${live}</p>`);
  }
  if (state.haz.quakes && haz.status.quakes === 'error') notes.push(`<p class="count-key">${t('haz.unavailable')}</p>`);
  $('#hazNote').innerHTML = notes.join('');
}

function markHaz(f) {
  const { id } = f.properties;
  const isPt = f.geometry.type === 'Point';
  map.setFilter('haz-sel-pt', ['==', ['get', 'id'], isPt ? id : '']);
  map.setFilter('haz-sel-line', ['==', ['get', 'id'], isPt ? '' : id]);
  renderHazDetail(f);
}

function renderHazDetail(f) {
  const p = f.properties;
  const el = $('#detail');
  const storm = p.kind === 'storm';
  const color = storm ? STORM_COLORS[p.cat] : '#FCA5A5';
  const facts = storm
    ? [[stormCat(p.cat), t('haz.catNear'), 'storm'], [p.wind ? `${Math.round(p.wind * 1.852)} km/h` : '—', t('haz.windNear'), 'wind'], [`${p.km} km`, t('haz.closest'), 'ruler']]
    : [[`M ${p.mag.toFixed(1)}`, t('haz.mag'), 'quake'], [`${Math.round(p.depth)} km`, t('haz.depth'), 'depth'], [String(p.yr), t('haz.date'), 'calendar']];
  el.innerHTML = `
    <header class="place-head">${headTop(t(storm ? 'haz.storm' : 'haz.quake'))}<h2>${esc(storm ? `${p.name || t('haz.unnamed')} ${p.year}` : `M ${p.mag.toFixed(1)} · ${p.yr}`)}</h2>
    <p class="sub" style="--c:${color}"><span class="ico-c">${ico(storm ? 'storm' : 'quake')}</span>${esc(storm ? `${t('haz.when')}: ${fmtDate(p.date)}` : `${fmtDate(p.time)}${p.place ? ` · ${p.place}` : ''}`)}</p></header>
    <div class="facts">${facts.map(([v, k, i]) => factHTML(v, k, null, '', i)).join('')}</div>
    <div class="actions">
      <button class="btn" id="btnZoom">${ICONS.zoom} ${t('btn.zoom')}</button>
      ${storm ? '' : `<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">${ICONS.map} ${t('haz.usgs')}</a>`}
    </div>
    <p class="note">${t(storm ? 'haz.stormNote' : 'haz.quakeNote')}</p>
    <p class="source" style="margin-top:10px">${storm ? 'NOAA NCEI IBTrACS v04r01' : 'USGS ComCat'}</p>`;
  el.querySelector('#btnZoom').onclick = () => (showMap(), fitFeature(f, f.geometry.type === 'Point' ? { zoom: 10 } : { whole: true }));
}

// ---------------------------------------------------------------------------
// Computers: drag the panel's right edge (or its edge tab) to make it wider, up to the whole screen.
// A plain click on the tab still hides / shows the panel. The width is remembered on this device.
// ---------------------------------------------------------------------------
function panelResize() {
  if (PHONE.matches) return;
  const root = document.documentElement;
  const MIN = 380;
  const max = () => window.innerWidth - 80;
  const setW = (w, save) => {
    const v = Math.round(clamp(w, MIN, max()));
    root.style.setProperty('--panel-w', `${v}px`);
    $('#panel').classList.toggle('wide', v > 620);
    if (save) {
      try {
        localStorage.setItem('panelW', String(v));
      } catch {
        /* storage unavailable */
      }
    }
  };
  try {
    const saved = Number(localStorage.getItem('panelW'));
    if (saved) setW(saved, false);
  } catch {
    /* storage unavailable */
  }
  const grip = document.createElement('div');
  grip.className = 'panel-resizer';
  grip.title = t('panel.resize');
  $('#panel').appendChild(grip);
  for (const el of [grip, $('#edgeTab')]) {
    el.addEventListener('pointerdown', (e) => {
      if (state.collapsed || e.button !== 0) return;
      const x0 = e.clientX, w0 = $('#panel').getBoundingClientRect().width;
      let moved = false;
      el.setPointerCapture(e.pointerId);
      const move = (ev) => {
        if (!moved && Math.abs(ev.clientX - x0) < 4) return;
        moved = true;
        document.body.classList.add('resizing');
        // Within 60 px of the right edge it snaps to the full screen.
        const w = w0 + ev.clientX - x0;
        setW(w > max() - 60 ? max() : w, false);
      };
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        document.body.classList.remove('resizing');
        if (moved) {
          panelResize.dragged = el.id === 'edgeTab';
          setW($('#panel').getBoundingClientRect().width, true);
        }
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
  }
  grip.addEventListener('dblclick', () => setW(460, true));
  window.addEventListener('resize', () => root.style.getPropertyValue('--panel-w') && setW(parseFloat(root.style.getPropertyValue('--panel-w')), false));
}

// Phones: before moving the camera to something, lower a high panel so the map is actually visible.
function showMap() {
  if (PHONE.matches && $('#panel').dataset.state === 'full') setSheet('half');
}

// The towns at a route's two ends (nearest city or town within 25 km of each end), for Plan a trip.
// Ring roads and routes whose ends are the same town have none.
function routeEnds(f) {
  if (!f || f.geometry.type !== 'LineString' || f.properties.category === 'ring') return null;
  const c = f.geometry.coordinates;
  const near = (pt) => {
    let best = null;
    for (const pl of tripPlaces()) {
      const d = haversine(pt, pl.geometry.coordinates) - (pl.properties.category === 'city' ? 3 : 0);
      if (d < 25 && (!best || d < best.d)) best = { d, id: pl.properties.id };
    }
    return best?.id ?? null;
  };
  // Names first: "PAP to Hinche" → Port-au-Prince and Hinche (in the route's direction).
  const ALIAS = { pap: 'port-au-prince', cayes: 'les cayes', 'p-goave': 'petit-goave', 'st-marc': 'saint-marc' };
  const byName = (part) => {
    let k = norm(part.replace(/\(.*?\)/g, '')).trim();
    k = ALIAS[k] ?? k;
    if (k.length < 3) return null;
    const hit = tripPlaces().filter((pl) => placeKey(pl.properties.name).startsWith(k) || k.startsWith(placeKey(pl.properties.name)))
      .sort((x, y) => (y.properties.category === 'city') - (x.properties.category === 'city'));
    return hit[0]?.properties.id ?? null;
  };
  const parts = f.properties.name.split(/\s+to\s+/i);
  let a = null, b = null;
  if (parts.length === 2) [a, b] = [byName(parts[0]), byName(parts[1])];
  a ??= near(c[0]);
  b ??= near(c.at(-1));
  return a && b && a !== b ? [a, b] : null;
}

// ---------------------------------------------------------------------------
// Map icons (Google-Maps style): round badges drawn from the app's icon set, shown as you zoom in.
// Major places from regional zoom; small ones only up close. Proposed = filled badge, existing = dark badge.
// ---------------------------------------------------------------------------
const PLAN_ICON_FILTERS = {
  'icons-plan-major': ['all', isPoint, inCats(['station', 'terminal', 'site'])],
  'icons-plan-minor': ['all', isPoint, inCats(['toll', 'rivercross'])],
};
// Draws one badge on a canvas (synchronously, from the SVG path data in ICO) and registers it with the map.
// Map symbol for a mineral or fuel: its shape in its colour, a dashed dark outline (potential), and the symbol.
function addKindBadge(name, { c, c2, sym, shape }) {
  if (map.hasImage(name)) return;
  const S = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.beginPath();
  if (shape === 'circle') ctx.arc(S / 2, S / 2, 25, 0, Math.PI * 2);
  else if (shape === 'square') ctx.rect(11, 11, 42, 42);
  else { ctx.moveTo(S / 2, 7); ctx.lineTo(S - 6, S - 10); ctx.lineTo(6, S - 10); ctx.closePath(); }
  if (c2) {
    const gr = ctx.createLinearGradient(7, 0, S - 7, 0);
    gr.addColorStop(0.5, c); gr.addColorStop(0.5, c2);
    ctx.fillStyle = gr;
  } else ctx.fillStyle = c;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0d1117';
  ctx.setLineDash([7, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (sym) {
    ctx.fillStyle = '#0d1117';
    ctx.font = '800 24px Archivo, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sym, S / 2, S / 2 + 1);
  }
  map.addImage(name, ctx.getImageData(0, 0, S, S), { pixelRatio: 2.5 });
}
function addBadge(name, iconKey, fill, fg, dashed = false, text = null) {
  if (map.hasImage(name)) return;
  const S = 64, R = 28;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, R, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = fill === '#ffffff' ? fg : '#ffffff';
  // Potential (identified by the government or a study): a dashed ring, so it never reads as built or proposed.
  if (dashed) ctx.setLineDash([7, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (text) {
    // A chemical symbol instead of a drawn icon (minerals).
    ctx.fillStyle = fg;
    ctx.font = `700 ${text.length > 1 ? 24 : 28}px Archivo, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, S / 2, S / 2 + 1);
    map.addImage(name, ctx.getImageData(0, 0, S, S), { pixelRatio: 2.5 });
    return;
  }
  const k = 1.5; // 24-unit icon → 36 px, centred
  ctx.save();
  ctx.translate(S / 2 - 12 * k, S / 2 - 12 * k);
  ctx.scale(k, k);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [, tag, attrs] of (ICO[iconKey] ?? '').matchAll(/<(path|circle|rect)([^>]*)\/>/g)) {
    const a = Object.fromEntries([...attrs.matchAll(/([a-z]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    if (tag === 'path') ctx.stroke(new Path2D(a.d));
    else if (tag === 'circle') {
      ctx.beginPath();
      ctx.arc(+a.cx, +a.cy, +a.r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(+a.x, +a.y, +a.width, +a.height, +(a.rx ?? 0));
      ctx.stroke();
    }
  }
  ctx.restore();
  map.addImage(name, ctx.getImageData(0, 0, S, S), { pixelRatio: 2.5 });
}
// The route numbers, riding on their lines: the same plate, in the same colour, as in the pages.
function addRouteBadges() {
  const feats = lines.rail().map((f) => {
    const n = String(f.properties.id);
    const cv = document.createElement('canvas');
    const w = 20 + n.length * 17, h = 38;
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(0, 0, w, h, 11); ctx.fill();
    ctx.fillStyle = routeColor(n);
    ctx.beginPath(); ctx.roundRect(3.5, 3.5, w - 7, h - 7, 8); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 25px Archivo, "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(n, w / 2, h / 2 + 1.5);
    map.addImage(`no-${n}`, ctx.getImageData(0, 0, w, h), { pixelRatio: 2 });
    const { id, category, dept } = f.properties;
    return { type: 'Feature', properties: { id, category, dept, tier: 'national' }, geometry: { type: 'Point', coordinates: along(f.geometry.coordinates, f._cum, f._cum.at(-1) * (BADGE_AT[id] ?? 0.5)) } };
  });
  map.addSource('route-badges', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
  map.addLayer({ id: 'route-badges', type: 'symbol', source: 'route-badges', maxzoom: 9.6, layout: { 'icon-image': ['concat', 'no-', ['get', 'id']], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 5.8, 0.6, 7.4, 0.95, 9, 1.1] } });
  // Close up, one number in the middle of a route is rarely in view, so the number repeats along the line.
  map.addLayer({ id: 'route-badges-near', type: 'symbol', source: 'plan', minzoom: 9.6, filter: ['all', isLine, ['==', ['get', 'mode'], RAIL_MODE]], layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'icon-image': ['concat', 'no-', ['get', 'id']], 'icon-rotation-alignment': 'viewport', 'icon-pitch-alignment': 'viewport', 'icon-size': 1.1, 'icon-padding': 40 } });
}
// Where along its line a number sits, when the middle is crowded.
const BADGE_AT = { 2: 0.6, 4: 0.7, 35: 0.3, 47: 0.22 };
const isLight = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.62;
};
// A colour dark enough to draw an icon with on white.
const deep = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * 0.6)).join(',')})`;
};
function addIconLayers() {
  for (const k of ['station', 'terminal', 'site', 'toll', 'rivercross']) addBadge(`pi-${k}`, CAT_ICON[k], CATS[k].color, isLight(CATS[k].color) ? '#0d1117' : '#ffffff');
  for (const [k, c] of Object.entries(DEV_THEMES)) {
    addBadge(`dp-${k}`, THEME_ICON[k], c, isLight(c) ? '#0d1117' : '#ffffff');
    addBadge(`de-${k}`, THEME_ICON[k], '#ffffff', deep(c));
    addBadge(`dv-${k}`, THEME_ICON[k], '#ffffff', deep(c), true);
  }
  for (const [k, v] of Object.entries(KIND_STYLE)) addKindBadge(`dk-${k}`, v);
  const size = PHONE.matches ? 1.15 : 1;
  const icon = (image, extra = {}) => ({ 'icon-image': image, 'icon-size': ['interpolate', ['linear'], ['zoom'], 9.5, 0.75 * size, 13, size], 'icon-allow-overlap': true, ...extra });
  const before = 'labels-lines-local';
  map.addLayer({ id: 'icons-plan-major', type: 'symbol', source: 'plan', minzoom: 9.5, filter: PLAN_ICON_FILTERS['icons-plan-major'], layout: icon(['concat', 'pi-', ['get', 'category']]) }, before);
  map.addLayer({ id: 'icons-plan-minor', type: 'symbol', source: 'plan', minzoom: 11, filter: PLAN_ICON_FILTERS['icons-plan-minor'], layout: icon(['concat', 'pi-', ['get', 'category']]) }, before);
  const devImg = ['case', ['in', ['get', 'kind'], ['literal', Object.keys(KIND_STYLE)]], ['concat', 'dk-', ['get', 'kind']], ['==', ['get', 'status'], 'proposed'], ['concat', 'dp-', ['get', 'theme']], ['==', ['get', 'status'], 'potential'], ['concat', 'dv-', ['get', 'theme']], ['concat', 'de-', ['get', 'theme']]];
  const pt = ['all', isPoint, ['!=', ['get', 'kind'], 'protectedLabel']];
  // Proposed sites draw above existing ones.
  map.addLayer({ id: 'icons-dev-minor', type: 'symbol', source: 'dev', minzoom: 12, filter: ['all', pt, ['in', ['get', 'kind'], ['literal', MINOR_KINDS]]], layout: icon(devImg, { 'symbol-sort-key': ['case', ['==', ['get', 'status'], 'proposed'], 1, 0] }) }, before);
  map.addLayer({ id: 'icons-dev-main', type: 'symbol', source: 'dev', minzoom: 9.5, filter: ['all', pt, ['!', ['in', ['get', 'kind'], ['literal', MINOR_KINDS]]]], layout: icon(devImg, { 'symbol-sort-key': ['case', ['==', ['get', 'status'], 'proposed'], 1, 0] }) }, before);
}

// ===========================================================================
// Up close: today's buildings (flat, on the street map), gentle flow pulses on national routes, and a slow
// orbiting "3D view" over the real terrain. (Hand-made block models of plan objects were tried and removed:
// they looked crude. Realistic models, if added later, should come from proper 3D artwork.)
// ===========================================================================
function addModels() {
  const before = 'labels-lines-local';
  map.on('zoom', maybeLoadBuildings);
  maybeLoadBuildings();
  // Gentle flow pulses along national routes (as in the original Antigravity map).
  map.addLayer({ id: 'flow-national', type: 'line', source: 'plan', minzoom: 6.5, filter: ['all', isLine, tierIs('national'), inCats(['corridor', 'trunk', 'ring'])], paint: { 'line-color': '#ffffff', 'line-opacity': 0.32, 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.8, 12, 2], 'line-dasharray': [0, 4, 3] } }, 'sel-glow');
  animate3D();
  map.on('moveend', maybeLoadModels);
  map.on('moveend', maybeLoadCap3d);
  map.on('move', refreshCap3dTel);
  map.on('idle', refreshCap3dTel);
  maybeLoadModels();
  maybeLoadCap3d();
}

// Today's buildings: the real outline of every building mapped in Haiti (OpenStreetMap, Google and Microsoft, gathered
// by Overture Maps; files cut by tools/build-buildings.mjs), drawn flat on the street map while 3D is off. On the photo
// and in 3D there are none, and nothing is fetched: only things of the plan stand up in 3D.
// (They used to stand as 3D blocks and houses, buildings3d.js: removed on 2026-12-22, they looked crude.)
//   x = stands on a 3D model place (left out).
const BLD = { dir: 'data/buildings/', v: '20261116a', from: PHONE.matches ? 15 : 14.3 };
const flatBuildings = () => !state.terrain && state.base !== 'satellite';
const loadScript = (src) => new Promise((ok, fail) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => fail(new Error('could not load ' + src)) })));
function maybeLoadBuildings() {
  const before = 'st-road-names'; // under every name, icon and point of the map
  if (maybeLoadBuildings.started || !flatBuildings() || map.getZoom() < BLD.from - 1 || !map.getLayer(before)) return;
  maybeLoadBuildings.started = true;
  map.off('zoom', maybeLoadBuildings);
  Promise.all([fetch(`${BLD.dir}index.json?v=${BLD.v}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no buildings index')))), loadScript('https://unpkg.com/pmtiles@3.2.1/dist/pmtiles.js')])
    .then(([index]) => {
      // The country is cut into a few files, west to east; a tile's column number says which file holds it.
      const parts = index.parts.map((p) => ({ ...p, file: new pmtiles.PMTiles(new URL(`${BLD.dir}${p.file}?v=${BLD.v}`, location.href).href) }));
      maplibregl.addProtocol('hb', async (req, abort) => {
        const [z, x, y] = req.url.slice(5).split('/').map(Number);
        const part = parts.find((p) => x >= p.x0 && x <= p.x1);
        const tile = part && (await part.file.getZxy(z, x, y, abort.signal));
        return { data: tile?.data ?? new Uint8Array() };
      });
      map.addSource('bld', { type: 'vector', tiles: ['hb://{z}/{x}/{y}'], minzoom: index.zoom, maxzoom: index.zoom, bounds: index.bounds, attribution: 'Buildings © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://docs.overturemaps.org/attribution/">Overture Maps Foundation</a>, Google, Microsoft' });
      map.addLayer({ id: 'bld-flat', type: 'fill', source: 'bld', 'source-layer': 'b', minzoom: BLD.from, filter: ['!', ['has', 'x']], paint: { 'fill-color': '#dcd5c8', 'fill-outline-color': '#beb5a5', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], BLD.from, 0, BLD.from + 0.7, 1] } }, before);
      syncBuildings();
    })
    .catch((e) => console.warn('Buildings not loaded:', e));
}
// Called when 3D or the base map changes.
function syncBuildings() {
  if (map.getLayer('bld-flat')) map.setLayoutProperty('bld-flat', 'visibility', flatBuildings() ? 'visible' : 'none');
  else maybeLoadBuildings();
}

// Real 3D models (models3d.js, ASSET_CREDITS.md): a few places in the plan shown with models made by 3D artists.
// The models file and three.js are fetched only the first time the map is zoomed in near one of them.
// `near`: the plan item the place belongs to (matched by name, or by kind + nearest point); `view`: how the
// card's 3D view button frames it (centre, zoom, bearing), so the models are in sight.
// Views start on the sunlit side (the sun in models3d.js is in the east-south-east), close enough that a
// 40 m plane or a 130 m ship is more than a speck, then the slow orbit takes over.
const MODEL_SITE = { station: 'Gonaïves · Porte Saint-Marc', view: { center: [-72.67594, 19.4296], zoom: 18.4, bearing: 215, pitch: 68 } };
const MODEL_PLACES = [
  { type: 'rail', name: MODEL_SITE.station, view: MODEL_SITE.view },
  // The airport's view is worked out from the runway in resolveModelPlaces (the terminal, its planes and its square).
  // `place` is its plan item, `walk` counts from the middle of the runway, like the drawing in places3d.js.
  { type: 'airport', kind: 'airportHub', place: 'd9025', at: [-72.50473, 19.10092], view: { zoom: 17.2, pitch: 62 }, walk: [175, 319, 425, 504] },
  { type: 'wind', kind: 'wind', at: [-72.06375, 18.59542], view: { zoom: 15.9, bearing: 265, pitch: 72 } },
  { type: 'solar', kind: 'solar', at: [-72.64708, 19.35375], view: { zoom: 18, bearing: 20, pitch: 56 } },
  { type: 'ship', kind: 'portHub', place: 'd2513', at: [-72.349216, 18.556461], dock: [-72.349216, 18.556461], sea: [-72.376716, 18.561661], brg: 100.29, seaLevel: true, view: { center: [-72.34882, 18.55703], zoom: 17.6, bearing: 45, pitch: 62, phone: { zoom: 16.5 } }, walk: [62, -28, 160, 252] },
  // Drawn in the browser (places3d.js): `brg` is the direction of the place's own long side, `item` its plan item.
  // Each stands on open land: no mapped house within its painted ground.
  { type: 'town', item: 'd2512', center: [-71.9305, 19.6494], line: 38, view: { zoom: 16.7, bearing: 24, pitch: 62, phone: { center: [-71.9303, 19.6483], zoom: 16.5, bearing: 2 } }, walk: [-368, -314, 368, 266] },
  { type: 'farm', item: 'd2415', center: [-72.19209, 19.672585], brg: 92.35, view: { zoom: 17.1, bearing: 48, pitch: 60 }, walk: [-83, -105, 245, 245] },
  { type: 'water', item: 'd2363', center: [-72.64684, 18.51557], brg: 131, view: { zoom: 17.4, bearing: 20, pitch: 58, phone: { center: [-72.6466, 18.5154], zoom: 17.7, bearing: 100 } }, walk: [-111, -85, 171, 85] },
  { type: 'dam', item: 'd2463', center: [-72.3231, 19.09643], brg: 200.4, view: { zoom: 17.2, bearing: 88, pitch: 62 } },
  { type: 'clinic', item: 'd2549', center: [-71.84922, 19.08453], brg: 100, view: { zoom: 17.5, bearing: -20, pitch: 60 }, walk: [-122, -150, 98, 111] },
  { type: 'drink', item: 'd2350', center: [-72.65356, 19.40602], brg: 75, view: { zoom: 17.7, bearing: -30, pitch: 60 }, walk: [-140, -106, 128, 110] },
  { type: 'campus', item: 'd2620', center: [-72.63369, 19.24414], brg: 47, view: { center: [-72.6344, 19.2450], zoom: 17.3, bearing: -52, pitch: 58 }, walk: [-145, -29, 145, 231] },
];
// Stations on steep ground stand on high pillars (models3d.js): seen from a little further off, so that all of it is in the picture.
// `turn`: seen from the other side, where a hill stands in the way.
const STATION_VIEWS = { 310: { zoom: 17.6 }, 336: { zoom: 17.6, phone: { zoom: 18.2 } } };
// The station house (red roof, small square) beside the platform (decision by the Desk, 2026-12-24): 74 m back from the station point,
// left of the line, unless named here. null: none, the ground is steep, or a line or water is in the way. side -1: right of the line.
// 308 stands on route 40, whose places one can see one after another: its track runs on into the route's line. 403 stands at the end of 34; 33 runs on through it.
const STATION_LINES = { 308: 'PAP to Hinche', 403: 'Jean-Rabel to Anse-Rouge' };
const STATION_HOUSES = { 309: null, 310: null, 314: null, 322: null, 332: null, 334: null, 336: null, 306: { u: -50, side: -1 }, 308: { u: -74, side: -1 }, 313: { u: -74, side: -1 }, 316: { u: -100, side: -1 }, 318: { u: -100, side: 1 }, 319: { u: -74, side: -1 }, 320: { u: -50, side: -1 }, 323: { u: -74, side: -1 }, 325: { u: -100, side: 1 }, 329: { u: -50, side: 1 }, 330: { u: -50, side: -1 }, 331: { u: -100, side: -1 }, 338: { u: -50, side: -1 }, 378: { u: -100, side: -1 }, 403: { u: -100, side: -1 } };
// The finished 3D places along a route (way3d.js), in the order one meets them. km: along the line. Found with
// tools/look/places/spots.mjs 40: each mouth at the nearest good hillside to where the tunnel begins or ends in data/numbers.json
// (km `hole`), `up`: how high the way lies over the ground there. turn, zoom, pitch: how the camera looks, turned from the line's direction.
const LINE_PLACES = {
  40: [
    { kind: 'station', id: 308 },
    { kind: 'mouth', key: 'in1', at: 17.697, into: 1, hole: 9.17, turn: -34, zoom: 17.9, pitch: 70 },
    { kind: 'mouth', key: 'out1', at: 26.87, into: -1, hole: 9.17, turn: 214, zoom: 17.9, pitch: 70 },
    { kind: 'river', key: 'river', at: 37.532, up: 24, ends: [37.307, 38.817] },
    { kind: 'viaduct', key: 'viaduct', at: 42.362, up: 29, turn: -50, zoom: 17.2, pitch: 72 },
    { kind: 'mouth', key: 'in2', at: 48.349, into: 1, hole: 9.76, turn: -34, zoom: 17.9, pitch: 70 },
    { kind: 'mouth', key: 'out2', at: 58.106, into: -1, hole: 9.76, turn: 214, zoom: 17.9, pitch: 70 },
    { kind: 'station', id: 323 },
  ],
  // No tunnels on 2 and 7: their high bridges near the towns, found with tools/look/places/cand.mjs. near: the town, for the name. sea: the shore lies right (1) of the line, no trees there.
  2: [
    { kind: 'station', id: 336 },
    { kind: 'viaduct', key: 'petit', near: 'Petit-Goâve', at: 22.9, up: 30, turn: -50, zoom: 17.2, pitch: 72 },
    { kind: 'viaduct', key: 'grand', near: 'Grand-Goâve', at: 32.9, up: 48, turn: -50, zoom: 17, pitch: 72 },
    { kind: 'river', key: 'river', at: 57.55, up: 11, turn: -50, zoom: 17.4, pitch: 70 },
    { kind: 'viaduct', key: 'gressier', near: 'Gressier', at: 64.1, up: 42, turn: -50, zoom: 17, pitch: 72 },
    { kind: 'station', id: 306 },
  ],
  7: [
    { kind: 'station', id: 319 },
    { kind: 'viaduct', key: 'first', near: 'Saint-Marc', at: 1.3, up: 14, sea: 1, turn: -50, zoom: 17.4, pitch: 70 },
    { kind: 'viaduct', key: 'arcahaie', near: 'Arcahaie', at: 40.7, up: 15, turn: -50, zoom: 17.4, pitch: 70 },
    { kind: 'viaduct', key: 'cabaret', near: 'Cabaret', at: 60.6, up: 24, turn: -50, zoom: 17.2, pitch: 72 },
    { kind: 'river', key: 'river', at: 82.41, up: 11, turn: -50, zoom: 17.4, pitch: 70 },
    { kind: 'station', id: 307 },
  ],
  // With tunnels: each entrance at the best hillside near the place in the data (tools/look/places/mouths.mjs), hole: km between the two as drawn.
  // reach: only so many km of track are built, where rising ground further out would lift it high above the entrance (tools/look/places/stand.mjs).
  // also: a second route on the same track there, its line gives way, too.
  // over, raise: one long low bridge: further rivers under it, and the stretch where it stays above the flat wet land (deckFloor in lineway.js).
  // next: the other tunnel begins or ends so near (km) that one piece of open track joins the two. river: the river's name, where the plan's own marker stands further off.
  // On its low way (docs/route-45-low-way.md): two tunnels instead of five.
  45: [
    { kind: 'station', id: 335 },
    { kind: 'mouth', key: 'in1', at: 0.67, into: 1, hole: 2.68, reach: 0.4, turn: -34, zoom: 17.9, pitch: 70 },
    { kind: 'mouth', key: 'out1', at: 3.35, into: -1, hole: 2.68, turn: 214, zoom: 17.9, pitch: 70 },
    { kind: 'viaduct', key: 'negres', near: 'Fond-des-Nègres', at: 22.3, up: 19, turn: -50, zoom: 17.2, pitch: 72 },
    { kind: 'viaduct', key: 'aquin', near: 'Aquin', at: 41.4, up: 71, turn: -50, zoom: 16.7, pitch: 72 },
    { kind: 'mouth', key: 'in2', at: 55.55, into: 1, hole: 3.25, reach: 0.6, turn: -34, zoom: 17.9, pitch: 70 },
    { kind: 'mouth', key: 'out2', at: 58.8, into: -1, hole: 3.25, turn: 214, zoom: 17.9, pitch: 70 },
    { kind: 'viaduct', key: 'cavaillon', near: 'Cavaillon', at: 74.2, up: 56, turn: -50, zoom: 16.9, pitch: 72 },
    { kind: 'river', key: 'river', river: 'Rivière de Cavaillon', at: 78.96, up: 73, turn: -50, zoom: 16.9, pitch: 72 },
    { kind: 'station', id: 317 },
  ],
  35: [
    { kind: 'station', id: 315 },
    { kind: 'mouth', key: 'in', at: 7.082, into: 1, hole: 1.95, turn: -34, zoom: 17.9, pitch: 70 },
    { kind: 'mouth', key: 'out', at: 9.034, into: -1, hole: 1.95, turn: 214, zoom: 17.9, pitch: 70 },
    { kind: 'viaduct', key: 'gros', near: 'Gros-Morne', at: 15, up: 72, turn: -50, zoom: 16.7, pitch: 72 },
    { kind: 'viaduct', key: 'bassin', near: 'Bassin-Bleu', at: 41.844, up: 43, turn: -50, zoom: 17, pitch: 72 },
    { kind: 'river', key: 'river', river: 'Trois-Rivières', at: 49.9, reach: 1.9, up: 62, ends: [48.94, 51.6] },
    { kind: 'station', id: 332 },
  ],
  42: [
    { kind: 'station', id: 322 },
    { kind: 'viaduct', key: 'first', near: 'Saint-Marc', at: 5.5, up: 43, turn: -50, zoom: 16.6, pitch: 72 },
    { kind: 'river', key: 'river', at: 17.76, up: 11, turn: -50, zoom: 17.4, pitch: 70 },
    { kind: 'viaduct', key: 'petite', near: "Petite-Rivière-de-l'Artibonite", at: 25.4, up: 31, turn: -50, zoom: 16.6, pitch: 72 },
    { kind: 'mouth', key: 'in1', at: 31.746, into: 1, hole: 16.26, turn: -34, zoom: 17.9, pitch: 70 },
    { kind: 'mouth', key: 'out1', at: 48.005, into: -1, hole: 16.26, turn: 214, zoom: 17.9, pitch: 70 },
    { kind: 'viaduct', key: 'maissade', near: 'Maïssade', at: 61.38, up: 25, turn: -50, zoom: 17.2, pitch: 72 },
    { kind: 'station', id: 325 },
  ],
  // On its low valley way (docs/route-46-valley.md) route 46 has no long tunnel: its highest bridge, the one near Saint-Michel, one near Maïssade.
  46: [
    { kind: 'station', id: 313 },
    { kind: 'viaduct', key: 'high', at: 19.94, up: 40, ends: [19.42, 20.46] },
    { kind: 'viaduct', key: 'michel', near: "Saint-Michel-de-l'Attalaye", at: 35.7, up: 43, ends: [34.84, 36.52] },
    { kind: 'viaduct', key: 'maissade', near: 'Maïssade', at: 67.46, up: 19, ends: [67.16, 67.7] },
    { kind: 'station', id: 324 },
  ],
  // The first bridge and entrance out of Gonaïves: until 2026-12-29 they were listed under route 46, which ran on the same track.
  31: [
    { kind: 'station', id: 313 },
    { kind: 'viaduct', key: 'high', at: 17.68, up: 63, ends: [17.36, 18.28] },
    { kind: 'mouth', key: 'in1', at: 18.854, into: 1, hole: 16.55, turn: -34, zoom: 17.9, pitch: 70 },
    { kind: 'mouth', key: 'out1', at: 35.4, into: -1, hole: 16.55, turn: 214, zoom: 17.9, pitch: 70 },
    { kind: 'viaduct', key: 'limbe', near: 'Limbé', at: 43.7, up: 29, ends: [43.16, 44.14] },
  ],
  1: [
    { kind: 'station', id: 330 },
    { kind: 'viaduct', key: 'corail', near: 'Corail', at: 23.712, up: 26, turn: -50, zoom: 17.3, pitch: 72 },
    { kind: 'viaduct', key: 'pestel', near: 'Pestel', at: 35.312, up: 78, ends: [34.692, 35.812] },
    { kind: 'mouth', key: 'in1', at: 40.202, into: 1, hole: 2.38, ends: [39.922, 40.202], turn: -48 },
    { kind: 'mouth', key: 'out1', at: 42.582, into: -1, hole: 2.38, reach: 1.1, cover: 0.16, ends: [42.582, 42.742], turn: -48 },
    { kind: 'mouth', key: 'in2', at: 44.352, into: 1, hole: 2.21, reach: 0.6, turn: -34, zoom: 17.9, pitch: 70 },
    { kind: 'mouth', key: 'out2', at: 46.562, into: -1, hole: 2.21, turn: 214, zoom: 17.9, pitch: 70 },
    { kind: 'viaduct', key: 'baraderes', near: 'Baradères', at: 50.212, up: 82, turn: -50, zoom: 16.6, pitch: 72 },
    { kind: 'river', key: 'anse', river: 'Grande Rivière de Nippes', at: 89.62, over: [91.07], raise: [89.4, 91.05], reach: 1.8, up: 14, ends: [89.15, 91.3] },
    { kind: 'station', id: 335 },
  ],
  3: [
    { kind: 'station', id: 316 },
    { kind: 'viaduct', key: 'camp', near: 'Camp-Perrin', at: 18.16, up: 43, ends: [16.66, 18.98], turn: -50, zoom: 16.9, pitch: 72 },
    { kind: 'mouth', key: 'in1', at: 21.17, into: 1, hole: 14.89, turn: -34, zoom: 17.9, pitch: 70 },
    { kind: 'mouth', key: 'out1', at: 36.06, into: -1, hole: 14.89, turn: 214, zoom: 17.9, pitch: 70 },
    { kind: 'river', key: 'jeremie', river: 'Rivière La Voldrogue', at: 59.9, over: [60.7], also: 1, up: 20, ends: [59.51, 61.36] },
    { kind: 'station', id: 330 },
  ],
};
// The tunnel an entrance of the list belongs to: the drawing may stand up to about 1.4 km from the place in the data.
const wayTunnel = (id, x) => (tunnelList().find((g) => g.f.properties.id === id)?.list ?? []).map((k) => [Math.abs((x.into > 0 ? k.from : k.to) - x.at), k]).sort((a, b) => a[0] - b[0]).find(([d]) => d < 1.5)?.[1];
// One camera rule for all: from above and far enough off to see the whole piece, as at route 41's bridge. `ends`: the km where it begins and ends
// (tools/look/places/land.mjs), for an entrance the open end and the entrance, behind which its planted roof reaches `cover` km.
function wayView(x, T) {
  const DEG = Math.PI / 180, phone = PHONE.matches, box = map.getContainer(), W = box.clientWidth, H = box.clientHeight, left = phone ? 0 : leftCover();
  const [a, b] = x.ends.map((d) => (d === x.at && x.into ? d + x.into * (x.cover ?? 0.07) : d)), o = T.at((a + b) / 2), k = Math.cos(o[1] * DEG);
  const pts = Array.from({ length: 13 }, (_, i) => { const p = T.at(a + ((b - a) * i) / 12); return [(p[0] - o[0]) * 111320 * k, (p[1] - o[1]) * 110574, (x.up ?? 6) * Math.sin((i / 12) * Math.PI)]; });
  const turn = x.turn ?? (phone ? -38 : -65), pitch = 60, bearing = Math.atan2(pts[12][0] - pts[0][0], pts[12][1] - pts[0][1]) / DEG + (x.into < 0 ? 180 - turn : turn); // into a hill one looks at the entrance, also where the train comes out
  const [s, c, sp, cp] = [Math.sin(bearing * DEG), Math.cos(bearing * DEG), Math.sin(pitch * DEG), Math.cos(pitch * DEG)], far = 1.5 * H; // far: the camera's distance in pixels
  const room = { x0: left - W / 2 + (phone ? 16 : 45), x1: W / 2 - (phone ? 16 : 75), y0: 200 - H / 2, y1: H / 2 - 110 }, most = phone ? 16.4 : 16.9;
  let e = 0, n = 0, zoom = 15; // moved and drawn nearer until the whole piece lies in the free part of the screen
  for (let i = 0; i < 24; i++) {
    const px = 2 ** zoom / (78271.517 * k), q = pts.map(([pe, pn, up]) => { const r = ((pe - e) * c - (pn - n) * s) * px, f = ((pe - e) * s + (pn - n) * c) * px, u = up * px, g = far / Math.max(far / 4, far + f * sp - u * cp); return [r * g, (f * cp + u * sp) * g]; });
    const [x0, x1, y0, y1] = [0, 1].flatMap((j) => [Math.min(...q.map((v) => v[j])), Math.max(...q.map((v) => v[j]))]);
    const r = ((x0 + x1 - room.x0 - room.x1) / 2 / px) * 0.8, f = ((y0 + y1 - room.y0 - room.y1) / 2 / px / cp) * 0.6;
    e += r * c + f * s; n += f * c - r * s;
    zoom = Math.min(most, zoom + 0.7 * Math.log2(Math.min((room.x1 - room.x0) / (x1 - x0), (room.y1 - room.y0) / Math.max(y1 - y0, 1))));
  }
  return { center: [o[0] + e / (111320 * k), o[1] + n / 110574], zoom, pitch, bearing };
}
// The 3D places of route `id` for models3d.js, with their views.
function wayPlaces(id) {
  const f = plan.features.find((x) => x.properties.id === id), T = wayTrack(f.geometry.coordinates), DEG = Math.PI / 180;
  return LINE_PLACES[id].filter((x) => x.kind !== 'station').map((x) => {
    if (x.ends) { const view = wayView(x, T); return { ...x, type: 'way', id: `${id}-${x.key}`, route: id, props: f.properties, coords: f.geometry.coordinates, also: x.also && plan.features.find((q) => q.properties.id === x.also), km: x.hole ? x.hole / 2 : 0, center: view.center, radius: 0.02, view }; }
    const bearing = T.heading(x.at) / DEG + x.turn, c = T.at(x.at), d = (x.up ?? 6) * Math.tan(x.pitch * DEG) * 0.8; // aimed past the deck by its height, so that the deck comes to the middle of the screen
    const center = [c[0] + (Math.sin(bearing * DEG) * d) / (111320 * Math.cos(c[1] * DEG)), c[1] + (Math.cos(bearing * DEG) * d) / 110574];
    return { ...x, type: 'way', id: `${id}-${x.key}`, route: id, props: f.properties, coords: f.geometry.coordinates, also: x.also && plan.features.find((q) => q.properties.id === x.also), km: x.hole ? x.hole / 2 : 0, center: c, radius: 0.015, view: { center, zoom: x.zoom, pitch: x.pitch, bearing } };
  });
}
let modelPlaces = null;
function resolveModelPlaces() {
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const nearest = (kind, at) => dev.features.filter((f) => f.properties.kind === kind && f.geometry.type === 'Point').sort((a, b) => d2(a.geometry.coordinates, at) - d2(b.geometry.coordinates, at))[0];
  return [...Object.keys(LINE_PLACES).flatMap((id) => wayPlaces(+id)), ...MODEL_PLACES.flatMap((p) => {
    if (typeof p.item === 'string') {
      const place = { ...p, item: devById.get(p.item), radius: 0.03 };
      if (!place.item) return [];
      if (p.type !== 'town') return place;
      // The town lies along its railway, 324 m from it, and gets the station and trains of the Gonaïves scene.
      const c = p.center, mLat = 110540, mLng = 111320 * Math.cos((c[1] * Math.PI) / 180), way = plan.features.find((f) => f.properties.id === p.line).geometry.coordinates;
      const i = way.findIndex((q, k) => k && q[0] >= c[0]), a = way[i - 1], b = way[i];
      const d = [(b[0] - a[0]) * mLng, (b[1] - a[1]) * mLat], len = Math.hypot(d[0], d[1]), u = [d[0] / len, d[1] / len];
      const s = (c[0] - a[0]) * mLng * u[0] + (c[1] - a[1]) * mLat * u[1] + 74; // the platform is centred on the square
      const stop = [a[0] + (u[0] * s) / mLng, a[1] + (u[1] * s) / mLat];
      place.brg = (Math.atan2(u[0], u[1]) * 180) / Math.PI;
      return [place, { type: 'rail', id: '-town', name: '-', center: stop, station: stop, radius: 0.03, line: [...way.slice(0, i), stop] }];
    }
    if (p.type === 'rail') {
      const routes = new Map(plan.features.filter((f) => f.geometry.type === 'LineString').map((f) => [f.properties.name, f]));
      const all = plan.features.filter((f) => f.properties.category === 'station' && f.geometry.type === 'Point').map((st) => {
        // Every station of the plan: the same one, at the end of the first of its lines that reaches it.
        const c = st.geometry.coordinates, name = st.properties.name;
        const first = (st.properties.serves ?? '').split(' · ')[0];
        const route1 = routes.get(STATION_LINES[st.properties.id] ?? first);
        let line = route1?.geometry.coordinates;
        if (!line) return null;
        if (d2(line[0], c) < d2(line.at(-1), c)) line = [...line].reverse(); // the line ends at the station
        const join = LINE_PLACES[route1.properties.id] ? { route: route1.properties.id, props: route1.properties, coords: route1.geometry.coordinates, last: line === route1.geometry.coordinates } : null;
        const own = STATION_HOUSES[st.properties.id], house = own === undefined ? { u: -74, side: 1 } : own;
        const end = STATION_LINES[st.properties.id] ? line.at(-1) : c, rail = { type: 'rail', name, center: end, station: end, line, house, join };
        return name === MODEL_SITE.station ? { ...rail, view: p.view, radius: 0.06 } : { ...rail, id: `-${st.properties.id}`, ring: true, radius: 0.015, own: STATION_VIEWS[st.properties.id] };
      }).filter(Boolean);
      // The view of the first one (Gonaïves), taken along with the line's direction, serves for all.
      const towards = ({ center: c, line }) => {
        const k = Math.cos((c[1] * Math.PI) / 180), m = ([x, y]) => [(x - c[0]) * 111320 * k, (y - c[1]) * 110540];
        let b = m(line.at(-2));
        for (let i = line.length - 2; i >= 0; i--) { // the point 150 m down the line, the length of the platform
          const q = m(line[i]), r = m(line[i + 1]), dq = Math.hypot(...q), dr = Math.hypot(...r);
          if (dq >= 150) { const s = (150 - dr) / (dq - dr); b = [r[0] + (q[0] - r[0]) * s, r[1] + (q[1] - r[1]) * s]; break; }
        }
        return { a: Math.atan2(-b[0], -b[1]), k, m };
      };
      const first = all.find((x) => x.view);
      if (!first) return all;
      const o = towards(first), [e, n] = o.m(first.view.center);
      const u = e * Math.sin(o.a) + n * Math.cos(o.a), v = e * Math.cos(o.a) - n * Math.sin(o.a);
      return all.map((x) => {
        const { a, k } = towards(x);
        // With a station house: looking along the train to the house behind it, from the other side of the track.
        if (x.house) {
          const { u: hu, side } = x.house, U = hu + 6, W = -13 * side; // W: metres to the right of the line
          return { ...x, view: { zoom: 18.35, pitch: 62, bearing: (a * 180) / Math.PI - 142 * side, phone: { zoom: 19 }, center: [x.center[0] + (U * Math.sin(a) + W * Math.cos(a)) / (111320 * k), x.center[1] + (U * Math.cos(a) - W * Math.sin(a)) / 110540] } };
        }
        if (x.view) return x;
        return { ...x, view: { ...first.view, ...(x.own ? { zoom: x.own.zoom, pitch: 60, phone: x.own.phone } : {}), bearing: first.view.bearing + (x.own?.turn ?? 0) + ((a - o.a) * 180) / Math.PI, center: [x.center[0] + (u * Math.sin(a) + v * Math.cos(a)) / (111320 * k), x.center[1] + (u * Math.cos(a) - v * Math.sin(a)) / 110540] } };
      });
    }
    if (p.type === 'airport') {
      const hub = nearest('airportHub', p.at);
      const rw = dev.features.filter((f) => f.properties.kind === 'runway').sort((a, b) => d2(a.geometry.coordinates[0], p.at) - d2(b.geometry.coordinates[0], p.at))[0];
      if (!hub || !rw) return null;
      const [a, b] = [rw.geometry.coordinates[0], rw.geometry.coordinates.at(-1)];
      // Frame the terminal, which stands 300 m past the middle of the runway and 300 m to its side, seen at an angle from there.
      const mLat = 110540, mLng = 111320 * Math.cos((a[1] * Math.PI) / 180);
      const d = [(b[0] - a[0]) * mLng, (b[1] - a[1]) * mLat], len = Math.hypot(d[0], d[1]);
      const dir = [d[0] / len, d[1] / len], right = [dir[1], -dir[0]];
      const h = hub.geometry.coordinates;
      const side = ((h[0] - a[0]) * mLng) * right[0] + ((h[1] - a[1]) * mLat) * right[1] < 0 ? -1 : 1;
      const at = (u, v) => [a[0] + (dir[0] * u + right[0] * v * side) / mLng, a[1] + (dir[1] * u + right[1] * v * side) / mLat];
      const up = (Math.atan2(dir[0], dir[1]) * 180) / Math.PI;
      // A phone's picture is tall and narrow: stand a little further back.
      const view = { ...p.view, center: at(len / 2 - 300 * side, 300), bearing: up - side * 60, ...(PHONE.matches ? { zoom: 16.5 } : {}) };
      return { ...p, view, brg: up + (side < 0 ? 0 : 180), center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], radius: 0.07, runway: [a, b], item: hub };
    }
    const f = nearest(p.kind, p.at);
    if (!f) return null;
    const c = p.type === 'ship' ? p.dock : f.geometry.coordinates;
    return { ...p, center: c, radius: p.type === 'wind' ? 0.05 : 0.04, item: f };
  }).filter(Boolean)];
}
// The 3D-view framing for a plan item that has models, if any.
function modelView(f) {
  if (!modelPlaces) return null;
  const p = modelPlaces.find((m) => (m.type === 'rail' ? f.properties.name === m.name : m.item === f));
  const wider = PHONE.matches ? { rail: 0.7, farm: 0.9, water: 1, dam: 0.4, clinic: 0.9, drink: 1, campus: 1 }[p?.type] ?? 0 : 0; // so the whole of it fits
  const v = p?.view && { center: p.center, ...p.view, ...(PHONE.matches ? p.view.phone : {}) };
  return v ? { center: v.center, zoom: v.zoom - wider, bearing: v.bearing, pitch: v.pitch, clear: p.brg != null || p.type === 'rail' } : null; // clear: centred beside the panel
}
let models3D = null;
function maybeLoadModels() {
  if (maybeLoadModels.started || map.getZoom() < 12.5 || !plan) return;
  modelPlaces ??= resolveModelPlaces();
  const c = map.getCenter();
  if (!modelPlaces.some((p) => Math.abs(c.lng - p.center[0]) < p.radius + 0.03 && Math.abs(c.lat - p.center[1]) < p.radius + 0.03)) return;
  maybeLoadModels.started = true;
  import('./models3d.js?v=20261231a')
    .then((m) => {
      models3D = m.addModels3D(map, { places: modelPlaces, before: 'labels-lines-local', reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
      // Labels are never hidden by 3D objects, so the modelled line's name would print across its own station
      // and train. Up close, that one name steps aside.
      map.setPaintProperty('labels-lines', 'text-opacity', ['step', ['zoom'], 1, 16.5, ['case', ['in', ['get', 'name'], ['literal', plan.features.filter((f) => f.properties.category === 'station').flatMap((f) => f.properties.serves.split(' · '))]], 0, 1]]);
      map.setPaintProperty('dev-labels', 'text-opacity', ['step', ['zoom'], 1, 15.5, ['case', ['in', ['get', 'id'], ['literal', MODEL_PLACES.map((p) => p.item ?? p.place).filter(Boolean)]], 0, 1]]);
    })
    .catch((e) => console.warn('3D models not loaded:', e));
}

// ---------------------------------------------------------------------------
// The 3D places of a route one after another (LINE_PLACES), from its page: its stations at the ends, and between them the tunnel, the
// viaduct, the bridge. Between a tunnel's two mouths one goes through it with the train (tunnel3d.js).
var wayAt = null; // { id, i } while it is open
var wayAsk = 0; // the latest tap wins
const waySite = (x) => models3D?.sites.find((s) => s.type === 'way' && s.id === `${wayAt?.id}-${x.key}`);
function wayName(id, x) {
  if (x.kind === 'station') return displayName(byId.get(x.id).properties);
  if (x.kind === 'mouth') { const n = wayTunnel(id, x); return n ? `${t('tunnels.n', { n: n.n })} · ${fmtKm(n.km)}` : ''; }
  if (x.kind === 'viaduct') return t('cap3d.bridge') + (x.near ? ` · ${placeName(x.near)}` : '');
  if (x.river) return bridgeOver(x.river);
  const c = modelPlaces.find((p) => p.id === `${id}-${x.key}`).center, near = plan.features.filter((f) => f.properties.category === 'rivercross').map((f) => [Math.hypot(f.geometry.coordinates[0] - c[0], f.geometry.coordinates[1] - c[1]), f]).sort((a, b) => a[0] - b[0])[0];
  return near?.[0] < 0.01 ? bridgeOver(near[1].properties.river) : t('cap3d.bridge');
}
// The train along the line passes the place `sec` seconds from now.
function sendTrain(site, sec) { if (site?.pass) site.start = performance.now() - (site.pass - sec) * 1000; }
async function wayReady(x, ask, ms = 12000) {
  for (let i = 0; i < ms / 100; i++) { if (ask !== wayAsk) return null; const s = waySite(x); if (s?.state === 'ready') return s; if (s?.state === 'failed') return null; await new Promise((ok) => setTimeout(ok, 100)); }
  return null;
}
const wayCam = (x) => {
  const p = x.kind === 'station' ? modelView(byId.get(x.id)) : x.ends ? wayView(x, wayTrack(byId.get(wayAt.id).geometry.coordinates)) : modelPlaces.find((m) => m.id === `${wayAt.id}-${x.key}`).view;
  return { center: p.center, zoom: p.zoom - (x.kind !== 'station' && !x.ends && PHONE.matches ? 0.15 : 0), pitch: p.pitch, bearing: p.bearing };
};
async function wayFly(cam, ask, opts = {}) {
  // The flight keeps the ground height it starts with: read the exact one first (as in orbit3D).
  const h = await Promise.race([groundAt(cam.center), new Promise((ok) => setTimeout(ok, 1200))]);
  if (ask !== wayAsk) return;
  if (h != null) map.jumpTo({ elevation: h });
  map.flyTo({ ...cam, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 3200, essential: true, ...opts });
}
async function openWay(id, i) {
  const steps = LINE_PLACES[id], x = steps[i], was = wayAt?.id === id ? steps[wayAt.i] : null;
  if (!x) return;
  if (!$('#cap3dBar').hidden) closeCap3d();
  stopFly();
  orbit3D.stop?.();
  modelPlaces ??= resolveModelPlaces();
  if (!state.terrain) toggleTerrain();
  lendPhoto();
  clearPadding();
  document.body.classList.add('in3d');
  map.setLayoutProperty('route-badges-near', 'visibility', 'none'); // no number plates standing on the track
  const ask = ++wayAsk;
  wayAt = { id, i };
  tunnel3d?.close();
  tunnelOverlay(false);
  $('#wayBar').hidden = false;
  syncWayBar();
  if (was?.kind === 'mouth' && was.into > 0 && x.kind === 'mouth' && x.into < 0) return throughTunnel(was, x, ask);
  await wayFly(wayCam(x), ask);
  if (x.kind === 'station' || ask !== wayAsk) return;
  sendTrain(await wayReady(x, ask), x.into > 0 ? 7 : 4);
}
// Behind the train into the mouth, through the tunnel in 3D (a long tunnel in less time, with its real length on the label), and out
// at the other end, where the train comes out, too. Both changes happen in the dark of the mouth or in the daylight at its end.
async function throughTunnel(a, b, ask) {
  const f = byId.get(wayAt.id), T = wayTrack(f.geometry.coordinates), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sec = wayTunnel(wayAt.id, a), out = wayCam(b);
  const inside = sec && openTunnel(sec), over = () => wayFly(out, ask);
  if (!inside) return over();
  const site = await wayReady(a, ask, 2500);
  if (ask !== wayAsk) return;
  sendTrain(site, 2.2);
  map.easeTo({ center: T.beside(a.at + 0.012, 9), zoom: PHONE.matches ? 19.3 : 19.8, pitch: 78, bearing: deg(T.heading(a.at)), duration: calm ? 0 : 4200, essential: true });
  await new Promise((ok) => setTimeout(ok, calm ? 100 : 3900));
  for (let i = 0; i < 60 && !inside.ride && !inside.failed && ask === wayAsk; i++) await new Promise((ok) => setTimeout(ok, 100));
  if (ask !== wayAsk) return;
  if (!inside.ride) return over();
  inside.show(true);
  const secs = Math.min(inside.seconds, LINE_PLACES[wayAt.id].filter((x) => x.into > 0).length > 2 ? 9 : 16); // a route with many tunnels goes through each one faster
  let t0 = null, there = false;
  const step = (now) => {
    if (ask !== wayAsk || inside.failed) return;
    t0 ??= now;
    const u = Math.min(1, (now - t0) / 1000 / secs);
    if (inside.ride.lost) { inside.close(); tunnelOverlay(false); return over(); }
    inside.ride.frame(u);
    inside.sync();
    tunnelOverlay(true, `${fmtKm(u * sec.km)} / ${fmtKm(sec.km)}`); // the bar below names the tunnel
    if (u > 0.3 && !there) { // the other end gets ready while we are inside
      there = true;
      groundAt(out.center).then((h) => { if (ask === wayAsk) map.jumpTo({ ...out, zoom: out.zoom + 0.5, ...(h != null ? { elevation: h } : {}) }); });
    }
    if (u < 1) return void requestAnimationFrame(step);
    sendTrain(waySite(b), 0.4);
    inside.close();
    tunnelOverlay(false);
    map.easeTo({ ...out, duration: calm ? 0 : 3500, essential: true });
  };
  requestAnimationFrame(step);
}
function syncWayBar() {
  if (!wayAt) return;
  const steps = LINE_PLACES[wayAt.id];
  $('#wayName').textContent = wayName(wayAt.id, steps[wayAt.i]);
  $('#wayCount').textContent = `${wayAt.i + 1} / ${steps.length}`;
  $('#wayPrev').hidden = wayAt.i === 0;
  $('#wayNext').hidden = wayAt.i === steps.length - 1;
}
function closeWay() {
  wayAsk++;
  wayAt = null;
  tunnel3d?.close();
  tunnelOverlay(false);
  document.body.classList.remove('in3d');
  map.setLayoutProperty('route-badges-near', 'visibility', 'visible');
  returnPhoto();
  $('#wayBar').hidden = true;
}
$('#wayPrev').addEventListener('click', () => openWay(wayAt.id, wayAt.i - 1));
$('#wayNext').addEventListener('click', () => openWay(wayAt.id, wayAt.i + 1));
$('#wayClose').addEventListener('click', closeWay);

// Close-up 3D of route 41's main bridge (cap3d.js). It loads on a tap, or when you zoom in on the bridge.
// ---------------------------------------------------------------------------
var cap3d = null;
var cap3dPromise = null;
var cap3dLastTel = null;
var cap3dSpot = null;
var cap3dTelTimer = 0;
var cap3dArrived = false; // the camera has reached the bridge since the last tap
var cap3dAsk = 0; // the latest tap wins

const nearBridge41 = () => {
  const c = map.getCenter();
  return Math.abs(c.lng + 72.1752) < 0.06 && Math.abs(c.lat - 19.5917) < 0.06;
};
function ensureCap3d() {
  if (cap3d) return Promise.resolve(cap3d);
  const r41 = plan?.features.find((f) => f.properties.id === 41);
  if (!r41) return Promise.resolve(null);
  cap3dPromise ??= import('./cap3d.js?v=20261231a')
    .then((m) => (cap3d = m.addCapCorridor3D(map, {
      route41: r41,
      markerId: plan.features.find((f) => f.properties.category === 'rivercross' && Math.hypot(f.geometry.coordinates[0] + 72.1752, f.geometry.coordinates[1] - 19.5917) < 0.01)?.properties.id,
      sideShift: () => leftCover() / 2,
      phone: PHONE.matches, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    })))
    .catch((e) => {
      console.warn('3D bridge not loaded:', e);
      cap3dPromise = null;
      return null;
    });
  return cap3dPromise;
}
function maybeLoadCap3d() {
  if (!cap3d && !cap3dPromise && plan && map.getZoom() >= 14 && nearBridge41()) ensureCap3d();
  // Leaving the bridge puts its buttons away.
  if ($('#cap3dBar').hidden || cap3d?.riding) return;
  const here = nearBridge41() && map.getZoom() >= 12.5;
  if (here) cap3dArrived = true;
  else if (cap3dArrived) closeCap3d();
}
function closeCap3d() {
  cap3dAsk++;
  stopCap3dRide();
  clearInterval(cap3dTelTimer);
  cap3dSpot = null;
  document.body.classList.remove('in3d');
  map.setLayoutProperty('route-badges-near', 'visibility', 'visible');
  returnPhoto();
  $('#cap3dBar').hidden = true;
  $('#cap3dTel').hidden = true;
}
function cap3dNote(key) {
  cap3dLastTel = null;
  const el = $('#cap3dTel');
  el.textContent = t(key);
  el.dataset.note = key;
  el.hidden = false;
}

function renderCap3dTel(tel) {
  cap3dLastTel = tel;
  const el = $('#cap3dTel');
  if (!el) return;
  delete el.dataset.note;
  if (!tel) { el.hidden = true; return; }
  const slope = tel.slope.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  el.textContent = t(`cap3d.tel.${tel.kind}`, {
    m: Math.round(tel.metric),
    deck: Math.round(tel.deck ?? tel.metric),
    ground: Math.round(tel.ground ?? 0),
    slope,
  });
  el.hidden = false;
}

function syncCap3dBarText() {
  syncWayBar();
  const rideBtn = $('#cap3dRideBtn');
  if (rideBtn) {
    const on = !!cap3d?.riding;
    rideBtn.textContent = t(on ? 'cap3d.stop' : 'cap3d.ride');
    rideBtn.classList.toggle('riding', on);
  }
  document.querySelectorAll('#cap3dBar [data-cap3d]').forEach((b) => {
    const spot = b.dataset.cap3d;
    if (spot !== 'ride') b.hidden = !CAP3D_ACTIVE[spot];
    b.classList.toggle('active', spot === cap3dSpot);
  });
  if ($('#cap3dBar')?.hidden) return;
  const note = $('#cap3dTel').dataset.note;
  if (note) cap3dNote(note);
  else if (cap3dLastTel) renderCap3dTel(cap3dLastTel);
}

var lastTelTs = 0;
function refreshCap3dTel() {
  if (cap3d?.state !== 'ready' || $('#cap3dBar')?.hidden || cap3d.riding || $('#cap3dTel').dataset.note) return;
  const now = performance.now();
  if (now - lastTelTs < 120) return;
  lastTelTs = now;
  renderCap3dTel(cap3d.telemetryAtCenter());
}

function stopCap3dRide() {
  if (!cap3d?.riding && cap3dSpot !== 'ride') return;
  cap3d?.stopRide();
  if (cap3dSpot === 'ride') cap3dSpot = null;
  syncCap3dBarText();
}

async function openCap3d(spot) {
  if (wayAt) closeWay();
  if (spot !== 'ride' && !CAP3D_ACTIVE[spot]) return;
  if (spot === 'ride' && cap3d?.riding) { stopCap3dRide(); return; }
  stopFly();
  orbit3D.stop?.();
  if (!state.terrain) toggleTerrain();
  lendPhoto();
  document.body.classList.add('in3d');
  map.setLayoutProperty('route-badges-near', 'visibility', 'none'); // no number plates standing on the bridge deck
  const ask = ++cap3dAsk;
  cap3dArrived = false;
  cap3dSpot = spot;
  $('#cap3dBar').hidden = false;
  cap3dNote('cap3d.loading'); // say so at once; slow phones may need a few seconds
  syncCap3dBarText();
  // Set off straight away, so the ground there loads at the same time as the bridge.
  if (!nearBridge41() || map.getZoom() < 14) map.flyTo({ center: [-72.1752, 19.5917], zoom: PHONE.matches ? 15.2 : 15.8, pitch: 60, bearing: 315, duration: 2200, essential: true });
  const api = await ensureCap3d();
  await api?.load();
  if (api?.state === 'ready') {
    const train = api.loadTrain(); // also tries again if the train failed earlier
    if (spot === 'ride') await train;
  }
  if (ask !== cap3dAsk) return; // closed, or another button tapped meanwhile
  if (api?.state !== 'ready' || (spot === 'ride' && !api.trainReady)) {
    cap3dSpot = null;
    syncCap3dBarText();
    cap3dNote('cap3d.failed');
    return;
  }
  delete $('#cap3dTel').dataset.note;
  clearInterval(cap3dTelTimer);
  cap3dTelTimer = setInterval(refreshCap3dTel, 600);
  if (spot === 'ride') {
    api.startRide({
      onTelemetry: renderCap3dTel,
      onEnd: () => openCap3d('viaduct'),
    });
    syncCap3dBarText();
    return;
  }
  renderCap3dTel(api.jump(spot));
}

document.querySelectorAll('#cap3dBar [data-cap3d]').forEach((b) => {
  b.addEventListener('click', () => openCap3d(b.dataset.cap3d));
});
$('#cap3dClose')?.addEventListener('click', closeCap3d);
// Any MapLibre navigation / zoom / compass / reset control click stops the train ride
document.addEventListener('click', (e) => {
  if (cap3d?.riding && e.target.closest('.maplibregl-ctrl-group')) stopCap3dRide();
}, true);

// Flow pulses along the national routes (slow, and off for reduced motion). Each step restyles the line, and
// that makes the whole map redraw 60 times a second for as long as the steps keep coming. So the pulses run
// while the map is in use and for PULSE_REST after the last move or touch, then rest until the next one: a
// map left open on a table stops drawing (and stops draining the phone).
const PULSE_REST = 8000; // ms
function animate3D() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const seq = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
  let flowStep = -1, until = 0, running = false;
  const tick = (ts) => {
    if (performance.now() > until) return (running = false);
    requestAnimationFrame(tick);
    if (document.hidden) return;
    const s = Math.floor(ts / 110) % seq.length;
    if (s !== flowStep && map.style && map.getLayer('flow-national')) {
      map.setPaintProperty('flow-national', 'line-dasharray', seq[s]);
      flowStep = s;
    }
  };
  const wake = () => {
    until = performance.now() + PULSE_REST;
    if (running) return;
    running = true;
    requestAnimationFrame(tick);
  };
  map.on('move', wake);
  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'touchstart']) map.getCanvasContainer().addEventListener(ev, wake, { passive: true });
  wake();
}

// "3D view": tilt over the real terrain and slowly circle the place until the map is touched.
async function orbit3D(f) {
  const turn = (orbit3D.turn = (orbit3D.turn ?? 0) + 1);
  showMap();
  stopFly();
  lendPhoto();
  if (PHONE.matches) setSheet('peek');
  const g = f.geometry;
  const center = g.type === 'Point' ? g.coordinates : [(f._bbox[0] + f._bbox[2]) / 2, (f._bbox[1] + f._bbox[3]) / 2];
  const big = ['airportHub', 'airportNew'].includes(f.properties.kind);
  if (!state.terrain) toggleTerrain();
  clearPadding();
  modelPlaces ??= plan ? resolveModelPlaces() : null;
  const site = modelView(f);
  // The flight keeps the ground height it starts with, and the map only knows a rough one from far away: in the
  // mountains it would end hundreds of metres off, with the place out of sight. So read the exact height first.
  if (map.getTerrain()) {
    const here = state.selected;
    const h = await Promise.race([groundAt(site?.center ?? center), new Promise((ok) => setTimeout(ok, 1200))]);
    if (turn !== orbit3D.turn || state.selected !== here) return; // moved on meanwhile
    map.jumpTo({ elevation: h ?? map.queryTerrainElevation(site?.center ?? center) ?? 0 });
  }
  map.flyTo({ center: site?.center ?? center, zoom: site?.zoom ?? (big ? 14 : 15), pitch: site?.pitch ?? 62, bearing: site?.bearing ?? map.getBearing() - 30, ...((!site || site.clear) && !PHONE.matches ? { padding: { ...NO_PAD, left: leftCover() } } : {}), duration: 2600, essential: true });
  const spin = () => map.easeTo({ bearing: map.getBearing() + 90, duration: 24000, easing: (x) => x, essential: true });
  map.once('moveend', () => {
    spin();
    const id = setInterval(() => (map.isMoving() ? 0 : spin()), 1000);
    const stop = () => {
      clearInterval(id);
      map.stop();
      for (const ev of ['mousedown', 'touchstart', 'wheel']) map.getCanvasContainer().removeEventListener(ev, stop);
    };
    for (const ev of ['mousedown', 'touchstart', 'wheel']) map.getCanvasContainer().addEventListener(ev, stop, { passive: true, once: true });
    orbit3D.stop = () => {
      orbit3D.stop = null;
      stop();
    };
  });
}
const HAS_VIEW = new Set(['station', 'terminal', 'rivercross', 'toll', 'airportHub', 'airportNew', 'airportUpgrade', 'airportIntl', 'airfield', 'solar', 'wind', 'hydro', 'waterPlant', 'sewagePlant', 'agriHub', 'portHub', 'dryPort', 'borderZone', 'techHub', 'securityPost', 'coastGuard', 'seismicStation', 'researchAgri', 'microgrid', 'ruralHub', 'defenceBase']);
const hasView = (p) => MODEL_PLACES.some((m) => m.item === p.id) || HAS_VIEW.has(p.category) || (HAS_VIEW.has(p.kind) && (p.status === 'proposed' || /^airport|airfield/.test(p.kind)));

// Fly along: a label while the route runs through a base tunnel.
const tunnelFx = { el: null, on: false };
function tunnelOverlay(on, text) {
  if (!tunnelFx.el) {
    tunnelFx.el = document.createElement('div');
    tunnelFx.el.className = 'tunnel-fx';
    tunnelFx.el.innerHTML = '<div class="tunnel-label"></div>';
    document.body.appendChild(tunnelFx.el);
  }
  if (text) tunnelFx.el.querySelector('.tunnel-label').textContent = text;
  if (on === tunnelFx.on) return;
  tunnelFx.on = on;
  tunnelFx.el.classList.toggle('on', on);
}
