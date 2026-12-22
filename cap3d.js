// Close-up 3D of route 41's main bridge over the Grande Rivière du Nord (Hinche to Cap-Haïtien).
//
// The bridge is one light mesh made by tools/bridge41/build.py (our own shapes; sun and shadow baked into its colours),
// placed at the design heights in data/route41-design.json. Nothing waits for, or is measured from, the live terrain,
// so it always has the same length and height and appears as soon as its files arrive.
// Shown only near the bridge, from zoom 14, and only while the map's 3D terrain is on.
// Train and bus: 3DAssets.dev; concrete texture: Poly Haven (all CC0, see ASSET_CREDITS.md).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MIN_ZOOM = 14;
const NEAR_DEG = 0.06; // about 6 km
const SUN = new THREE.Vector3(0.5, 1, 0.35).normalize(); // same sun as models3d.js, buildings3d.js and the baked light
const TRAIN_SPEED = 34; // m/s, about 122 km/h
const BUS_SPEED = 22;
const TRAIN_REST = 5; // seconds between two trains
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);
const DEG = Math.PI / 180;

async function get(url, kind) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); // a stalled connection counts as a failure
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r[kind]();
}

// ---------------------------------------------------------------------------
// Light and materials
// ---------------------------------------------------------------------------
// Metal shows only what it reflects and can draw black; keep each part's own colour, and the train's red band (as in models3d.js).
function tame(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.metalness > 0.12) o.material.metalness = 0.12;
    if (o.material.name === 'accent') o.material.color.setHex(0xc8102e);
  });
  return root;
}
// On the map itself the train and buses carry plain matt light and no sky picture: in the map's shared graphics context
// the shiny kind came out solid black on an Android phone (see plain() in models3d.js). The tour has its own canvas and keeps the shine.
function matt(root) {
  const made = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const { name, color, map, side, metalness } = o.material;
    if (!made.has(o.material)) made.set(o.material, new THREE.MeshLambertMaterial({ name, map, side, color: color.clone().multiplyScalar(1 - metalness) }));
    o.material = made.get(o.material);
  });
  return root;
}
function buildEnv(renderer) {
  const sky = new THREE.Scene();
  const geo = new THREE.SphereGeometry(40, 24, 12);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const zenith = [0.34, 0.5, 0.82], horizon = [0.92, 0.95, 1], ground = [0.24, 0.26, 0.18];
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 40, to = h >= 0 ? zenith : ground, t = Math.abs(h) ** 0.4;
    for (let k = 0; k < 3; k++) col[i * 3 + k] = horizon[k] + (to[k] - horizon[k]) * t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  sky.add(new THREE.Mesh(geo, mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(sky, 0, 0.1, 100).texture;
  pmrem.dispose(); geo.dispose(); mat.dispose();
  return tex;
}

const asTexture = (canvas) => {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
// Small repeatable random numbers, so the surfaces look the same on every visit.
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// One tile is 8 m. `joints` adds the casting joints of the deck, one every 4 m.
function concreteTexture(img, joints) {
  const [c, g] = canvas(512, 512), r = rng(7);
  g.drawImage(img, 0, 0, 512, 512);
  // The photo is a dark beige; keep its grain but bring it to the light, cool grey of new structural concrete.
  const px = g.getImageData(0, 0, 512, 512), d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 192 + ((d[i] + d[i + 1] + d[i + 2]) / 3 - 126) * 0.75;
    d[i] = v + 3; d[i + 1] = v; d[i + 2] = v - 7;
  }
  g.putImageData(px, 0, 0);
  for (let i = 0; i < 26; i++) { // faint rain streaks
    const x = r() * 512, w = 2 + r() * 9;
    g.fillStyle = `rgba(52,48,42,${0.02 + r() * 0.05})`;
    g.fillRect(x, 0, w, 512);
  }
  if (joints) for (const x of [0, 256]) {
    g.fillStyle = 'rgba(40,38,34,0.42)';
    g.fillRect(x, 0, 2.5, 512);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(x + 2.5, 0, 2, 512);
  }
  return asTexture(c);
}
// Across: the 20.8 m road surface. Along: 12 m, one lane dash.
function roadTexture() {
  const [c, g] = canvas(1024, 512), r = rng(3), X = (m) => ((m + 10.4) / 20.8) * 1024;
  g.fillStyle = '#4b4d50';
  g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 60 + r() * 45;
    g.fillStyle = `rgba(${v},${v},${v + 3},0.35)`;
    g.fillRect(r() * 1024, r() * 512, 2, 2);
  }
  for (const m of [-6.4, -2.7, 2.7, 6.4]) for (const d of [-0.85, 0.85]) {
    g.fillStyle = 'rgba(25,26,28,0.16)';
    g.fillRect(X(m + d) - 14, 0, 28, 512);
  }
  g.fillStyle = '#e9e8e2';
  for (const m of [-8.25, -0.95, 0.95, 8.25]) g.fillRect(X(m) - 4, 0, 8, 512);
  for (const m of [-4.55, 4.55]) g.fillRect(X(m) - 4, 90, 8, 180);
  return asTexture(c);
}
// Planted ground over the covered stretches: bushes and small trees seen from above, in the greens of the photo. 27 m a tile.
function earthTexture() {
  const [c, g] = canvas(512, 512), r = rng(11);
  g.fillStyle = '#3c4a30';
  g.fillRect(0, 0, 512, 512);
  const blob = (x, y, s, color) => {
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { // repeats without a seam
      if (x + dx < -60 || x + dx > 572 || y + dy < -60 || y + dy > 572) continue;
      g.fillStyle = color;
      g.beginPath(); g.arc(x + dx, y + dy, s, 0, 7); g.fill();
    }
  };
  for (let i = 0; i < 260; i++) {
    const x = r() * 512, y = r() * 512, s = 9 + r() * 26, k = r();
    blob(x - 5, y + 5, s, 'rgba(16,24,14,0.5)');
    blob(x, y, s, `rgb(${46 + k * 30},${62 + k * 32},${38 + k * 18})`);
    for (let j = 0; j < 9; j++) blob(x + (r() - 0.5) * s * 1.4, y + (r() - 0.5) * s * 1.4, s * 0.25, `rgba(${70 + k * 40},${92 + k * 36},${54 + k * 20},0.45)`);
  }
  const t = asTexture(c);
  t.repeat.set(1 / 3, 1 / 3);
  return t;
}

// ---------------------------------------------------------------------------
// The bridge mesh
// ---------------------------------------------------------------------------
function bridgeMesh(meta, buf, img) {
  const n = meta.verts, geo = new THREE.BufferGeometry();
  const light8 = new Uint8Array(buf, n * 20, n * 4), light = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) light[i * 3 + k] = (light8[i * 4 + k] / 255) ** 2 * 1.6;
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, 0, n * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, n * 12, n * 2), 2));
  geo.setAttribute('color', new THREE.BufferAttribute(light, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, n * 24, meta.indices), 1));
  geo.computeBoundingSphere();
  const plain = concreteTexture(img, false);
  const look = {
    concrete: { map: concreteTexture(img, true), color: 0xffffff },
    barrier: { map: plain, color: 0xffffff },
    pier: { map: plain, color: 0xf6f3ec },
    deck: { map: plain, color: 0xa9a79f },
    slab: { map: plain, color: 0xc9c5bc },
    asphalt: { map: roadTexture(), color: 0xffffff },
    earth: { map: earthTexture(), color: 0xffffff },
    steel: { color: 0x8c9398 },
    rail: { color: 0x7a6a5e },
    dark: { color: 0x05070a, vertexColors: false },
  };
  const mats = meta.groups.map((g, i) => {
    geo.addGroup(g.start, g.count, i);
    return new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, ...look[g.mat] });
  });
  return new THREE.Mesh(geo, mats);
}

