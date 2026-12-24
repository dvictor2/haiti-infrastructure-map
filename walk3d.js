// The street walk: one of the drawn places (places3d.js) built a second time, on a canvas of its own over the map,
// to walk through at eye level. app.js imports this file only when someone starts a walk.
//
// The place is the same one the map shows; `ctx.walk` makes the kit add what only matters up close (kerbs, doors,
// lamps, benches, people) and note what cannot be walked through. Its painted ground comes as a drawing that can be
// repeated: once for the whole place, and again, sharp, for the part around the visitor.
// Frame: u, v, h in metres as in places3d.js. The land around comes from the same height tiles as the map's.
import * as THREE from 'three';
import { KIT, BUILDERS, HOLD, SUN, frame, skyLight } from './models3d.js?v=20261224a';

const EYE = 1.65, REACH = 45, FAR = 16000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const HAZE = new THREE.Color(0xc9dbe6);

// ---------------------------------------------------------------------------
// The land out to the horizon: heights from wider tiles (zoom 11: about 72 m a pixel)
// ---------------------------------------------------------------------------
export async function wideHeights(center, reach, LZ = 11) {
  const LN = 2 ** LZ, o = maplibregl.MercatorCoordinate.fromLngLat(center), k = o.meterInMercatorCoordinateUnits(), tiles = new Map();
  const at = (e, n) => [(o.x + e * k) * LN, (o.y - n * k) * LN], [x0, y0] = at(-reach, reach).map(Math.floor), [x1, y1] = at(reach, -reach).map(Math.floor);
  const jobs = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push(new Promise((ok) => {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.onerror = ok;
    img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); tiles.set(`${x}/${y}`, g.getImageData(0, 0, 256, 256).data); ok(); };
    img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${LZ}/${x}/${y}.png`;
  }));
  await Promise.race([Promise.all(jobs), new Promise((ok) => setTimeout(ok, 6000))]);
  const px = (i, j) => { const d = tiles.get(`${i >> 8}/${j >> 8}`), q = ((j & 255) * 256 + (i & 255)) * 4; return d ? d[q] * 256 + d[q + 1] + d[q + 2] / 256 - 32768 : null; };
  return (e, n) => { const [x, y] = at(e, n).map((v) => v * 256 - 0.5), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = px(i, j), b = px(i + 1, j), c = px(i, j + 1), d = px(i + 1, j + 1); return a === null || b === null || c === null || d === null ? null : (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v; };
}

// ---------------------------------------------------------------------------
// Sky: drawn once into a picture (blue dome, haze, fair-weather clouds, the sun)
// ---------------------------------------------------------------------------
export function skyDome(renderer) {
  const rt = new THREE.WebGLRenderTarget(2048, 512, { type: THREE.HalfFloatType, generateMipmaps: false, wrapS: THREE.RepeatWrapping });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { sun: { value: SUN }, haze: { value: HAZE } }, depthTest: false,
    vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 q; uniform vec3 sun, haze;
      float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
      float thick(vec2 p){ vec2 q = vec2(fbm(vec3(p * .8, 5.1)), fbm(vec3(p * .8 + 9.4, 1.7))) - .5; float t = smoothstep(.45, .88, fbm(vec3(p + q * .9, 2.3))); return t * (.45 + t * 2.3); }
      void main(){
        float az = q.x * 6.2831853, el = q.y * q.y * 1.5707963; vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
        vec3 c = mix(haze, vec3(.13, .33, .68), pow(smoothstep(0., .75, d.y), .62));
        float s = max(dot(d, sun), 0.); c += vec3(1., .9, .7) * (pow(s, 900.) * 6. + pow(s, 24.) * .16);
        // Clouds on a flat ceiling, so they shrink towards the horizon. Edges thin out slowly, like vapour: how much
        // cloud there is decides both how much blue shows through and how grey its thick middle gets.
        vec2 p = d.xz / (d.y + .17) * 1.05; float far = smoothstep(.03, .3, d.y);
        float v = thick(p), w = (1. - exp(-3.8 * v)) * far;
        float over = thick(p + normalize(sun.xz) * .22), lit = exp(-1.15 * over) * .75 + .25 * exp(-1.3 * v);
        vec3 cl = mix(vec3(.66, .73, .82), vec3(1.03, 1.01, .985), smoothstep(.2, .92, lit));
        c = mix(c, mix(haze * 1.04, cl, .35 + .65 * far), w * .93);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  const s = new THREE.Scene(); s.add(quad);
  renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null);
  quad.geometry.dispose(); quad.material.dispose();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(FAR * 0.9, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2 + 0.06), new THREE.ShaderMaterial({
    uniforms: { map: { value: rt.texture }, haze: { value: HAZE } }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 d; uniform sampler2D map; uniform vec3 haze; void main(){ vec3 n = normalize(d); float a = atan(n.z, n.x) / 6.2831853; a = a < 0. ? a + 1. : a; gl_FragColor = vec4(textureLod(map, vec2(a, sqrt(clamp(asin(clamp(n.y, 0., 1.)) / 1.5707963, 0., 1.))), 0.).rgb, 1.); if (!(gl_FragColor.r + gl_FragColor.g + gl_FragColor.b < 1000.)) gl_FragColor.rgb = haze; /* a value the phone got wrong */\n#include <colorspace_fragment>\n}',
  }));
  dome.renderOrder = -10; dome.frustumCulled = false; dome.userData.rt = rt;
  return dome;
}

// ---------------------------------------------------------------------------
// The sea at height 0: small moving waves, the sky in it, the sun on it (the tour has the same one, film3d.js)
// ---------------------------------------------------------------------------
function sea() {
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, sun: { value: SUN }, haze: { value: HAZE } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; uniform float t; uniform vec3 sun, haze;
      float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float nn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
      float wave(vec2 p){ return nn(p * .06 + vec2(t * .10, t * .05)) * .7 + nn(p * .23 + vec2(-t * .24, t * .18)) * .32 + nn(p * .8 + vec2(t * .6, -t * .5)) * .12; }
      void main(){
        vec3 e = cameraPosition - w; float d = length(e); e /= d; vec2 q = vec2(.35, 0.); float far = 1. / (1. + d * .004);
        float h = wave(w.xz); vec3 n = normalize(vec3((h - wave(w.xz + q)) * .9 * far, 1., (h - wave(w.xz + q.yx)) * .9 * far));
        float fr = .03 + .97 * pow(1. - max(dot(n, e), 0.), 5.); vec3 r = reflect(-e, n);
        vec3 sky = mix(haze * .96, vec3(.20, .42, .74), pow(clamp(r.y, 0., 1.), .55)), deep = mix(vec3(.012, .115, .17), vec3(.02, .22, .26), clamp(h * .7, 0., 1.));
        vec3 c = mix(deep, sky, clamp(fr, 0., 1.) * .8); c += vec3(1., .93, .78) * pow(max(dot(r, sun), 0.), 320.) * 1.2 * far;
        c = mix(c, haze, 1. - exp(-pow(d * .000085, 1.35))); gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.CircleGeometry(FAR * 0.88, 64).rotateX(-Math.PI / 2), m); o.frustumCulled = false; return o;
}

// ---------------------------------------------------------------------------
// What stops a walker: outlines in a grid, each a convex shape seen from `m` metres outside
// ---------------------------------------------------------------------------
function walls(solid, bounds, m = 0.45) {
  const cells = new Map(), G = 16;
  for (const p of solid) {
    const cu = p.reduce((s, q) => s + q[0], 0) / p.length, cv = p.reduce((s, q) => s + q[1], 0) / p.length;
    const sides = p.map((a, i) => { const b = p[(i + 1) % p.length]; let n = [b[1] - a[1], a[0] - b[0]]; const l = Math.hypot(...n); if (l < 1e-6) return null; n = [n[0] / l, n[1] / l]; if ((cu - a[0]) * n[0] + (cv - a[1]) * n[1] > 0) n = [-n[0], -n[1]]; return [n[0], n[1], a[0] * n[0] + a[1] * n[1] + m]; }).filter(Boolean);
    if (sides.length < 3) continue;
    const us = p.map((q) => q[0]), vs = p.map((q) => q[1]);
    for (let i = Math.floor((Math.min(...us) - m) / G); i <= Math.floor((Math.max(...us) + m) / G); i++) for (let j = Math.floor((Math.min(...vs) - m) / G); j <= Math.floor((Math.max(...vs) + m) / G); j++) { const k = `${i}/${j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(sides); }
  }
  const free = (u, v) => u > bounds[0] && v > bounds[1] && u < bounds[2] && v < bounds[3] && !(cells.get(`${Math.floor(u / G)}/${Math.floor(v / G)}`)?.some((s) => s.every(([a, b, c]) => a * u + b * v < c)));
  // The farthest free point on the way from a to b.
  const march = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.2)); let last = a; for (let i = 1; i <= n; i++) { const p = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]; if (!free(...p)) break; last = p; } return last; };
  // The nearest free point to a wish (someone tapped a roof).
  const near = (u, v) => { for (let r = 0; r < 90; r += 1) for (let i = 0; i < Math.max(1, r * 4); i++) { const a = (i / Math.max(1, r * 4)) * Math.PI * 2, p = [u + Math.cos(a) * r, v + Math.sin(a) * r]; if (free(...p)) return p; } return [u, v]; };
  return { free, march, near };
}

