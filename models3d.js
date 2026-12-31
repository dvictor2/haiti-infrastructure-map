// Real 3D models at a few places in the plan, from free models made by 3D artists (see ASSET_CREDITS.md):
//   rail     the stations (all 33 of the plan, and the new town's): platform, canopies, track, masts and a train that comes and goes
//   airport  the new national airport (Petite-Rivière-de-l'Artibonite): an A320 lining up and taking off
//   wind     a wind farm with turning blades
//   solar    a block of solar panel rows
//   ship     a container ship sailing in to Port-au-Prince harbour, turning and sailing out again
//
// app.js imports this file (and three.js) only once the map is zoomed in near one of the places, and each
// place loads its own models only when the map is near it. Nothing is drawn below zoom 14.
//
// One MapLibre custom layer shares the map's WebGL context and depth buffer (so terrain hides models
// correctly). Each place is a small three.js scene in metres around its own origin:
//   scene axes  x = east, y = up, z = south   (MapLibre's getMatrixForModel convention)
//   models      metres, +Y up, +Z forward
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { t } from './i18n.js?v=20261231a';

const MODELS = 'assets/models/';
const MIN_ZOOM = 14;
const PHONE = matchMedia('(max-width: 760px)');
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
// Each file is fetched and parsed once; callers clone what they place.
export const loadModel = (n) => {
  if (!cache.has(n)) cache.set(n, loader.loadAsync(`${MODELS}${n}.glb`).then((g) => tame(g.scene)));
  return cache.get(n);
};

// Real metal shows only what it reflects, so where the sky picture below is missing (some phones and browsers) it
// draws black. Every part keeps most of its own colour instead, and the trains carry the map's red.
export const TRAIN_RED = 0xc8102e;
export function tame(root) {
  root.traverse((o) => {
    for (const m of o.isMesh ? [o.material].flat() : []) {
      if (m.metalness > 0.12) m.metalness = 0.12;
      if (m.name === 'accent') m.color.setHex(TRAIN_RED);
    }
  });
  return root;
}

const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
// Heading (radians, clockwise from north) of a direction given as east/north.
const heading = (e, n) => Math.atan2(e, n);
// Rotation about Y that turns a model's +Z (forward) to face `brg`.
const yaw = (brg) => Math.PI - brg;
const smooth = (t) => t * t * (3 - 2 * t);

// ---------------------------------------------------------------------------
// Look: one sun, a small sky to reflect, soft painted shadows
// ---------------------------------------------------------------------------
export const SUN = new THREE.Vector3(0.5, 1, 0.35).normalize(); // high tropical sun from the south-east (x east, y up, z south)
const SUN_FLAT = Math.hypot(SUN.x, SUN.z);
const SHADOW_DIR = [-SUN.x / SUN_FLAT, SUN.z / SUN_FLAT]; // east/north direction shadows fall in (west-north-west)
const SHADOW_LEN = SUN_FLAT / SUN.y; // metres of shadow per metre of height (about 0.6)
const SUN_LIGHT = 2.8, FILL_LIGHT = 1.35, SKY_LIGHT = 0.18; // SKY_LIGHT: a little more soft light on the map (mapLook)

// The soft light of the sky, for the walk and the tour. It used to be a small picture of the sky that shiny surfaces
// reflect, made on the phone itself (three.js PMREM). Some phones make that picture partly broken, and one broken value turns
// every surface that uses it solid black: never make one again. See docs/3d-handover.md.
export const skyLight = (k = 0.22) => new THREE.HemisphereLight(new THREE.Color(0.62, 0.72, 0.92), new THREE.Color(0.55, 0.53, 0.48), Math.PI * k);

// On the map itself (not in the walk, the tour or the tunnel ride) the models carry plain matt light and no sky
// picture. The map shares its graphics context with them, and on an Android phone everything there with
// MeshStandardMaterial and the sky picture came out solid black, while the plain-lit houses and the bridge were
// right. The shared originals stay as they are: each gets one plain copy. See docs/3d-handover.md.
const PLAIN = new WeakMap();
export function plain(src) {
  if (!src.isMeshStandardMaterial) return src;
  if (!PLAIN.has(src)) {
    const m = new THREE.MeshLambertMaterial();
    THREE.Material.prototype.copy.call(m, src); // sides, vertex colours, see-through, cut-outs
    for (const k of ['map', 'alphaMap', 'aoMap', 'aoMapIntensity', 'emissiveMap', 'emissiveIntensity', 'normalMap', 'flatShading']) m[k] = src[k];
    m.color.copy(src.color).multiplyScalar(1 - src.metalness);
    m.emissive.copy(src.emissive);
    m.onBeforeCompile = src.onBeforeCompile;
    src.addEventListener('dispose', () => m.dispose());
    PLAIN.set(src, m);
  }
  return PLAIN.get(src);
}
export function mapLook(scene) {
  scene.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(plain) : plain(o.material); });
  // The soft light the sky picture used to add.
  scene.add(new THREE.HemisphereLight(new THREE.Color(0.62, 0.72, 0.92), new THREE.Color(0.55, 0.53, 0.48), Math.PI * SKY_LIGHT));
  return scene;
}

function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x7a6a50, FILL_LIGHT));
  const sun = new THREE.DirectionalLight(0xfff4e0, SUN_LIGHT);
  sun.position.copy(SUN);
  scene.add(sun);
}

// Soft pictures, drawn once: 'blob' (a soft rounded box), 'plane' (fuselage, wings, tail) and 'wake'.
// Row 0 of the picture is the front (+Z) of the object it lies under.
const shadowTex = {};
function softTex(kind) {
  if (shadowTex[kind]) return shadowTex[kind];
  const N = 64, px = new Uint8Array(N * N * 4);
  const box = (x, t, cx, ct, hx, ht, r) => Math.hypot(Math.max(Math.abs(x - cx) - hx + r, 0), Math.max(Math.abs(t - ct) - ht + r, 0)) - r; // distance outside a rounded box
  const soft = kind === 'plane' ? 0.1 : 0.3;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N) * 2 - 1, t = 1 - ((j + 0.5) / N) * 2;
      const d = kind === 'plane' ? Math.min(box(x, t, 0, 0, 0.1, 0.9, 0.1), box(x, t, 0, -0.04, 0.86, 0.09, 0.06), box(x, t, 0, -0.84, 0.3, 0.05, 0.04)) : box(x, t, 0, 0, 0.68, 0.68, 0.3);
      let a = 1 - smooth(Math.max(0, Math.min(1, d / soft + 0.5)));
      if (kind === 'wake') {
        // A wake: narrow and bright at the stern (front of the picture), spreading and fading astern.
        const far = (1 - t) / 2, half = 0.16 + 0.7 * far;
        a = Math.max(0, 1 - far) ** 1.6 * (1 - smooth(Math.min(1, Math.abs(x) / half))) * smooth(Math.min(1, far * 12));
      }
      px.set([255, 255, 255, Math.round(a * 255)], (j * N + i) * 4);
    }
  }
  const tex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return (shadowTex[kind] = tex);
}
// A flat soft shadow, `w` metres wide and `l` metres long (along the object's +Z).
function shadowMesh(kind, w, l, opacity, color = 0x000000) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: softTex(kind), color, transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
  );
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}
// Lays a shadow on the terrain at a local point, tilted to the slope there, turned to `rot` about the vertical.
const _n = new THREE.Vector3(), _q = new THREE.Quaternion();
function layOnGround(mesh, en, rot, ctx, lift = 0.5, d = 10) {
  const h0 = ctx.ground(en), hE = ctx.ground([en[0] + d, en[1]]), hN = ctx.ground([en[0], en[1] + d]);
  _n.set(-(hE - h0) / d, 1, (hN - h0) / d).normalize();
  mesh.position.set(en[0], h0 + lift, -en[1]);
  mesh.quaternion.setFromUnitVectors(Y, _n).multiply(_q.setFromAxisAngle(Y, rot));
}