// ---------------------------------------------------------------------------
// Train and buses: each model is joined into one piece per material, then repeated
// ---------------------------------------------------------------------------
async function vehicle(name, count, scene, shine) {
  const root = tame((await loader.loadAsync(`assets/models/${name}.glb`)).scene);
  if (!shine) matt(root);
  root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(root), mid = bb.getCenter(new THREE.Vector3());
  const toOrigin = new THREE.Matrix4().makeTranslation(-mid.x, -bb.min.y, -mid.z);
  const byMat = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry(), src = o.geometry;
    for (const key of ['position', 'normal']) { // full-precision copies, so differently packed parts can be joined
      const a = src.attributes[key], out = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
      g.setAttribute(key, new THREE.BufferAttribute(out, 3));
    }
    g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: src.attributes.position.count }, (_, i) => i));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toOrigin, o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
  });
  const parts = [...byMat].map(([mat, list]) => {
    const im = new THREE.InstancedMesh(mergeGeometries(list), mat, count);
    im.frustumCulled = false;
    scene.add(im);
    return im;
  });
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    length: bb.max.z - bb.min.z,
    set: (i, m) => parts.forEach((p) => p.setMatrixAt(i, m ?? hidden)),
    done: () => parts.forEach((p) => { p.instanceMatrix.needsUpdate = true; }),
  };
}