// ---------------------------------------------------------------------------
// The walk
//   place: the entry of the map's list ({ type, center, brg }); rail: its station, if it has one
//   start: [u, v, direction] or null; labels: words for the buttons drawn here
// ---------------------------------------------------------------------------
export async function openWalk(host, { place, rail = null, start = null, phone = false, reducedMotion = false }) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio || 1, phone ? 2 : 1.75);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // --- the same place, built for a walk ---
  const f = frame(place.center);
  const [wide] = await Promise.all([wideHeights(place.center, FAR * 0.8), f.heights(1000)]);
  const h0 = place.seaLevel ? 0 : f.height([0, 0]) ?? 0, ground = (en) => (f.height(en) ?? h0) - h0; // by the sea, 0 is the water
  const pads = [];
  const stub = (F) => { const s = new Map(); return { terrain: { exaggeration: 1 }, getSource: (id) => s.get(id), addSource: (id, d) => { s.set(id, d); if (d.data) pads.push([F, d.data]); }, addLayer() {}, getLayer() {}, removeLayer() {}, removeSource() {}, triggerRepaint() {}, getZoom: () => 18 }; };
  const site = await BUILDERS[place.type](place, { ...f, lat: place.center[1], map: stub(f), walk: true, stroll: true, reducedMotion, ground, heights: f.heights, scale: () => 1 });
  const S = site.place, scene = site.scene, [u0, v0, u1, v1] = S.ground0.bounds;
  scene.add(skyLight());
  const inPlace = ([e, n]) => [e * S.U[0] + n * S.U[1], e * S.V[0] + n * S.V[1]];
  let train = null;
  if (rail) {
    const q = frame(rail.center); await q.heights(400);
    const r0 = q.height([0, 0]) ?? 0, [e, n] = f.toLocal(rail.center);
    train = await BUILDERS.rail(rail, { ...q, lat: rail.center[1], map: stub(q), reducedMotion, ground: (en) => (q.height(en) ?? r0) - r0, scale: () => 1 });
    const g = new THREE.Group(); g.position.set(e, r0 - h0, -n);
    for (const o of [...train.scene.children]) if (!o.isLight) g.add(o);
    g.traverse((o) => { if (o.isMesh && !o.material.transparent) o.castShadow = o.receiveShadow = true; });
    scene.add(g);
  }

  // --- light: the map's own sun, with real shadows around the visitor ---
  const sun = scene.children.find((o) => o.isDirectionalLight), BOX = 58, SM = phone ? 2048 : 3072;
  sun.castShadow = true; sun.shadow.mapSize.set(SM, SM); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.2;
  Object.assign(sun.shadow.camera, { left: -BOX, right: BOX, top: BOX, bottom: -BOX, near: 1, far: 320 });
  scene.add(sun.target);
  scene.children.find((o) => o.isHemisphereLight).groundColor.set(0xb0a48e); // light thrown back up by the ground, seen under roofs
  scene.fog = new THREE.FogExp2(HAZE, 0.00016);
  scene.add(skyDome(renderer));

  // --- ground: one grid, fine inside the place; a whole picture and a sharp patch round the visitor ---
  const paintTo = (c, [a, b, c1, d], view, dark) => {
    const g = c.getContext('2d'), kx = c.width / (c1 - a), ky = c.height / (d - b);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = S.wild ?? '#4d5733'; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(kx, 0, 0, -ky, -a * kx, d * ky); g.save(); S.ground0.draw(g, view); g.restore();
    for (const [F, data] of pads) for (const { properties: p, geometry: q } of data.features) {
      const l = (q.type === 'Polygon' ? q.coordinates[0] : q.coordinates).map((x) => inPlace(f.toLocal(x)));
      g.globalAlpha = p.o; g.beginPath(); l.forEach((x, i) => g[i ? 'lineTo' : 'moveTo'](...x));
      if (q.type === 'Polygon') { g.fillStyle = p.c; g.fill(); } else if (p.k === 'path') { g.strokeStyle = p.c; g.lineWidth = p.w; g.stroke(); }
      g.globalAlpha = 1;
    }
    if (!dark) return;
    const s = document.createElement('canvas'); s.width = c.width >> 1; s.height = c.height >> 1;
    const k = s.getContext('2d'); k.setTransform(kx / 2, 0, 0, -ky / 2, (-a * kx) / 2, (d * ky) / 2); S.ground0.shadows(k);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.42; g.drawImage(s, 0, 0, c.width, c.height); g.globalAlpha = 1; s.width = 1;
  };
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
  const W = document.createElement('canvas'), span = Math.max(u1 - u0, v1 - v0), WP = (phone ? 1536 : 2048) / span;
  W.width = Math.round((u1 - u0) * WP); W.height = Math.round((v1 - v0) * WP); paintTo(W, S.ground0.bounds, null, true);
  const PM = 112, PC = document.createElement('canvas'); PC.width = PC.height = phone ? 1536 : 2048;
  const patchTex = tex(PC), uP = { value: new THREE.Vector3(1e6, 0, PM) }, uB = { value: new THREE.Vector4(u0, v0, u1, v1) }, uW = { value: new THREE.Color(S.wild ?? '#4d5733') };
  const patch = (u, v) => { uP.value.set(u - PM / 2, v - PM / 2, PM); const b = [u - PM / 2, v - PM / 2, u + PM / 2, v + PM / 2]; paintTo(PC, b, b, false); patchTex.needsUpdate = true; };
  const land = new THREE.MeshStandardMaterial({ map: tex(W), roughness: 0.96, metalness: 0 });
  const cut = S.holes?.() ?? { head: '', body: '', uniforms: {} };
  land.customProgramCacheKey = () => 'land' + cut.head; // or a place with pools would be given the program of one without
  land.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uP, uB, uW, uD: { value: patchTex } }, cut.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = uvm;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG; ${cut.head} uniform vec3 uP, uW; uniform vec4 uB; uniform sampler2D uD;
      float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float nn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
      ${cut.body}
      vec4 g0 = texture2D(map, vMapUv); vec2 pq = (vG - uP.xy) / uP.z; vec4 g1 = texture2D(uD, pq);
      vec2 e = min(pq, 1. - pq); float k1 = smoothstep(.0, .06, min(e.x, e.y));
      vec2 o = min(vG - uB.xy, uB.zw - vG); float k0 = smoothstep(0., 14., min(o.x, o.y) + 9. * (nn(vG * .13) - .5));
      float wide = nn(vG * .035) * .6 + nn(vG * .21) * .4; vec3 wild = uW * (.72 + .6 * wide);
      vec3 col = mix(wild, mix(g0.rgb, g1.rgb, k1), k0);
      // Grain that the pictures cannot hold: only close by, so it never shimmers.
      float near = 1. - smoothstep(6., 34., length(vViewPosition)); float gr = nn(vG * 9.) * .5 + nn(vG * 31.) * .3 + nn(vG * 83.) * .2;
      col *= 1. + near * (gr - .5) * .5; diffuseColor.rgb *= col;`);
  };
  {
    const line = (a, b, step) => { const inner = Math.ceil((b - a) / step), l = []; for (const d of [700, 520, 380, 270, 190, 130, 80, 40, 16]) l.push(a - d); for (let i = 0; i <= inner; i++) l.push(a + ((b - a) * i) / inner); for (const d of [16, 40, 80, 130, 190, 270, 380, 520, 700]) l.push(b + d); return l; };
    const step = phone ? 7 : 5, us = line(u0, u1, step), vs = line(v0, v1, step), n = us.length, m = vs.length, P = new Float32Array(n * m * 3), T = new Float32Array(n * m * 2), G = new Float32Array(n * m * 2), ix = [];
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * n + i, u = us[i], v = vs[j]; P.set([u, S.land ? S.land(u, v) : S.ground(u, v), -v], k * 3); T.set([(u - u0) / (u1 - u0), (v - v0) / (v1 - v0)], k * 2); G.set([u, v], k * 2); if (i && j) ix.push(k - n - 1, k - n, k, k - n - 1, k, k - 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('uvm', new THREE.BufferAttribute(G, 2)); g.setIndex(ix); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, land); mesh.receiveShadow = true; mesh.frustumCulled = false; S.root.add(mesh);
  }
  { // The land beyond, out to the horizon: rings that widen, sunk a little where the fine grid lies over them.
    const A = 120, R = [260]; while (R.at(-1) < FAR * 0.78) R.push(R.at(-1) * 1.16); const P = [], C = [], ix = [], c = new THREE.Color(), wild = new THREE.Color(S.wild ?? '#4d5733'), hill = new THREE.Color('#56603c'), sea = new THREE.Color('#3f7d92');
    R.forEach((r, j) => { for (let i = 0; i <= A; i++) { const a = (i / A) * Math.PI * 2, e = Math.cos(a) * r, n = Math.sin(a) * r, h = wide(e, n) ?? h0; const inner = clamp((r - 700) / 500, 0, 1); P.push(e, S.sea && h <= 0.4 ? -40 : (h <= 0 ? 0 : h) - h0 - (1 - inner) * 12 - inner * 1.5, -n); const w = Math.sin(e * 0.004 + Math.sin(n * 0.003) * 2) * Math.cos(n * 0.0047) * 0.12; if (h <= 0.4) c.copy(sea); else c.copy(wild).lerp(hill, clamp((h - h0) / 250, 0, 1)).multiplyScalar(0.95 + w); C.push(c.r, c.g, c.b); if (i && j) { const k = j * (A + 1) + i; ix.push(k - 1, k, k - A - 1, k - 1, k - A - 1, k - A - 2); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); mesh.frustumCulled = false; scene.add(mesh);
  }

  const water = S.sea ? sea() : null; if (water) scene.add(water);

  // --- the visitor ---
  S.visitor = (start ?? S.start ?? [0, 0]).slice(0, 2);
  site.update(site.t0); // the buildings take their height first: the edges of raised floors are walls too (raise() in places3d.js)
  const edge = S.edge ?? [u0 + 5, v0 + 5, u1 - 5, v1 - 5], W0 = walls(S.solid, edge);
  const [su, sv, sa = 0] = start ?? S.start ?? [0, 0, 0], first = W0.near(clamp(su, edge[0] + 1, edge[2] - 1), clamp(sv, edge[1] + 1, edge[3] - 1));
  const me = { u: first[0], v: first[1], yaw: sa, pitch: -0.03 };
  S.visitor = [me.u, me.v];
  const camera = new THREE.PerspectiveCamera(66, 1, 0.12, FAR), toScene = (u, h, v, out = new THREE.Vector3()) => S.root.localToWorld(out.set(u, h, -v));
  S.root.updateMatrixWorld(true);
  const lift = (u, v) => S.ground(u, v) + (S.floorAt?.(u, v) ?? 0);

  // Arrows on the ground, along the place's own streets.
  const arrows = [0, 1, 2, 3].map((i) => {
    const s = new THREE.Shape(); s.moveTo(-0.16, -0.34); s.lineTo(0.2, 0); s.lineTo(-0.16, 0.34); s.lineTo(-0.02, 0.34); s.lineTo(0.38, 0); s.lineTo(-0.02, -0.34); s.closePath();
    const g = new THREE.Group(), geo = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
    for (const [c, o, z, y] of [[0x1a1f24, 0.35, 1.16, 0], [0xffffff, 0.94, 1, 0.015]]) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false, fog: false })); m.scale.setScalar(z); m.position.y = y; m.renderOrder = 50 + y * 100; g.add(m); }
    g.rotation.y = (i * Math.PI) / 2; S.root.add(g);
    return { g, dir: [Math.cos((i * Math.PI) / 2), Math.sin((i * Math.PI) / 2)], to: null, geo };
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false })); ring.renderOrder = 60; S.root.add(ring);
  const signpost = () => {
    const d = phone ? 2.7 : 3.1;
    for (const a of arrows) { const to = W0.march([me.u, me.v], [me.u + a.dir[0] * 16, me.v + a.dir[1] * 16]), l = Math.hypot(to[0] - me.u, to[1] - me.v); a.to = l > 5 ? to : null; a.g.visible = !!a.to; const u = me.u + a.dir[0] * d, v = me.v + a.dir[1] * d; a.g.position.set(u, lift(u, v) + 0.07, -v); }
  };
  let shade = [1e9, 0];
  const settle = () => { // after every step: arrows, shadows, and the sharp ground if we are leaving it
    signpost();
    if (Math.hypot(me.u - shade[0], me.v - shade[1]) > 9) {
      shade = [me.u, me.v];
      const p = toScene(me.u, S.ground(me.u, me.v), me.v); sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN, 170); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true;
    }
  };
  let pc = [1e9, 0];
  const sharpen = (u, v) => { if (Math.max(Math.abs(u - pc[0]), Math.abs(v - pc[1])) < 20) return; pc = [u, v]; patch(u, v); };

  // --- moving ---
  let glide = null, turn = null, keys = new Set(), wake = 0;
  const poke = () => { wake = performance.now() + 700; };
  function goTo(u, v, { exact = false } = {}) {
    const a = [me.u, me.v], b = exact ? W0.near(u, v) : W0.march(a, [u, v]), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.4) return false;
    poke(); sharpen(...b);
    if (reducedMotion || exact) { me.u = b[0]; me.v = b[1]; S.visitor = b; glide = null; settle(); return true; }
    glide = { a, b, t0: performance.now(), ms: clamp(500 + L * 75, 700, 3400) };
    for (const x of arrows) x.g.visible = false;
    ring.position.set(b[0], lift(...b) + 0.06, -b[1]);
    return true;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), V = new THREE.Vector3();
  function tap(x, y) {
    const r = canvas.getBoundingClientRect(); ndc.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
    for (const a of arrows) { if (!a.to) continue; V.setFromMatrixPosition(a.g.matrixWorld).project(camera); if (V.z < 1 && Math.hypot(((V.x - ndc.x) * r.width) / 2, ((V.y - ndc.y) * r.height) / 2) < 38) { turn = null; return goTo(...a.to); } }
    ray.setFromCamera(ndc, camera);
    const o = S.root.worldToLocal(ray.ray.origin.clone()), d = S.root.worldToLocal(ray.ray.origin.clone().add(ray.ray.direction)).sub(o), flat = Math.hypot(d.x, d.z);
    // Down to the ground, or REACH metres that way if the finger points at a wall or the sky.
    let t = REACH / Math.max(flat, 1e-3);
    if (d.y < 0) for (let k = 0.5; k < t; k += 0.25) if (o.y + d.y * k <= S.ground(o.x + d.x * k, -(o.z + d.z * k))) { t = k; break; }
    const u = o.x + d.x * t, v = -(o.z + d.z * t);
    return goTo(u, v);
  }

  // --- drawing ---
  let size = '', raf = 0, dead = false, last = performance.now(), odd = 0, slow = [], was = null, settled = false, onTick = null;
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    if (size === `${w}x${h}`) return;
    size = `${w}x${h}`; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 72 : 58; camera.updateProjectionMatrix(); poke();
  }
  function pose() {
    const step = glide || keys.size ? Math.sin(performance.now() / 170) * 0.012 : 0;
    toScene(me.u, lift(me.u, me.v) + EYE + (reducedMotion ? 0 : step), me.v, camera.position);
    const c = Math.cos(me.pitch); V.set(me.u + Math.cos(me.yaw) * c, lift(me.u, me.v) + EYE + Math.sin(me.pitch), -(me.v + Math.sin(me.yaw) * c)); S.root.localToWorld(V);
    V.y += reducedMotion ? 0 : step; camera.lookAt(V);
  }
  const born = performance.now();
  function draw(now = performance.now()) {
    resize(); pose();
    const t = window.__m3dT ?? (now - born) / 1000;
    if (water) water.material.uniforms.t.value = reducedMotion ? 0 : t % 3600;
    site.update(t + site.t0); train?.update(t + train.t0);
    renderer.render(scene, camera);
  }
  function loop(now) {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    if (document.hidden) return (last = now);
    const dt = Math.min(0.1, (now - last) / 1000);
    if (glide) {
      const k = (now - glide.t0) / glide.ms, e = smooth(k); me.u = glide.a[0] + (glide.b[0] - glide.a[0]) * e; me.v = glide.a[1] + (glide.b[1] - glide.a[1]) * e; ring.material.opacity = 0.85 * (1 - e);
      if (k >= 1) { glide = null; ring.material.opacity = 0; }
      S.visitor = [me.u, me.v]; settle(); if (glide) for (const x of arrows) x.g.visible = false; poke();
    } else if (keys.size) {
      const spin = (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0), go = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0); me.yaw += spin * dt * 1.7;
      if (go) { const D = go * dt * 4.6, a = [me.u, me.v], du = Math.cos(me.yaw) * D, dv = Math.sin(me.yaw) * D; const p = [[du, dv], [du, 0], [0, dv]].map(([x, y]) => [a[0] + x, a[1] + y]).find((q) => W0.free(...q)); if (p) { [me.u, me.v] = p; S.visitor = p; sharpen(me.u, me.v); settle(); } }
      poke();
    }
    if (turn) { const d = ((turn.yaw - me.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; me.yaw += d * Math.min(1, dt * 5); if (Math.abs(d) < 0.01) turn = null; poke(); }
    // Looking around gets every picture; standing still every second one is enough on a phone, and with nothing
    // moving (reduced motion) one now and then.
    odd = (odd + 1) % 60;
    const busy = now < wake;
    if (!busy && (reducedMotion ? odd % 30 : phone ? odd % 2 : 0)) return;
    // Slow device: fewer pixels, in steps, but only if that makes it faster. Where the processor is the brake,
    // a blurry picture gains nothing, so the sharp one comes back and stays.
    if (busy && now - born > 6500) { // by then the map underneath rests
      slow.push(now - last);
      if (slow.length > 45 && !settled) {
        const m = slow.sort((a, b) => a - b)[22], sharp = (z) => { ratio = z; renderer.setPixelRatio(z); size = ''; };
        slow = [];
        if (was && m > was.m * 0.88) { sharp(was.ratio); settled = true; } else if (m > 30 && ratio > 1) { was = { m, ratio }; sharp(Math.max(1, ratio * 0.75)); } else was = null;
      }
    }
    last = now;
    draw(now); onTick?.(me);
  }

  // --- hands ---
  let down = null;
  const on = (t, e, fn, o) => { t.addEventListener(e, fn, o); return () => t.removeEventListener(e, fn, o); };
  const off = [
    on(canvas, 'pointerdown', (e) => { if (down) return; canvas.setPointerCapture?.(e.pointerId); down = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), far: false }; turn = null; poke(); }),
    on(canvas, 'pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      if (!down.far && Math.hypot(e.clientX - down.sx, e.clientY - down.sy) > 7) down.far = true;
      if (down.far) { const k = ((camera.fov * Math.PI) / 180 / (host.clientHeight || 1)) * 1.15; me.yaw += (e.clientX - down.x) * k; me.pitch = clamp(me.pitch + (e.clientY - down.y) * k, -1.2, 1.2); poke(); }
      down.x = e.clientX; down.y = e.clientY;
    }),
    on(canvas, 'pointerup', (e) => { if (!down || e.pointerId !== down.id) return; const d = down; down = null; if (!d.far && performance.now() - d.t < 600) tap(e.clientX, e.clientY); }),
    on(canvas, 'pointercancel', () => { down = null; }),
    on(window, 'blur', () => keys.clear()),
    ...['keydown', 'keyup'].map((k) => on(window, k, (e) => {
      const c = { ArrowUp: 'f', w: 'f', W: 'f', ArrowDown: 'b', s: 'b', S: 'b', ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r' }[e.key];
      if (!c || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation(); turn = null;
      if (k === 'keyup') return keys.delete(c);
      if (glide) glide = null;
      if (reducedMotion) { if (e.repeat) return; if (c === 'l' || c === 'r') me.yaw += (c === 'l' ? 1 : -1) * (Math.PI / 6); else { const D = c === 'f' ? 6 : -6; goTo(me.u + Math.cos(me.yaw) * D, me.v + Math.sin(me.yaw) * D); } return poke(); }
      keys.add(c); poke();
    }, true)),
  ];
  canvas.style.touchAction = 'none';
  host.prepend(canvas);
  sharpen(me.u, me.v); settle(); draw();
  HOLD.on = true; // the map under this canvas rests
  raf = requestAnimationFrame(loop);

  return {
    canvas, me, bounds: S.ground0.bounds, whole: W, goTo, draw, scene, S, renderer,
    onTick: (fn) => (onTick = fn),
    turnTo: (yaw) => { turn = { yaw }; },
    get lost() { return renderer.getContext().isContextLost(); },
    dispose() {
      dead = true; cancelAnimationFrame(raf); for (const x of off) x();
      HOLD.on = false;
      // Shapes and materials shared with the map only drop this canvas's copy; the map puts its own back by itself.
      const seen = new Set();
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        o.geometry?.dispose(); o.userData.rt?.dispose(); o.shadow?.dispose?.();
        for (const m of [o.material].flat()) if (m && !seen.has(m)) { seen.add(m); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) m[k]?.dispose(); m.dispose(); }
      });
      for (const k of Object.values(cut.uniforms)) if (k.value?.isTexture) k.value.dispose();
      patchTex.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); W.width = PC.width = 1;
    },
  };
}