// Painted ground for a place, as map layers draped on the terrain under the models: pads (cleared, graded or
// paved ground), paths (service tracks) and shadows of things that do not move. Sizes are in metres.
//   features: [{ k: 'pad', ring: [[e, n], ...], c: colour, o: opacity }
//              { k: 'path' | 'shadow', line: [[e, n], ...], w: width in metres, c: colour, o: opacity }]
function groundLayers(ctx, id, features) {
  const { map } = ctx;
  if (map.getSource(id)) return;
  const ll = (en) => ctx.toLngLat(en).toArray();
  const data = {
    type: 'FeatureCollection',
    features: features.map(({ k, ring, line, ...props }) => ({
      type: 'Feature',
      properties: { k, ...props },
      geometry: ring ? { type: 'Polygon', coordinates: [[...ring, ring[0]].map(ll)] } : { type: 'LineString', coordinates: line.map(ll) },
    })),
  };
  // Pixels per metre at a zoom (512 px tiles), so line widths can be given in metres.
  const ppm = (z) => 2 ** z / (78271.517 * Math.cos((ctx.lat * Math.PI) / 180));
  const metres = (m) => ['interpolate', ['exponential', 2], ['zoom'], 10, ['*', m, ppm(10)], 24, ['*', m, ppm(24)]];
  const before = map.getLayer('models-3d') ? 'models-3d' : undefined;
  map.addSource(id, { type: 'geojson', data });
  map.addLayer({ id: `${id}-pad`, type: 'fill', source: id, minzoom: 13, filter: ['==', ['get', 'k'], 'pad'], paint: { 'fill-color': ['get', 'c'], 'fill-opacity': ['get', 'o'] } }, before);
  map.addLayer({ id: `${id}-path`, type: 'line', source: id, minzoom: 13, filter: ['==', ['get', 'k'], 'path'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-opacity': ['get', 'o'], 'line-width': metres(['get', 'w']), 'line-blur': metres(['*', ['get', 'w'], 0.25]) } }, before);
  map.addLayer({ id: `${id}-shadow`, type: 'line', source: id, minzoom: 13, filter: ['==', ['get', 'k'], 'shadow'], paint: { 'line-color': '#000000', 'line-opacity': ['get', 'o'], 'line-width': metres(['get', 'w']), 'line-blur': metres(['*', ['get', 'w'], 0.45]) } }, before);
}
const rect = (e0, n0, e1, n1) => [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];

// Local metres around an origin, via Web Mercator (exact at the scale of one place).
export function frame(origin) {
  const o = maplibregl.MercatorCoordinate.fromLngLat(origin);
  const mPerUnit = 1 / o.meterInMercatorCoordinateUnits();
  return {
    height: ([e, n]) => heightAt(o.x + e / mPerUnit, o.y - n / mPerUnit),
    heightsAt: (pts) => Promise.all([...new Set(pts.map(([e, n]) => `${Math.floor((o.x + e / mPerUnit) * HN)}/${Math.floor((o.y - n / mPerUnit) * HN)}`))].map((k) => heightTile(...k.split('/').map(Number)).done)),
    // Resolves when the heights within `d` metres are there (or cannot be had).
    heights: (d) => Promise.all([[-d, -d], [d, -d], [d, d], [-d, d], [0, 0]].map(([e, n]) => heightTile(Math.floor((o.x + e / mPerUnit) * HN), Math.floor((o.y - n / mPerUnit) * HN)).done)),
    toLocal: ([lng, lat]) => {
      const c = maplibregl.MercatorCoordinate.fromLngLat([lng, lat]);
      return [(c.x - o.x) * mPerUnit, (o.y - c.y) * mPerUnit];
    },
    toLngLat: ([e, n]) => new maplibregl.MercatorCoordinate(o.x + e / mPerUnit, o.y - n / mPerUnit).toLngLat(),
  };
}

// Ground heights read straight from the height tiles (the same ones the map's terrain uses), decoded once and kept.
// Asking the map instead searches its tiles on every call: with thousands of trees and walls that alone made
// phones stutter. Heights are metres above the sea; null while a tile is still on its way.
const HZ = 14, HN = 2 ** HZ, heightTiles = new Map();
function heightTile(x, y) {
  const k = `${x}/${y}`;
  let t = heightTiles.get(k);
  if (t) return t;
  heightTiles.set(k, (t = { px: null }));
  t.done = new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, 256, 256).data, px = new Float32Array(65536);
      for (let i = 0; i < 65536; i++) px[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
      t.px = px;
      ok();
    };
    img.onerror = () => { heightTiles.delete(k); ok(); }; // tried again next time
    img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${HZ}/${x}/${y}.png`;
  });
  return t;
}
const heightPixel = (i, j) => heightTile(i >> 8, j >> 8).px?.[(j & 255) * 256 + (i & 255)];
// Height at a Web Mercator point (0..1), smooth between the pixels like the map's own.
function heightAt(mx, my) {
  const x = mx * HN * 256, y = my * HN * 256, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = heightPixel(i, j), b = heightPixel(i + 1, j), c = heightPixel(i, j + 1), d = heightPixel(i + 1, j + 1);
  return a === undefined || b === undefined || c === undefined || d === undefined ? null : (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

// A polyline in local metres, with lookup by distance along it.
function polyline(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum.at(-1);
  const at = (s) => {
    s = Math.max(0, Math.min(L, s));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
  };
  return { L, at };
}

// Placement helpers for one scene (or a group in it).
function placer(scene) {
  const matrix = (e, n, h, rot = 0, s = 1) =>
    new THREE.Matrix4().compose(new THREE.Vector3(e, h, -n), new THREE.Quaternion().setFromAxisAngle(Y, rot), new THREE.Vector3(s, s, s));
  return {
    matrix,
    // A copy of a model at a matrix.
    place(model, m) {
      const o = model.clone();
      o.applyMatrix4(m);
      o.traverse((x) => (x.frustumCulled = false));
      scene.add(o);
      return o;
    },
    // Many copies of a model as instanced meshes: one draw call per part, however many copies.
    instance(model, mats) {
      model.updateMatrixWorld(true);
      model.traverse((o) => {
        if (!o.isMesh) return;
        const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
        mats.forEach((m, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(m, o.matrixWorld)));
        im.frustumCulled = false;
        scene.add(im);
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Rail: station + train
// ---------------------------------------------------------------------------
const TRAIN = { cruise: 25, accel: 0.55, dwell: 25, approach: 2600, layover: 12 }; // m/s, m/s², s, m, s
// A station whose line bends just before it (`ring`, app.js): its platform needs 150 m of straight track. The straight part gets
// as long as the line allows (`most` metres at most), and the train's way eases from the line into it. A straight line stays as it is.
function straighten(pts, most = 300) {
  const { L, at } = polyline(pts), e = at(L), towards = (s) => { const b = at(L - s), l = Math.hypot(e[0] - b[0], e[1] - b[1]); return [(e[0] - b[0]) / l, (e[1] - b[1]) / l]; };
  const straight = (d) => { let s = 6; for (; s <= most; s += 6) { const q = at(L - s); if (Math.abs((q[0] - e[0]) * d[1] - (q[1] - e[1]) * d[0]) > 1.5) break; } return s - 6; };
  let d = towards(60), tail = straight(d);
  if (tail >= most) return { pts, tail: most };
  if (tail < 150) d = towards(150), tail = 150;
  const J = 160, a = at(L - tail - J), a0 = at(L - tail - J - 5), b = [e[0] - d[0] * tail, e[1] - d[1] * tail], k = J / 5;
  const ease = Array.from({ length: 21 }, (_, i) => { const t = i / 20, u = t * t * (3 - 2 * t), g = t * (1 - t) * (1 - t), h = t * t * (t - 1); return [0, 1].map((x) => a[x] * (1 - u) + b[x] * u + g * (a[x] - a0[x]) * k + h * d[x] * J); });
  let s = 0;
  const before = pts.filter((q, i) => (s += i ? Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0) < L - tail - J - 1);
  return { pts: [...before, ...ease, e], tail };
}
// How a station lies on the ground as it is: a grade of 2 % at most, never under the ground. `bank`: how high it stands at most,
// in metres; `low(u)`: how far the lowest ground is below it there.
function bankOf({ pts, tail }, height, side = 1) {
  const { L, at } = polyline(pts), e = at(L), b = at(L - 60), d = [(e[0] - b[0]) / 60, (e[1] - b[1]) / 60], all = [], top = [];
  for (let u = -tail; u <= 0; u += 15) {
    const row = [-8.8, -3, 0, 4.9].map((v) => height([e[0] + d[0] * u + d[1] * v * side, e[1] + d[1] * u - d[0] * v * side]) ?? 0);
    all.push([u, Math.min(...row)]); top.push([u, Math.max(...row)]);
  }
  const n = top.length, su = top.reduce((x, p) => x + p[0], 0), sh = top.reduce((x, p) => x + p[1], 0);
  const g = Math.max(-0.02, Math.min(0.02, (n * top.reduce((x, p) => x + p[0] * p[1], 0) - su * sh) / (n * top.reduce((x, p) => x + p[0] * p[0], 0) - su * su)));
  const a = Math.max(...top.map(([u, h]) => h - g * u));
  const low = (u) => { const i = Math.max(0, Math.min(all.length - 1, (u + tail) / 15)), k = Math.min(all.length - 2, Math.floor(i)); return a + g * u - all[k][1] - (all[k + 1][1] - all[k][1]) * (i - k); };
  return { bank: Math.max(...all.map(([u, h]) => a + g * u - h)), low };
}
// A straight deck on pillars, top at height 0, from u = -tail to 0 and v = -8.8 to 4.9 (metres along and to the right).
// `low(u)`: how far the ground is below it. The pillars stand every 25 m; where an end meets the ground it rests on a block in it.
function pillars({ en, tail, low, turn }) {
  const paint = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0 }), deck = paint(0xc3beb2), legs = paint(0xaaa598);
  const block = (u, long, wide, top, bottom, m) => { // a block centred under the deck
    const o = new THREE.Mesh(new THREE.BoxGeometry(wide, top - bottom, long), m), [e, n] = en(u, -1.95);
    o.position.set(e, (top + bottom) / 2, -n);
    o.rotation.y = yaw(turn);
    o.frustumCulled = false;
    return o;
  };
  const out = [block(-tail / 2, tail + 8, 13.7, -0.03, -1.6, deck), block(-tail / 2, tail + 8, 7, -1.6, -3, deck)];
  for (const u of [-tail - 1, 1]) if (low(u) < 6) out.push(block(u, 5, 13.2, -1.6, -low(u) - 3, legs));
  const n = Math.round(tail / 25);
  for (let i = 0; i <= n; i++) {
    const u = -tail + 2 + ((tail - 4) * i) / n, h = low(u) + 4;
    out.push(block(u, 2.6 + h / 40, 6.4, -3, -h - 3, legs), block(u, 3 + h / 40, 10.5, -2.9, -4.3, deck));
  }
  return out;
}
// `house`: { u, side }: the station house and its square stand beside the platform, `u` metres along; side -1: platform, house and
// square all lie to the right of the line instead of the left (where the left is taken).
async function buildRail({ station, line, id = '', ring = false, house = null, join = null }, ctx) {
  const flip = house?.side ?? 1;
  const [power, trailer, platform, ramp, canopy, track, mast, shelter, board] = await Promise.all(
    ['train-power-car', 'train-trailer-car', 'platform-island', 'platform-ramp', 'platform-canopy', 'track-6m', 'catenary-mast', 'platform-shelter', 'departure-board'].map(loadModel),
  );
  const scene = new THREE.Scene();
  lights(scene);
  // Everything that is built (track, platform, masts, the bank under them) sits in one group on a straight
  // grade line fitted to the ground, like a real railway formation; see `fit` below.
  const formation = new THREE.Group();
  formation.matrixAutoUpdate = false;
  scene.add(formation);
  const P = placer(formation), PS = placer(scene);
  // tail: metres of straight track; deep: how far down the bank's sides must reach. On a steep slope the track is as short as the platform allows.
  // Where even that stands more than HIGH metres over the ground it stands on pillars (`over`), like a viaduct, not on a mountain of earth.
  const HIGH = 12;
  let way = line.map(ctx.toLocal), tail = 300, deep = 7, over = null;
  if (ring) {
    await ctx.heights(400);
    let s = straighten(way), { bank, low } = bankOf(s, ctx.height, flip);
    if (bank > 6 && s.tail > 150) {
      s = straighten(way, 150);
      ({ bank, low } = bankOf(s, ctx.height, flip));
    }
    if (join && s.pts.length !== way.length) { // a route with 3D places: its drawn line leads into this track
      const { L, at } = polyline(s.pts), n = 20;
      (await import('./way3d.js?v=20261231a')).joinStation(ctx.map, { ...join, id: `rail${id}`, far: (s.tail + 160) / 1000, pts: Array.from({ length: n + 1 }, (_, i) => ctx.toLngLat(at(L - s.tail - 160 * (1 - i / n))).toArray()) });
    }
    ({ pts: way, tail } = s);
    if (bank > HIGH) over = low;
    else deep = Math.max(7, Math.ceil(bank * 1.15 + 3));
  }
  const { L, at } = polyline(way); // the line ends at the station
  const end = at(L), back = at(L - 60);
  const dir = [(end[0] - back[0]) / 60, (end[1] - back[1]) / 60];
  const right = [dir[1] * flip, -dir[0] * flip];
  const fwd = yaw(heading(dir[0], dir[1])), bwd = fwd + Math.PI;
  // u = metres along the line (0 = station end, negative = back down the line), v = metres to the right.
  const en = (u, v) => [end[0] + dir[0] * u + right[0] * v, end[1] + dir[1] * u + right[1] * v];
  const M = (u, v, h, rot) => P.matrix(...en(u, v), h, rot);

  const RAIL_TOP = 0.55; // train wheels sit on the rails of the track model
  const PLAT_LEN = 132, PLAT_V = -(3.1 + 1.75); // platform edge 1.75 m from the track centre, on the left
  const platStart = -8 - PLAT_LEN; // the platform ends 8 m before the station point
  P.instance(track, Array.from({ length: tail / 6 }, (_, i) => M(-tail + i * 6, 0, 0, fwd)));
  P.instance(platform, Array.from({ length: PLAT_LEN / 6 }, (_, i) => M(platStart + i * 6, PLAT_V, 0, fwd)));
  P.place(ramp, M(platStart, PLAT_V, 0, bwd));
  P.instance(canopy, [0, 1, 2, 3].map((i) => M(platStart + 48 + i * 12, PLAT_V, 0, fwd)));
  P.place(shelter, M(platStart + 30, PLAT_V, 1.65, fwd));
  P.place(board, M(platStart + 106, PLAT_V, 1.65, fwd));
  P.instance(mast, Array.from({ length: 7 }, (_, i) => -290 + i * 48).filter((u) => u > -tail).map((u) => M(u, 3.4, 0, fwd)));

  // The bank the formation stands on: a ballast-coloured bed whose sides run down into the ground, so nothing
  // hangs in the air where the land falls away. Top v = -8.8..4.9, sides at 1:1, tapering out at the far end.
  if (over) formation.add(...pillars({ en, tail, low: over, turn: heading(dir[0], dir[1]) }));
  else {
    const TOP = [-8.8, 4.9], U0 = -tail - 4, U1 = 4, D = deep, OUT = ring ? 0.3 : D > 7 ? 7 + (D - 7) * 0.25 : D; // a high bank is a wall, not a hill
    const c = (u, v, h) => { const [e, n] = en(u, v); return [e, h, -n]; };
    const t = [c(U0, TOP[0], -0.03), c(U1, TOP[0], -0.03), c(U1, TOP[1], -0.03), c(U0, TOP[1], -0.03)];
    const b = [c(U0 - 3 * OUT, TOP[0] - OUT, -D), c(U1 + OUT, TOP[0] - OUT, -D), c(U1 + OUT, TOP[1] + OUT, -D), c(U0 - 3 * OUT, TOP[1] + OUT, -D)];
    const quads = [[t[0], t[3], t[2], t[1]], [t[0], t[1], b[1], b[0]], [t[1], t[2], b[2], b[1]], [t[2], t[3], b[3], b[2]], [t[3], t[0], b[0], b[3]]];
    // The stations of the plan stand on ballast between concrete walls, like the ends of route 41's bridge: nothing round them but the map.
    for (const [list, color] of ring ? [[quads.slice(0, 1), 0x9a978f], [quads.slice(1), 0xc9c5bc]] : [[quads, 0x8f8672]]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(([p, q, r, w]) => [p, q, r, p, r, w]).flat(), 3));
      geo.computeVertexNormals();
      const bank = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
      bank.frustumCulled = false;
      formation.add(bank);
    }
  }
  // Soft shade on the platform under each canopy.
  for (let i = 0; i < 4; i++) {
    const sh = shadowMesh('blob', 7.4, 13.5, 0.3);
    sh.applyMatrix4(M(platStart + 48 + i * 12 + 1.3, PLAT_V - 0.9, 1.69, fwd));
    formation.add(sh);
  }
  // Painted ground: the cleared strip the bank stands on, and the bank's shadow on its far side from the sun.
  const side = SHADOW_DIR[0] * right[0] + SHADOW_DIR[1] * right[1] < 0 ? -1 : 1; // which side the shadow falls
  const edge = side < 0 ? -13.5 : 9.5;
  groundLayers(ctx, `m3d-rail-ground${id}`, [
    ...(over || ring ? [] : [{ k: 'pad', ring: [en(-tail - 28, -13.5), en(11, -13.5), en(11, 9.5), en(-tail - 28, 9.5)], c: '#8f8672', o: 0.8 }]),
    { k: 'shadow', line: [en(-tail - (ring ? 4 : 22), ring && !over ? edge * 0.6 : edge), en(8, ring && !over ? edge * 0.6 : edge)], w: 6, o: 0.25 },
  ]);

  // The grade line: height a + b * u, the straight line closest to the ground along the last 300 m, lifted so
  // the formation is never below the ground. Read again every second or so (terrain tiles keep arriving, and
  // the relief scale changes with zoom); the group is sheared, so masts and walls stay upright.
  const grade = { a: 0, b: 0, at: (u) => grade.a + grade.b * u, last: -1e9 };
  const fit = () => {
    const pts = [];
    for (let u = -tail; u <= 0; u += 20) pts.push([u, Math.max(...[-8, -3, 0, 4].map((v) => ctx.ground(en(u, v))))]);
    const n = pts.length, su = pts.reduce((x, p) => x + p[0], 0), sh = pts.reduce((x, p) => x + p[1], 0);
    const suu = pts.reduce((x, p) => x + p[0] * p[0], 0), suh = pts.reduce((x, p) => x + p[0] * p[1], 0);
    const b = Math.max(-0.02, Math.min(0.02, (n * suh - su * sh) / (n * suu - su * su)));
    let a = (sh - b * su) / n;
    a += Math.max(...pts.map(([u, h]) => h - (a + b * u))) + 0.15;
    if (Math.abs(a - grade.a) < 0.01 && Math.abs(b - grade.b) < 1e-5) return;
    Object.assign(grade, { a, b });
    const k = dir[0] * end[0] + dir[1] * end[1];
    formation.matrix.set(1, 0, 0, 0, b * dir[0], 1, -b * dir[1], a - b * k, 0, 0, 1, 0, 0, 0, 0, 1);
    formation.matrixWorldNeedsUpdate = true;
  };

  // Power car, three passenger cars, power car (push-pull, so it can leave the way it came).
  const cars = [[power, 20.4], [trailer, 25.7], [trailer, 25.7], [trailer, 25.7], [power, 20.4, true]].map(([m, len, flip]) => {
    const o = PS.place(m, new THREE.Matrix4());
    const sh = shadowMesh('blob', 5.4, len + 2.5, 0.5); // the dark under and beside each car
    sh.position.y = 0.06;
    o.add(sh);
    return { len, flip, o };
  });
  const sStop = L - 10;
  const brakeDist = TRAIN.cruise ** 2 / (2 * TRAIN.accel);
  const tCruise = (TRAIN.approach - brakeDist) / TRAIN.cruise, tBrake = TRAIN.cruise / TRAIN.accel;
  const runT = tCruise + tBrake;
  const cycle = runT * 2 + TRAIN.dwell + TRAIN.layover;
  const toGo = (t) => (t < tCruise ? TRAIN.approach - TRAIN.cruise * t : 0.5 * TRAIN.accel * Math.max(0, tBrake - (t - tCruise)) ** 2);
  const state = (t) => {
    if (ctx.reducedMotion) return sStop;
    t %= cycle;
    if (t < runT) return sStop - toGo(t);
    if (t < runT + TRAIN.dwell) return sStop;
    if (t < runT * 2 + TRAIN.dwell) return sStop - toGo(runT * 2 + TRAIN.dwell - t); // leaving the way it came
    return null;
  };
  // The house stands level with the track and steps down to the square, which lies on the ground as it is.
  let home = null;
  if (house) {
    await ctx.heights?.(400);
    fit();
    const across = (p) => [(p[0] - end[0]) * dir[0] + (p[1] - end[1]) * dir[1], -((p[0] - end[0]) * right[0] + (p[1] - end[1]) * right[1])];
    const own = { ...ctx, scale: () => `${ctx.scale()}|${grade.a.toFixed(1)}`, ground: (p) => { const g = ctx.ground(p), [u, v] = across(p); return v < 30 ? Math.max(g, grade.at(u)) : g; } };
    const { BUILD } = await import('./places3d.js?v=20261231a');
    home = await BUILD.stationHouse({ brg: (heading(dir[0], dir[1]) * 180) / Math.PI, side: flip, u0: house.u, id, bare: ring }, own, KIT);
    home.place.root.position.set(end[0], 0, -end[1]);
    scene.add(home.place.root);
  }
  const q = new THREE.Quaternion();
  return {
    scene,
    // Start with the train braking into the station (about 20 s from stopping), so the first look shows it arriving.
    t0: tCruise + 25,
    // On leaving: what belongs to this station alone. The models themselves are shared by all stations and stay.
    free: () => {
      if (home) scene.remove(home.place.root), home.free();
      const shared = new Set();
      for (const g of [power, trailer, platform, ramp, canopy, track, mast, shelter, board]) g.traverse((o) => o.isMesh && shared.add(o.geometry));
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (!o.isMesh || shared.has(o.geometry)) return;
        o.geometry.dispose();
        o.material.dispose();
      });
      for (const k of ['pad', 'path', 'shadow']) if (ctx.map.getLayer(`m3d-rail-ground${id}-${k}`)) ctx.map.removeLayer(`m3d-rail-ground${id}-${k}`);
      if (ctx.map.getSource(`m3d-rail-ground${id}`)) ctx.map.removeSource(`m3d-rail-ground${id}`);
    },
    update(time) {
      if (performance.now() - grade.last > 1200) {
        grade.last = performance.now();
        fit();
      }
      home?.update(time);
      const front = state(time);
      let s = front;
      for (const c of cars) {
        c.o.visible = front != null;
        if (front == null) continue;
        // Each car sits between its two ends on the line, so it follows curves.
        const a = at(s), b = at(s - c.len), mid = at(s - c.len / 2);
        // On the formation the car rides the rails; further out it runs on the ground, easing between the two.
        const u = s - c.len / 2 - L, w = smooth(Math.max(0, Math.min(1, (u + tail + 60) / 60)));
        const h = (w < 1 ? (1 - w) * (ctx.ground(mid) + 0.2) : 0) + (w > 0 ? w * (grade.at(Math.max(u, -tail - 4)) + RAIL_TOP) : 0);
        c.o.position.set(mid[0], h, -mid[1]);
        c.o.quaternion.copy(q.setFromAxisAngle(Y, yaw(heading(a[0] - b[0], a[1] - b[1]) + (c.flip ? Math.PI : 0))));
        s -= c.len + 0.6;
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Airport: an A320 lines up, rolls, lifts off and climbs away
// ---------------------------------------------------------------------------
async function buildAirport({ runway, item }, ctx0) {
  // The runway, the graded ground, the terminal and everything round it: airport() in places3d.js, laid out from the
  // runway's line. Here: only the plane that takes off.
  const a = ctx0.toLocal(runway[0]), b = ctx0.toLocal(runway[1]);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const rot = yaw(heading(dir[0], dir[1]));
  const { BUILD, AIR, airliner } = await import('./places3d.js?v=20261231a');
  const term = await BUILD.airport({ brg: (Math.atan2(dir[0], dir[1]) * 180) / Math.PI + (AIR.side < 0 ? 0 : 180), len }, ctx0, KIT);
  const { scene, ctx } = term;
  const o = new THREE.Group(), plane = airliner(0); plane.rotation.y = -Math.PI / 2; o.add(plane); scene.add(o); // this one points along +Z
  const ACC = 1.6, VR = 75, CLIMB_V = 80, CLIMB_RATE = 9; // m/s², m/s, m/s, m/s
  const HOLD = 14, tRoll = VR / ACC, dRoll = (VR * VR) / (2 * ACC), CLIMB = 45, GAP = 8;
  const cycle = HOLD + tRoll + CLIMB + GAP;
  const start = 160; // lined up 160 m in from the runway end
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const shadow = shadowMesh('plane', 39, 39, 0.45);
  scene.add(shadow);
  return {
    scene,
    t0: 4,
    place: term.place,
    free: () => { term.free?.(); shadow.geometry.dispose(); shadow.material.dispose(); },
    update(time) {
      term.update(time);
      let t = ctx.reducedMotion ? 0 : time % cycle, d = 0, alt = 0, pitch = 0;
      if (t < HOLD) d = 0;
      else if ((t -= HOLD) < tRoll) d = 0.5 * ACC * t * t;
      else if ((t -= tRoll) < CLIMB) {
        d = dRoll + CLIMB_V * t;
        alt = CLIMB_RATE * t * smooth(Math.min(1, t / 6));
        pitch = THREE.MathUtils.degToRad(9) * smooth(Math.min(1, t / 3));
      } else {
        o.visible = shadow.visible = false;
        return;
      }
      o.visible = shadow.visible = true;
      const s = start + d;
      const p = [a[0] + dir[0] * s, a[1] + dir[1] * s];
      const off0 = start + dRoll, ground = ctx.ground([a[0] + dir[0] * off0, a[1] + dir[1] * off0]); // the climb-out is measured from the runway, not the hills below it
      o.position.set(p[0], (alt ? ground : ctx.ground(p)) + alt, -p[1]);
      o.quaternion.copy(q1.setFromAxisAngle(Y, rot)).multiply(q2.setFromAxisAngle(X, -pitch));
      // Its shadow stays on the ground: it slides away from the sun, spreads and fades as the plane climbs.
      const off = alt * SHADOW_LEN;
      layOnGround(shadow, [p[0] + SHADOW_DIR[0] * off, p[1] + SHADOW_DIR[1] * off], rot, ctx, 0.5, 14);
      shadow.scale.setScalar(1 + alt / 250);
      shadow.material.opacity = 0.45 / (1 + alt / 70);
    },
  };
}

// ---------------------------------------------------------------------------
// Wind farm: 3 × 3 turbines, rotors facing the easterly trade winds, blades turning
// ---------------------------------------------------------------------------
async function buildWind({ center }, ctx) {
  const model = await loadModel('wind-turbine');
  const scene = new THREE.Scene();
  lights(scene);
  const SCALE = 6.5; // the model is 20 m tall; a modern turbine is about 130 m (here: hub 85 m, rotor 88 m across)
  // Rotor centre in model units: the point the three blade tips are equally far from (6.73 units). It is not the
  // middle of the blades' bounding box (0.02, 14.81, 1.09), which made the rotor swing round the nacelle.
  const HUB = new THREE.Vector3(0.005, 13.13, 1.03);
  const turbines = [];
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      // Rows run north-south across the wind; 420 m apart (about 5.5 rotor widths), staggered.
      const e = i * 420, n = j * 420 + (i % 2 ? 210 : 0);
      const t = model.clone();
      const blades = t.getObjectByName('Windturbine_Blades_1');
      const pivot = new THREE.Group();
      pivot.position.copy(HUB);
      blades.parent.add(pivot);
      blades.position.sub(HUB);
      pivot.add(blades);
      t.scale.setScalar(SCALE);
      t.rotation.y = yaw(Math.PI / 2); // rotor (+Z side of the model) faces east
      t.traverse((x) => (x.frustumCulled = false));
      scene.add(t);
      turbines.push({ t, pivot, en: [e, n], phase: Math.random() * 6.28 });
    }
  }
  // Painted ground: a crane pad and foundation at each turbine, the service track that links them, and each
  // tower's shadow (the turning rotor only leaves a faint blur at the end of it).
  const hub = HUB.y * SCALE, tip = [SHADOW_DIR[0] * hub * SHADOW_LEN, SHADOW_DIR[1] * hub * SHADOW_LEN];
  const circle = ([e, n], r) => Array.from({ length: 20 }, (_, i) => [e + r * Math.cos((i / 20) * 6.2832), n + r * Math.sin((i / 20) * 6.2832)]);
  const ground = [];
  for (const i of [-1, 0, 1]) {
    const row = turbines.filter((w) => w.en[0] === i * 420).sort((a, b) => a.en[1] - b.en[1]);
    ground.push({ k: 'path', line: row.map((w) => [w.en[0] + 14, w.en[1]]), w: 5, c: '#cbbd9c', o: 0.9 });
  }
  ground.push({ k: 'path', line: [[-406, 210], [14, 0], [434, 210]], w: 5, c: '#cbbd9c', o: 0.9 }); // links the three rows
  for (const { en: [e, n] } of turbines) {
    ground.push({ k: 'pad', ring: rect(e + 6, n - 16, e + 50, n + 16), c: '#cbbd9c', o: 0.92 });
    ground.push({ k: 'pad', ring: circle([e, n], 10), c: '#b9b4a8', o: 0.95 });
    ground.push({ k: 'shadow', line: [[e, n], [e + tip[0], n + tip[1]]], w: 7, o: 0.5 });
    ground.push({ k: 'shadow', line: [[e + tip[0] * 0.85, n + tip[1] * 0.85], [e + tip[0] * 1.2, n + tip[1] * 1.2]], w: 50, o: 0.16 });
  }
  groundLayers(ctx, 'm3d-wind-ground', ground);
  return {
    scene,
    t0: 0,
    update(time) {
      for (const w of turbines) {
        w.t.position.set(w.en[0], ctx.ground(w.en), -w.en[1]);
        if (!ctx.reducedMotion) w.pivot.rotation.z = w.phase + time * 1.25; // about 12 turns a minute
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Solar: rows of panels facing south
// ---------------------------------------------------------------------------
async function buildSolar({ center }, ctx) {
  const model = await loadModel('solar-panel');
  const scene = new THREE.Scene();
  lights(scene);
  const P = placer(scene);
  const S = 0.0242; // the model is 165 units wide; one panel table here is 4 m wide
  const ROWS = 12, COLS = 30, ROW = 7, COL = 4.2;
  const spots = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) spots.push([(c - (COLS - 1) / 2) * COL, (r - (ROWS - 1) / 2) * ROW]);
  const mats = () => spots.map(([e, n]) => P.matrix(e, n, ctx.ground([e, n]) + 0.4, yaw(Math.PI) + SOLAR_TURN, S));
  // Each table is drawn as one flat card carrying a picture of the model's glass face (2 triangles instead
  // of the model's 1,854: 720 for the block instead of about 667,000). The picture is taken once, in a frame.
  const card = await ctx.inFrame((renderer) => panelCard(renderer, model));
  const cards = new THREE.InstancedMesh(card.geometry, card.material, spots.length);
  cards.frustumCulled = false;
  mats().forEach((m, i) => cards.setMatrixAt(i, m));
  scene.add(cards);
  // Painted ground: the cleared pad the block stands on, a track round it, and a line of shade behind each row.
  const HW = (COLS * COL) / 2, HN = ((ROWS - 1) * ROW) / 2;
  groundLayers(ctx, 'm3d-solar-ground', [
    { k: 'pad', ring: rect(-HW - 12, -HN - 12, HW + 12, HN + 12), c: '#a89b78', o: 0.6 },
    { k: 'path', line: [...rect(-HW - 7, -HN - 7, HW + 7, HN + 7), [-HW - 7, -HN - 7]], w: 3.5, c: '#c4b693', o: 0.8 },
    ...Array.from({ length: ROWS }, (_, r) => {
      const n = (r - (ROWS - 1) / 2) * ROW + 1.1 + SHADOW_DIR[1] * 0.9;
      return { k: 'shadow', line: [[-HW + SHADOW_DIR[0] * 0.9, n], [HW + SHADOW_DIR[0] * 0.9, n]], w: 2.4, o: 0.38 };
    }),
  ]);
  let last = -10;
  const born = performance.now();
  return {
    scene,
    t0: 0,
    // The site slopes: each table sits on the ground under it. Heights are read again for the first half
    // minute, while the terrain tiles arrive.
    update() {
      const time = (performance.now() - born) / 1000; // by the clock, so a frozen test time still settles
      if (time - last < 2 || time > 40) return;
      last = time;
      mats().forEach((m, i) => cards.setMatrixAt(i, m));
      cards.instanceMatrix.needsUpdate = true;
    },
    // Nothing here moves: frames are only needed while the ground heights settle.
    still: true,
  };
}
// A flat stand-in for the solar panel model: finds the model's glass face (the plane most of its upward
// faces lie in), photographs the model square-on to that face into a small texture, and returns a card of
// the same size and tilt. Must run inside a frame (ctx.inFrame), because it draws with the map's GL context.
function panelCard(renderer, model) {
  model.updateMatrixWorld(true);
  const tris = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, ix = o.geometry.index;
    const v = (i) => new THREE.Vector3().fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld);
    for (let i = 0; i < (ix ? ix.count : p.count); i += 3) tris.push([v(i), v(i + 1), v(i + 2)]);
  });
  const normal = ([a, b, c]) => new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)); // length = 2 x area
  const up = tris.map(normal).filter((n) => n.y > 0).reduce((s, n) => s.add(n), new THREE.Vector3()).normalize();
  const ux = new THREE.Vector3().crossVectors(Y, up).normalize(), uy = new THREE.Vector3().crossVectors(up, ux);
  // The face: triangles lying in that plane. Their spread gives the card's size and height.
  const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  let top = -Infinity;
  for (const t of tris) {
    const n = normal(t);
    if (n.dot(up) < 0.97 * n.length()) continue;
    for (const p of t) {
      const u = p.dot(ux), w = p.dot(uy);
      lo[0] = Math.min(lo[0], u); hi[0] = Math.max(hi[0], u); lo[1] = Math.min(lo[1], w); hi[1] = Math.max(hi[1], w);
      top = Math.max(top, p.dot(up));
    }
  }
  const at = (u, w, h) => new THREE.Vector3().addScaledVector(ux, u).addScaledVector(uy, w).addScaledVector(up, h);
  const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], size = [hi[0] - lo[0], hi[1] - lo[1]];
  // The photograph: the model's own colours, unlit (the card is lit like any other surface afterwards).
  const shot = new THREE.Scene(), copy = model.clone();
  copy.traverse((o) => o.isMesh && (o.material = new THREE.MeshBasicMaterial({ map: o.material.map, color: o.material.color })));
  shot.add(copy);
  const cam = new THREE.OrthographicCamera(-size[0] / 2, size[0] / 2, size[1] / 2, -size[1] / 2, 0, size[0] * 4);
  cam.up.copy(uy);
  cam.position.copy(at(mid[0], mid[1], top + size[0]));
  cam.lookAt(at(mid[0], mid[1], top));
  const rt = new THREE.WebGLRenderTarget(256, 128, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x2a2e36, 1);
  renderer.clear();
  renderer.render(shot, cam);
  renderer.setRenderTarget(null);
  rt.texture.anisotropy = 4;
  const corners = [at(lo[0], lo[1], top), at(hi[0], lo[1], top), at(hi[0], hi[1], top), at(lo[0], hi[1], top)];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.toArray()), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap(() => up.toArray()), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return { geometry, material: new THREE.MeshStandardMaterial({ map: rt.texture, metalness: 0.12, roughness: 0.3, side: THREE.DoubleSide }) };
}
const SOLAR_TURN = 0; // set from the test render if the model's front is not +Z

// ---------------------------------------------------------------------------
// Ship: sails in to the harbour, waits, swings round, sails out
// ---------------------------------------------------------------------------
async function buildShip({ dock, sea }, ctx) {
  const model = await loadModel('container-ship-plain');
  const scene = new THREE.Scene();
  lights(scene);
  const SCALE = 1.4; // the model is 91 m long; a Caribbean container feeder is about 125-140 m
  const BOW = 1; // the model's bow points along +X
  const wrap = new THREE.Group();
  const ship = model.clone();
  ship.rotation.y = BOW > 0 ? -Math.PI / 2 : Math.PI / 2; // bow to +Z
  ship.scale.setScalar(SCALE);
  ship.position.y = -4.2 * SCALE; // waterline about 4 m up the model's hull
  ship.traverse((x) => (x.frustumCulled = false));
  wrap.add(ship);
  scene.add(wrap);
  // Its shadow on the water, on the side away from the sun (the hull's middle is 17 m ahead of the model's origin).
  const MID = 12.3 * SCALE, shadow = shadowMesh('blob', 34, 150, 0.42);
  scene.add(shadow);
  // Its wake: a pale trail behind the stern (33 m behind the model's origin), stronger the faster it goes.
  const STERN = 33.3 * SCALE, WAKE = 230, wake = shadowMesh('wake', 44, WAKE, 0, 0xe8f4f2);
  wake.position.set(0, 0.5, -(STERN + WAKE / 2 - 6));
  wrap.add(wake);
  const d = ctx.toLocal(dock), s = ctx.toLocal(sea);
  const len = Math.hypot(d[0] - s[0], d[1] - s[1]);
  const inDir = [(d[0] - s[0]) / len, (d[1] - s[1]) / len];
  const V = 7, DEC = 0.06; // m/s cruise, m/s² braking
  const brake = (V * V) / (2 * DEC), tBrake = V / DEC, tCruise = (len - brake) / V, run = tCruise + tBrake;
  const DOCK1 = 20, TURN = 40, DOCK2 = 10, GAP = 10;
  const cycle = run * 2 + DOCK1 + TURN + DOCK2 + GAP;
  // Distance from the sea point, t seconds into the arrival run.
  const inAt = (t) => (t < tCruise ? V * t : len - 0.5 * DEC * Math.max(0, tBrake - (t - tCruise)) ** 2);
  const hin = heading(inDir[0], inDir[1]);
  const speedIn = (t) => (t < tCruise ? V : DEC * Math.max(0, tBrake - (t - tCruise))); // m/s, t seconds into the arrival run
  return {
    scene,
    t0: run - 55, // start with the ship about 90 m off the berth and still moving, so the first look has it in frame
    update(time) {
      let t = ctx.reducedMotion ? run + 1 : time % cycle, x, h;
      let v = 0;
      if (t < run) [x, h, v] = [inAt(t), hin, speedIn(t)];
      else if ((t -= run) < DOCK1) [x, h] = [len, hin];
      else if ((t -= DOCK1) < TURN) [x, h] = [len, hin + Math.PI * smooth(t / TURN)];
      else if ((t -= TURN) < DOCK2) [x, h] = [len, hin + Math.PI];
      else if ((t -= DOCK2) < run) [x, h, v] = [inAt(run - t), hin + Math.PI, speedIn(run - t)];
      else {
        wrap.visible = shadow.visible = false;
        return;
      }
      wrap.visible = shadow.visible = true;
      const p = [s[0] + inDir[0] * x, s[1] + inDir[1] * x];
      wrap.position.set(p[0], 0, -p[1]); // sea level: the scene origin is at sea level for this place
      wrap.rotation.y = yaw(h);
      wake.material.opacity = 0.5 * Math.min(1, v / V) ** 0.7;
      wake.visible = v > 0.05;
      shadow.position.set(p[0] + Math.sin(h) * MID + SHADOW_DIR[0] * 7, 0.6, -(p[1] + Math.cos(h) * MID + SHADOW_DIR[1] * 7));
      shadow.rotation.y = yaw(h);
    },
  };
}

// The places drawn entirely in the browser live in their own file, fetched when the map is near one of them.
// While a street walk covers the map (walk3d.js), the places under it are not drawn.
export const HOLD = { on: false };
export const KIT = { lights, loadModel, groundLayers, SHADOW_DIR, SHADOW_LEN };
const drawn = (type) => (site, ctx) => import('./places3d.js?v=20261231a').then((m) => m.BUILD[type](site, ctx, KIT));
export const BUILDERS = { rail: buildRail, airport: buildAirport, wind: buildWind, solar: buildSolar, ship: (site, ctx) => (site.brg == null || (ctx.walk && !ctx.stroll) ? buildShip : drawn('port'))(site, ctx), // on the map and in the street walk (ctx.stroll): the whole port; in the tour's film: the ship alone, sailing in
  town: drawn('town'), farm: drawn('farm'), water: drawn('water'), dam: drawn('dam'), clinic: drawn('clinic'), drink: drawn('drink'), campus: drawn('campus'), way: (site, ctx) => import('./way3d.js?v=20261231a').then((m) => m.way(site, ctx, KIT)) };

// ---------------------------------------------------------------------------
// The custom layer: renders each nearby place with its own origin.
// `places`: [{ type, center: [lng, lat], radius (degrees), seaLevel?, ...type options }]
// ---------------------------------------------------------------------------
export function addModels3D(map, { places, before, reducedMotion = false }) {
  const camera = new THREE.Camera();
  let renderer = null;
  // Work that draws with the map's GL context (taking a picture of a model, say) has to happen inside a
  // frame: builders hand it to ctx.inFrame and get the result back once prerender has run it.
  const jobs = [];
  const inFrame = (fn) => new Promise((resolve, reject) => {
    jobs.push(() => { try { resolve(fn(renderer)); } catch (e) { reject(e); } });
    map.triggerRepaint();
  });
  // A place that is still only needs a frame now and then (one timer at a time).
  let waiting = false;
  const frameIn = (ms) => {
    if (waiting) return;
    waiting = true;
    setTimeout(() => { waiting = false; map.triggerRepaint(); }, ms);
  };
  const t0 = performance.now();
  const sites = places.map((p) => {
    const f = frame(p.center);
    const site = { ...p, ...f, state: 'idle', elev0: 0 };
    site.ctx = {
      ...f,
      lat: p.center[1],
      map,
      inFrame,
      reducedMotion,
      // Ground height (m) at a local point, relative to this place's origin.
      ground: (en) => {
        if (!map.terrain) return 0;
        const h = f.height(en);
        return (h === null ? map.queryTerrainElevation(f.toLngLat(en)) ?? 0 : h * map.terrain.exaggeration) - site.elev0;
      },
      scale: () => map.terrain?.exaggeration ?? 0,
    };
    return site;
  });
  // Leaving a big place frees its memory; coming back builds it again.
  const tidy = () => {
    if (!map.style) return void setTimeout(tidy, 3000); // the phone has taken the graphics memory back: wait until the map is there again
    const c = map.getCenter(), far = map.getZoom() < 12.5;
    for (const s of sites) {
      if (s.state !== 'ready' || !s.free) continue;
      if (!far && isNear(s, c)) s.left = 0;
      else if (!s.left) s.left = performance.now(), setTimeout(tidy, 9000);
      else if (performance.now() - s.left > 8000) {
        s.free();
        Object.assign(s, { state: 'idle', scene: null, update: null, free: null, left: 0 });
      }
    }
  };
  map.on('moveend', tidy);
  const isNear = (s, c) => Math.abs(c.lng - s.center[0]) < s.radius && Math.abs(c.lat - s.center[1]) < s.radius;
  const layer = {
    id: 'models-3d',
    type: 'custom',
    renderingMode: '3d',
    onAdd(m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      renderer.toneMapping = THREE.NeutralToneMapping; // bright whites roll off instead of clipping flat
    },
    // Pictures of models are drawn here. MapLibre calls prerender before it starts the frame's own drawing and puts
    // its GL state back afterwards. It hands over with colour mixing on, so three.js must start from a known state.
    prerender() {
      if (!renderer || !jobs.length) return;
      renderer.resetState();
      for (const job of jobs.splice(0)) job();
      renderer.resetState();
    },
    render(gl, args) {
      if (HOLD.on || map.getZoom() < MIN_ZOOM) return;
      const c = map.getCenter();
      let moving = false, settling = false;
      for (const s of sites) {
        if (!isNear(s, c)) continue;
        if (s.state === 'idle') {
          // First time near this place: load its models (the next frames draw it once they arrive).
          s.state = 'loading';
          BUILDERS[s.type](s, s.ctx)
            .then((built) => (mapLook(built.scene), Object.assign(s, built, { state: 'ready', readyAt: performance.now(), start: performance.now() - built.t0 * 1000 }), tidy())) // tidy: perhaps you left while it was being built
            .catch((e) => ((s.state = 'failed'), console.warn(`3D models for ${s.type} not loaded:`, e)));
          continue;
        }
        if (s.state !== 'ready') continue;
        // Places on the water sit at sea level; the rest sit on the terrain under their origin.
        if (s.seaLevel) s.elev0 = 0;
        else s.elev0 = 0, s.elev0 = s.ctx.ground([0, 0]);
        // window.__m3dT (seconds) is a test hook to freeze every animation at a given moment.
        s.update(window.__m3dT ?? (performance.now() - s.start) / 1000);
        const mm = map.transform.getMatrixForModel(s.center, s.elev0);
        camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix).multiply(new THREE.Matrix4().fromArray(mm));
        renderer.resetState();
        renderer.render(s.scene, camera);
        // A place with moving parts needs every frame; a still one (or reduced motion) only a look now and
        // then for its first minute, while ground heights settle.
        if (!s.still && !reducedMotion) moving = true;
        else if (performance.now() - s.readyAt < 60000) settling = true;
      }
      // Moving parts redraw the whole map. On a phone 30 pictures a second look the same and save half the work.
      if (moving && !PHONE.matches) map.triggerRepaint();
      else if (moving) frameIn(30);
      else if (settling || sites.some((s) => s.state === 'loading')) frameIn(400);
    },
  };
  // A phone that takes the graphics memory back (another app, a locked screen) makes the map start its drawing
  // again without this layer: put it back.
  map.on('style.load', () => {
    if (map.getLayer(layer.id)) return;
    map.addLayer(layer, before && map.getLayer(before) ? before : undefined);
  });
  layer.sites = sites; // for the page: a place's train can be sent off when one arrives (way3d.js)
  window.__m3dSites = sites; // for tests and debugging
  map.addLayer(layer, before && map.getLayer(before) ? before : undefined);
  const credit = () => `3D models: 3DAssets.dev (CC0), Sketchfab artists (CC BY 4.0) · <a href="https://github.com/dvictor2/haiti-infrastructure-map/blob/main/ASSET_CREDITS.md" target="_blank" rel="noopener">${t('tour.credits')}</a>`;
  // Credit the model makers in the map's attribution line (CC BY asks for it), via an empty source + layer.
  map.addSource('models-3d-credit', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
    attribution: credit(),
  });
  // The word for the link follows the page's language; the map rewrites its credit line by itself right after.
  new MutationObserver(() => { const s = map.getSource('models-3d-credit'); if (s) s.attribution = credit(); }).observe(document.documentElement, { attributeFilter: ['lang'] });
  map.addLayer({ id: 'models-3d-credit', type: 'circle', source: 'models-3d-credit' });
  return layer;
}