function softShadow(count, w, l) {
  const [c, g] = canvas(64, 64), px = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const e = (v) => smooth(clamp(Math.min(v, 63 - v) / 18, 0, 1));
    px.data[(y * 64 + x) * 4 + 3] = 255 * e(x) * e(y);
  }
  g.putImageData(px, 0, 0);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x04060a, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), mat, count);
  im.frustumCulled = false;
  return im;
}

// ---------------------------------------------------------------------------
// sideShift(): how many pixels right of the screen's middle the free part of the map is centred (the panel covers the left).
export function addCapCorridor3D(map, { route41, markerId = -1, phone = false, reducedMotion = false, sideShift = () => 0 }) {
  const shine = !map.style; // a real map has a style; the tour's stand-in, on its own canvas, has none
  let state = 'idle', meta = null, design = null, scene = null, renderer = null, env = null;
  let train = null, line = null, t0 = 0, rideClock = null;
  const camera = new THREE.Camera();

  // Position on the track line, `s` metres from its start: metres east / north of the origin, height above the sea.
  function at(s) {
    const f = clamp(s / meta.lineStep, 0, line.length - 1.001), i = Math.floor(f), t = f - i, a = line[i], b = line[i + 1];
    const de = b[0] - a[0], dn = b[1] - a[1], l = Math.hypot(de, dn) || 1;
    return { e: a[0] + de * t, n: a[1] + dn * t, h: a[2] + (b[2] - a[2]) * t, re: dn / l, rn: -de / l, brg: Math.atan2(de, dn) };
  }
  const toLngLat = (e, n) => [meta.origin[0] + e / (111320 * Math.cos(meta.origin[1] * DEG)), meta.origin[1] + n / 110574];

  // --- design figures: height, ground and slope anywhere on the designed stretch ---------------
  const designKm = () => [design.startKm, design.startKm + design.sections.at(-1).to];
  function telemetryAtKm(km) {
    if (!design) return null;
    const own = km - design.startKm, last = design.points.length - 1, i = clamp(Math.round((own * 1000) / design.stepM), 0, last);
    const sec = design.sections.find((q) => own >= q.from && own <= q.to) ?? design.sections.at(-1);
    const p = design.points[i], a = design.points[Math.max(0, i - 3)], b = design.points[Math.min(last, i + 3)];
    const slope = Math.abs((b[2] - a[2]) / ((Math.min(last, i + 3) - Math.max(0, i - 3)) * design.stepM)) * 100;
    const kind = sec.type === 'bridge' ? 'viaduct' : sec.type === 'tunnel' ? 'tunnel' : 'surface';
    const gap = Math.max(0, kind === 'tunnel' ? p[3] - p[2] : p[2] - p[3]);
    return { kind, metric: kind === 'surface' ? p[2] : gap, deck: p[2], ground: p[3], slope, km };
  }
  function telemetryAtCenter() {
    if (!design || !map.terrain || map.getZoom() < MIN_ZOOM) return null; // no bridge shown, no figures
    const c = map.getCenter(), k = Math.cos(c.lat * DEG);
    let best = -1, bd = Infinity;
    design.points.forEach((p, i) => {
      const d = ((p[0] - c.lng) * k) ** 2 + (p[1] - c.lat) ** 2;
      if (d < bd) [bd, best] = [d, i];
    });
    if (Math.sqrt(bd) * 111 > 0.8) return null;
    return telemetryAtKm(design.startKm + (best * design.stepM) / 1000);
  }

  // --- loading ---------------------------------------------------------------------------------
  let loading = null;
  function load() {
    loading ??= (async () => {
      state = 'loading';
      const pic = new Image();
      pic.src = 'assets/textures/concrete-diff.jpg';
      const [m, buf, d] = await Promise.all([get('data/bridge41.json', 'json'), get('assets/models/bridge41.bin', 'arrayBuffer'), get('data/route41-design.json', 'json'), pic.decode()]);
      [meta, design, line] = [m, d, m.line];
      scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x7a7458, 1.3));
      const sun = new THREE.DirectionalLight(0xfff4e0, 2.7);
      sun.position.copy(SUN);
      scene.add(sun, bridgeMesh(meta, buf, pic));
      if (!shine) scene.add(new THREE.HemisphereLight(new THREE.Color(0.6, 0.7, 0.92), new THREE.Color(0.45, 0.47, 0.42), Math.PI * 0.2)); // the soft light the sky picture gives elsewhere
      for (const w of meta.wires) {
        const g = new THREE.BufferGeometry().setFromPoints(w.map(([e, n, h]) => new THREE.Vector3(e, h, -n)));
        scene.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x2b3036, transparent: true, opacity: 0.45 })));
      }
      groundLayers();
      state = 'ready';
      t0 = performance.now() - 14000; // the first train is already on the bridge
      map.triggerRepaint();
      loadTrain(); // the bridge shows first; the train follows as soon as it is here
    })().catch((e) => {
      state = 'failed';
      loading = null; // a new tap tries again
      console.warn('3D bridge not loaded:', e);
    });
    return loading;
  }
  let trainLoading = null;
  function loadTrain() {
    trainLoading ??= (async () => {
      const cars = phone ? 4 : 6;
      const [power, coach, bus] = await Promise.all([vehicle('train-power-car', 2, scene, shine), vehicle('train-trailer-car', cars, scene, shine), vehicle('city-bus', 4, scene, shine)]);
      const shade = softShadow(cars + 2, 7, 27);
      scene.add(shade);
      train = { power, coach, bus, cars, shade, total: 2 * power.length + cars * coach.length + (cars + 1) * 0.5 };
      map.triggerRepaint();
    })().catch((e) => {
      trainLoading = null; // the bridge stays; a new tap tries the train again
      console.warn('3D train not loaded:', e);
    });
    return trainLoading;
  }

  // --- on the ground: shadow of the bridge, cleared earth at the piers, and the route line opened up under it ----
  const LINES = { 'casing-national': 0.55, 'lines-national': 1, 'flow-national': 0.32, 'rail-marks': 0.9, 'hover-line': 0.55, 'sel-glow': 0.55, 'sel-line': 1, 'sel-dash': 1 };
  function groundLayers() {
    if (map.getSource('bridge41-ground')) return;
    const feats = [], poly = (k, ring) => feats.push({ type: 'Feature', properties: { k }, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]].map(([e, n]) => toLngLat(e, n))] } });
    const groundAt = (s) => design.points[clamp(Math.round((meta.designM + s) / design.stepM), 0, design.points.length - 1)][3];
    const cast = ([e, n], h) => [e - 0.5 * h, n + 0.35 * h]; // where the sun drops a point that is h metres up
    const west = [], east = [];
    for (let s = meta.at.mouthA; s <= meta.at.mouthB; s += 20) {
      const p = at(s), h = Math.max(0, p.h - groundAt(s));
      west.push(cast([p.e - p.re * 20.3, p.n - p.rn * 20.3], h));
      east.push(cast([p.e + p.re * 15.5, p.n + p.rn * 15.5], h));
    }
    poly('shade', [...west, ...east.reverse()]);
    for (const [e, n, gz, top, wide, brg] of meta.piers) {
      const a = brg * DEG, re = Math.cos(a), rn = -Math.sin(a), h = (top - gz) * 0.8, w = wide / 2;
      poly('shade', [[e - re * w, n - rn * w], cast([e - re * w, n - rn * w], h), cast([e + re * w, n + rn * w], h), [e + re * w, n + rn * w]]);
      for (const [size, k] of [[1, 'earth'], [0.72, 'earth']]) {
        poly(k, Array.from({ length: 18 }, (_, i) => {
          const q = (i / 18) * 2 * Math.PI, rad = size * (12 + 2.4 * Math.sin(i * 2.3 + e) + 1.6 * Math.sin(i * 3.7 + n));
          return [e + Math.cos(q) * rad * (1 + wide / 24), n + Math.sin(q) * rad];
        }));
      }
    }
    map.addSource('bridge41-ground', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
    const before = map.getLayer('cap-corridor-3d') ? 'cap-corridor-3d' : undefined;
    const fade = (v) => ['interpolate', ['linear'], ['zoom'], 14, 0, 14.8, v];
    map.addLayer({ id: 'bridge41-earth', type: 'fill', source: 'bridge41-ground', minzoom: MIN_ZOOM, filter: ['==', ['get', 'k'], 'earth'], paint: { 'fill-color': '#a58560', 'fill-opacity': fade(0.32), 'fill-antialias': false } }, before);
    map.addLayer({ id: 'bridge41-shade', type: 'fill', source: 'bridge41-ground', minzoom: MIN_ZOOM, filter: ['==', ['get', 'k'], 'shade'], paint: { 'fill-color': '#060a12', 'fill-opacity': fade(0.42), 'fill-antialias': false } }, before);

    // Up close the drawn route would run along the river bed below the bridge: draw it without that stretch instead.
    const c = route41.geometry.coordinates, k = Math.cos(meta.origin[1] * DEG);
    const idx = (s) => { const p = at(s), q = toLngLat(p.e, p.n); return c.reduce((b, v, i) => (Math.hypot((v[0] - q[0]) * k, v[1] - q[1]) < Math.hypot((c[b][0] - q[0]) * k, c[b][1] - q[1]) ? i : b), 0); };
    const end = (s) => { const p = at(s); return toLngLat(p.e, p.n); };
    const a = idx(meta.at.mouthA), b = idx(meta.at.mouthB);
    const parts = [[...c.slice(0, a), end(meta.at.mouthA)], [end(meta.at.mouthB), ...c.slice(b + 1)]];
    map.addSource('route41-near', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: parts } } });
    const color = map.getPaintProperty('lines-national', 'line-color'), width = map.getPaintProperty('lines-national', 'line-width');
    map.addLayer({ id: 'route41-near', type: 'line', source: 'route41-near', minzoom: 14.4, layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': Array.isArray(color) ? '#34D399' : color, 'line-width': Array.isArray(width) && JSON.stringify(width).includes('"get"') ? 4 : width, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 14.4, 0, 15, 0.8] } }, before);
    syncTerrain();
  }
  function syncTerrain() {
    if (!map.getSource('bridge41-ground')) return;
    const on = !!map.terrain;
    for (const id of ['bridge41-earth', 'bridge41-shade', 'route41-near']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    for (const [id, v] of Object.entries(LINES)) {
      if (map.getLayer(id)) map.setPaintProperty(id, 'line-opacity', on ? ['interpolate', ['linear'], ['zoom'], 14.4, v, 15, ['case', ['==', ['get', 'id'], 41], 0, v]] : v);
    }
    // The bridge's own marker and the route's name would sit on top of the real thing.
    for (const l of map.getStyle().layers) {
      if (!['symbol', 'circle'].includes(l.type) || l.source !== 'plan') continue;
      for (const key of l.type === 'circle' ? ['circle-opacity', 'circle-stroke-opacity'] : ['icon-opacity', 'text-opacity']) {
        const was = (symbols[`${l.id}|${key}`] ??= map.getPaintProperty(l.id, key) ?? 1);
        if (typeof was !== 'number') continue;
        map.setPaintProperty(l.id, key, on ? ['interpolate', ['linear'], ['zoom'], 14.6, was, 15.2, ['case', ['in', ['get', 'id'], ['literal', [41, markerId]]], 0, was]] : was);
      }
    }
    map.triggerRepaint();
  }
  const symbols = {};
  map.on('terrain', syncTerrain);

  // --- traffic -----------------------------------------------------------------------------------
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P3 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  function pose(s, offset, half, lift, back = false) {
    const a = at(s + half), b = at(s - half), m = at(s);
    E.set(-Math.atan2(a.h - b.h, 2 * half) * (back ? -1 : 1), Math.PI - Math.atan2(a.e - b.e, a.n - b.n) + (back ? Math.PI : 0), 0);
    return M.compose(P3.set(m.e + m.re * offset, m.h + lift, -(m.n + m.rn * offset)), Q.setFromEuler(E), ONE);
  }
  // Front of the train at time t (seconds): out of one tunnel mouth, across, and into the other.
  function trainHead(t) {
    const run = meta.at.mouthB - meta.at.mouthA + train.total + 20;
    return meta.at.mouthA + ((t * TRAIN_SPEED) % (run + TRAIN_SPEED * TRAIN_REST));
  }
  const outside = (s, half) => s + half > meta.at.mouthA - 6 && s - half < meta.at.mouthB + 6;
  function moveTraffic(t) {
    if (!train) return;
    const { power, coach, bus, cars, shade } = train, track = meta.railC + 2.25;
    let s = rideClock != null ? rideClock : reducedMotion ? meta.at.bridgeA + 560 : trainHead(t);
    for (let i = 0; i < cars + 2; i++) {
      const end = i === 0 || i === cars + 1, v = end ? power : coach, half = v.length / 2, m = s - half;
      const slot = i === 0 ? 0 : end ? 1 : i - 1, show = outside(m, half);
      v.set(slot, show ? pose(m, track, half, -0.02, i === cars + 1) : null);
      shade.setMatrixAt(i, show ? pose(m, track - 1.6, half, -0.2) : new THREE.Matrix4().makeScale(0, 0, 0));
      s -= v.length + 0.5;
    }
    const span = meta.at.mouthB - meta.at.mouthA;
    for (let i = 0; i < 4; i++) {
      const north = i % 2 === 0, d = ((reducedMotion ? 0 : t * BUS_SPEED) + i * 0.27 * span) % (span + 40) - 20;
      const m = north ? meta.at.mouthA + d : meta.at.mouthB - d;
      bus.set(i, outside(m, 0) ? pose(m, meta.roadC + (north ? 6.4 : -6.4), bus.length / 2, -0.19, !north) : null);
    }
    power.done(); coach.done(); bus.done();
    shade.instanceMatrix.needsUpdate = true;
  }

  // --- camera ------------------------------------------------------------------------------------
  const heading = () => { const a = at(meta.at.bridgeA), b = at(meta.at.bridgeB); return (Math.atan2(b.e - a.e, b.n - a.n) / DEG + 360) % 360; };
  // Move a camera centre sideways so its subject lands in the middle of the free part of the map.
  function shifted([lng, lat], zoom, bearing) {
    const m = (sideShift() * 78271.517 * Math.cos(lat * DEG)) / 2 ** zoom, b = bearing * DEG;
    return [lng - (Math.cos(b) * m) / (111320 * Math.cos(lat * DEG)), lat + (Math.sin(b) * m) / 110574];
  }
  // The map turns round a point on the ground, so aim past the deck by its height to bring the deck to mid-screen.
  function view(spot) {
    const len = meta.at.bridgeB - meta.at.bridgeA, small = phone ? 0.75 : 0;
    const V = {
      viaduct: { s: meta.at.bridgeA + len * 0.46, turn: -62, pitch: 72, zoom: 17.05 - small },
      along: { s: meta.at.bridgeA + len * 0.34, turn: -17, pitch: 72, zoom: 17.5 - small },
      above: { s: meta.at.bridgeA + len * 0.5, turn: -50, pitch: 42, zoom: 16.1 - small },
    }[spot];
    const p = at(V.s), g = design.points[Math.round((meta.designM + V.s) / design.stepM)][3];
    const bearing = (heading() + V.turn + 360) % 360, d = (p.h - g) * Math.tan(V.pitch * DEG) * 0.8;
    return { center: shifted(toLngLat(p.e + Math.sin(bearing * DEG) * d, p.n + Math.cos(bearing * DEG) * d), V.zoom, bearing), zoom: V.zoom, pitch: V.pitch, bearing, s: V.s };
  }
  const kmAt = (s) => design.startKm + (meta.designM + s) / 1000;

  // The ride: the camera stays with the train, a little above and behind it, and swings slowly out to the side.
  let riding = false, raf = 0, kick = null;
  function stopRide() {
    if (kick) map.off('moveend', kick);
    kick = null;
    cancelAnimationFrame(raf);
    if (riding) {
      riding = false;
      if (rideClock != null) t0 = performance.now() - ((rideClock - meta.at.mouthA) / TRAIN_SPEED) * 1000; // the train carries on from here
      rideClock = null;
      map.setCenterClampedToGround(true);
    }
  }
  function startRide({ onTelemetry, onEnd } = {}) {
    stopRide();
    if (state !== 'ready' || !train) return false;
    riding = true;
    const from = meta.at.mouthA + 70, to = meta.at.mouthB + 20, dur = ((to - from) / TRAIN_SPEED) * 1000, base = heading();
    const cam = (head) => {
      const t = clamp((head - from) / (to - from), 0, 1), p = at(clamp(head - 55, meta.at.mouthA, meta.at.mouthB - 40));
      const zoom = (phone ? 17.1 : 17.7) - 0.35 * smooth(t), bearing = (base - 28 - 50 * smooth(t) + 360) % 360;
      return { center: shifted(toLngLat(p.e + p.re * meta.railC, p.n + p.rn * meta.railC), zoom, bearing), elevation: p.h + 2, zoom, pitch: 66 - 4 * smooth(t), bearing };
    };
    rideClock = from;
    kick = () => {
      kick = null;
      if (!riding) return;
      map.setCenterClampedToGround(false);
      let start = null;
      const step = (now) => {
        if (!riding) return;
        start ??= now;
        const t = (now - start) / dur;
        if (t >= 1) { stopRide(); onEnd?.(); return; }
        rideClock = from + (to - from) * t;
        map.jumpTo(cam(rideClock));
        onTelemetry?.(telemetryAtKm(kmAt(clamp(rideClock - 55, meta.at.mouthA, meta.at.mouthB))));
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const { elevation, ...first } = cam(from);
    map.once('moveend', kick);
    map.easeTo({ ...first, duration: reducedMotion ? 0 : 1800, essential: true });
    return true;
  }

  // --- the map layer -------------------------------------------------------------------------------
  const ANCHOR = [-72.17522, 19.59168]; // only decides when to load; the exact origin comes with the bridge file
  const near = () => { const c = map.getCenter(); return Math.abs(c.lng - ANCHOR[0]) < NEAR_DEG && Math.abs(c.lat - ANCHOR[1]) < NEAR_DEG; };
  const layer = {
    id: 'cap-corridor-3d',
    type: 'custom',
    renderingMode: '3d',
    onAdd(m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      renderer.toneMapping = THREE.NeutralToneMapping;
    },
    prerender() {
      if (!shine || !renderer || env) return;
      env = buildEnv(renderer);
      renderer.resetState();
    },
    render(gl, args) {
      if (!map.terrain || map.getZoom() < MIN_ZOOM || !near()) return; // no bridge on the flat map
      if (state === 'idle') load();
      if (state !== 'ready') return;
      if (shine) scene.environment = env;
      scene.environmentIntensity = 0.2; // shine only: nothing depends on the sky picture
      moveTraffic(window.__m3dT ?? (performance.now() - t0) / 1000);
      camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix).multiply(new THREE.Matrix4().fromArray(map.transform.getMatrixForModel(meta.origin, 0)));
      renderer.resetState();
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      renderer.setScissorTest(false);
      renderer.info.reset();
      renderer.render(scene, camera);
      if (!reducedMotion) map.triggerRepaint();
    },
  };
  const addLayer = () => map.addLayer(layer, map.getLayer('labels-lines-local') ? 'labels-lines-local' : undefined);
  addLayer();
  // After the phone has taken the graphics memory back, the map starts again without this layer: put it back.
  map.on('style.load', () => {
    if (map.getLayer(layer.id)) return;
    env = null;
    addLayer();
  });

  if (!map.getSource('cap-corridor-3d-credit')) {
    map.addSource('cap-corridor-3d-credit', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: '3D train: 3DAssets.dev & Poly Haven (CC0) · <a href="ASSET_CREDITS.md" target="_blank" rel="noopener">credits</a>' });
    map.addLayer({ id: 'cap-corridor-3d-credit', type: 'circle', source: 'cap-corridor-3d-credit' });
  }

  return {
    load,
    get state() { return state; },
    get trainReady() { return !!train; },
    get riding() { return riding; },
    get info() { return { ...renderer.info.render, designKm: design && designKm(), at: meta?.at, train: train?.total, rideClock }; },
    near,
    jump(spot) {
      stopRide();
      const { s, ...v } = view(spot);
      t0 = performance.now() - ((s - 60 - meta.at.mouthA) / TRAIN_SPEED - 2) * 1000; // a train is crossing when you arrive
      map.flyTo({ ...v, duration: reducedMotion ? 0 : 2000, essential: true });
      return telemetryAtKm(kmAt(s));
    },
    loadTrain, startRide, stopRide, telemetryAtCenter, telemetryAtKm,
  };
}
