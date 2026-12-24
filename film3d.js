// The 3D of the tour (tour.js): places of the plan filmed by a flying camera, on one canvas of its own over the map.
// tour.js imports this file only when a tour starts.
//
// A stage is one place, built as for the street walk (walk3d.js): same daylight, sky, shadows and land to the horizon.
// Nothing here comes from the satellite photo. Stages: 'country' (a relief model with the network on it), 'bridge'
// (route 41, cap3d.js), 'tunnel' (tunnel3d.js) and the places of the map's list (MODEL_PLACES in app.js; 'port' is its 'ship').
// prepare(key) builds one, draw(shot, t) films it, free(key) gives its memory back. tour.js keeps two at most.
//
// A shot's camera is a list of keys [when 0..1, eye u, v, h, target u, v, h, lens]: metres in the place's own frame,
// heights above the ground at that point; the lens is the upright angle in degrees at the shape the shot was made for
// (REF). Other screen shapes crop it, exactly as `object-fit: cover` crops the still picture of the same shot.
import * as THREE from 'three';
import { BUILDERS, HOLD, SUN, frame, skyLight } from './models3d.js?v=20261224a';
import { wideHeights, skyDome, HAZE } from './walk3d.js?v=20261224a';
import { GROW } from './places3d.js?v=20261224a';

export const REF = { tall: 0.64, wide: 1.6 }; // width / height of the pictures in assets/tour
const FAR = 16000, DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const breathe = () => new Promise((ok) => setTimeout(ok));

// ---------------------------------------------------------------------------
// The country around the places that have none of their own: where trees may not stand, fields, colours
// ---------------------------------------------------------------------------
const nearLine = (pts, d) => (e, n) => pts.some((a, i) => { const b = pts[i + 1]; if (!b) return Math.hypot(e - a[0], n - a[1]) < d; const x = b[0] - a[0], y = b[1] - a[1], t = clamp(((e - a[0]) * x + (n - a[1]) * y) / (x * x + y * y || 1), 0, 1); return Math.hypot(e - a[0] - x * t, n - a[1] - y * t) < d; });
const SOIL = [['#7d8a3c', '#4d5c25'], ['#9a8f4a', '#6f6430'], ['#5f7a35', '#3f5522'], ['#8b7a45', '#665630']];
const plots = (n, R, bad, seed = 3) => { const r = GROW.dice(seed), o = []; for (let i = 0; i < n; i++) { const x = r.in(-R, R), y = r.in(-R, R), k = r.pick(SOIL); if (!bad(x, y)) o.push([x, y, r.in(60, 130), r.in(40, 90), 0.35 + (r() > 0.5 ? Math.PI / 2 : 0), ...k]); } return o; };
const DRESS = {
  wind: () => ({ R: 720, trees: 5200, fields: plots(70, 700, () => false), avoid: (e, n) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => Math.hypot(e - i * 420 - 20, n - j * 420 - (i % 2 ? 210 : 0)) < 60)) }),
  solar: () => ({ R: 420, trees: 1500, dry: true, wild: '#8a7f57', avoid: (e, n) => Math.hypot(e, n) < 165 }),
  bridge: ({ line }) => { const l = line.filter((_, i) => i % 6 === 0), clear = nearLine(l, 24), ends = nearLine([line[0]], 60), ends2 = nearLine([line.at(-1)], 60); return { R: 560, trees: 9000, fields: plots(14, 800, nearLine(l, 160)), avoid: (e, n) => clear(e, n) || ends(e, n) || ends2(e, n) }; },
};

// ---------------------------------------------------------------------------
// The film
// ---------------------------------------------------------------------------
// `list`: the places of the map ({ type, center, brg, ... }); `country`: what is drawn on the relief model, see tour.js
export async function openFilm(host, { list, country, phone = false, tunnelKm = 3 }) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio || 1, phone ? 2 : 1.75);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), SM = phone ? 2048 : 4096;
  const dome = skyDome(renderer), camera = new THREE.PerspectiveCamera(45, 1, 0.3, FAR), V = new THREE.Vector3();
  const small = new THREE.WebGLRenderTarget(32, 32), stages = new Map(), kept = new Set(); // kept: materials shared by several places
  let size = '', dead = false;
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };

  // --- one place of the map ----------------------------------------------------------------------------------------
  async function placeStage(key, { patches = [], place, rail = null, bridge = null, extra = [] }) {
    const f = frame(place.center), pads = extra.map((d) => [f, d]), D = DRESS[key]?.({ line: bridge?.line }), port = key === 'port'; // the whole port, by the sea: heights count from the water, as in the walk
    const [wide] = await Promise.all([wideHeights(place.center, FAR * 0.8), f.heights(1000)]);
    const h0 = port ? 0 : f.height([0, 0]) ?? 0, ground = (en) => (f.height(en) ?? h0) - h0;
    const stub = (F) => { const s = new Map(); return { terrain: { exaggeration: 1 }, getSource: (id) => s.get(id), addSource: (id, d) => { s.set(id, d); if (d.data) pads.push([F, d.data]); }, addLayer() {}, getLayer() {}, removeLayer() {}, removeSource() {}, triggerRepaint() {}, getZoom: () => 18 }; };
    const site = bridge ? { scene: new THREE.Scene(), t0: 0, update() {} }
      : await BUILDERS[place.type](place, { ...f, lat: place.center[1], map: stub(f), walk: true, stroll: port, reducedMotion: false, ground, heights: f.heights, inFrame: async (fn) => fn(renderer), scale: () => 1 });
    if (bridge) { const sun = new THREE.DirectionalLight(0xfff4e0, 2.8); site.scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x7a6a50, 1.35), sun); }
    const scene = site.scene, S = site.place ?? (await plain(D, site, ground));
    const [u0, v0, u1, v1] = S.ground0.bounds, wild = S.wild ?? '#4d5733';
    S.visitor = [1e6, 1e6]; // nobody walks here: cars and people carry on
    scene.add(skyLight());
    const inPlace = ([e, n]) => [e * S.U[0] + n * S.U[1], e * S.V[0] + n * S.V[1]];
    let train = null;
    if (rail) {
      const q = frame(rail.center); await q.heights(400);
      const r0 = q.height([0, 0]) ?? 0, [e, n] = f.toLocal(rail.center);
      train = await BUILDERS.rail(rail, { ...q, lat: rail.center[1], map: stub(q), reducedMotion: false, ground: (en) => (q.height(en) ?? r0) - r0, scale: () => 1 });
      const g = new THREE.Group(); g.position.set(e, r0 - h0, -n);
      for (const o of [...train.scene.children]) if (!o.isLight) g.add(o);
      g.traverse((o) => { if (o.isMesh && !o.material.transparent) o.castShadow = o.receiveShadow = true; });
      scene.add(g);
    }
    await breathe();

    // --- light ---
    const sun = scene.children.find((o) => o.isDirectionalLight);
    sun.castShadow = true; sun.shadow.mapSize.set(SM, SM); sun.shadow.bias = -0.0004; sun.shadow.radius = 2;
    scene.add(sun.target);
    scene.children.find((o) => o.isHemisphereLight).groundColor.set(0xb0a48e);
    scene.fog = new THREE.FogExp2(HAZE, 0.00016);
    let lit = '';
    const light = ([u, v, box]) => { // the square around (u, v) that has real shadows
      const k = `${u},${v},${box}`; if (k === lit) return; lit = k;
      const c = sun.shadow.camera; Object.assign(c, { left: -box, right: box, top: box, bottom: -box, near: 1, far: box * 3 + 700 }); c.updateProjectionMatrix();
      sun.shadow.normalBias = 0.05 + (box / SM) * 1.2; at(u, 0, v, sun.target.position); sun.position.copy(sun.target.position).addScaledVector(SUN, box * 1.5 + 340); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true;
    };

    // --- ground: one grid, a picture of the whole place, and up to two sharp ones where the camera comes close ---
    const paint = (c, [a, b, c1, d], view, dark) => {
      const g = c.getContext('2d'), kx = c.width / (c1 - a), ky = c.height / (d - b);
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = wild; g.fillRect(0, 0, c.width, c.height);
      const inFrame = (q, z = 1) => q.setTransform(kx * z, 0, 0, -ky * z, -a * kx * z, d * ky * z);
      inFrame(g); g.save(); S.ground0.draw(g, view); g.restore();
      const half = () => { const s = document.createElement('canvas'); s.width = c.width >> 1; s.height = c.height >> 1; const k = s.getContext('2d'); inFrame(k, 0.5); return [s, k]; };
      const lay = (s, o) => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = o; g.drawImage(s, 0, 0, c.width, c.height); g.globalAlpha = 1; inFrame(g); s.width = 1; };
      const ring = (q, l) => { q.beginPath(); l.map((x) => inPlace(f.toLocal(x))).forEach((x, i) => q[i ? 'lineTo' : 'moveTo'](...x)); };
      const [shade, sk] = half(); let any = false;
      for (const [, data] of pads) for (const { properties: p, geometry: q } of data.features) {
        const l = q.type === 'Polygon' ? q.coordinates[0] : q.coordinates;
        if (p.k === 'shade') { ring(sk, l); sk.fillStyle = '#060a12'; sk.fill(); any = true; continue; }
        if (p.k === 'shadow') continue; // the real ones are drawn
        g.globalAlpha = p.o ?? (p.k === 'earth' ? 0.32 : 0.96); ring(g, l);
        if (q.type === 'Polygon') { g.fillStyle = p.c ?? '#a58560'; g.fill(); } else { g.strokeStyle = p.c; g.lineWidth = p.w; g.stroke(); }
        g.globalAlpha = 1;
      }
      if (any) lay(shade, 0.42);
      if (dark) { const [s, k] = half(); S.ground0.shadows(k); lay(s, 0.42); }
    };
    const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
    const span = Math.max(u1 - u0, v1 - v0), WP = (phone ? 2048 : 3072) / span, W = canvasOf((u1 - u0) * WP, (v1 - v0) * WP), shut = [W];
    const made = [];
    {
      paint(W, [u0, v0, u1, v1], null, false); await breathe();
      const uP = [0, 1].map((i) => ({ value: patches[i] ? new THREE.Vector3(patches[i][0] - patches[i][2] / 2, patches[i][1] - patches[i][2] / 2, patches[i][2]) : new THREE.Vector3(1e6, 0, 1) })), sharp = [];
      for (let i = 0; i < 2; i++) {
        const P = patches[i], c = canvasOf(P ? (phone ? 1536 : 2048) : 1, P ? (phone ? 1536 : 2048) : 1);
        if (P) { const b = [P[0] - P[2] / 2, P[1] - P[2] / 2, P[0] + P[2] / 2, P[1] + P[2] / 2]; paint(c, b, b, false); await breathe(); }
        shut.push(c); sharp.push({ value: tex(c) }); made.push(sharp[i].value);
      }
      const uB = { value: new THREE.Vector4(u0, v0, u1, v1) }, uW = { value: new THREE.Color(wild) };
      const land = new THREE.MeshStandardMaterial({ map: tex(W), roughness: 0.96, metalness: 0 }); made.push(land, land.map);
      const cut = S.holes?.() ?? { head: '', body: '', uniforms: {} }; for (const x of Object.values(cut.uniforms)) if (x.value?.isTexture) made.push(x.value);
      land.customProgramCacheKey = () => 'land' + cut.head; // or a place with pools would be given the program of one without
      land.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uP0: uP[0], uP1: uP[1], uB, uW, uD0: sharp[0], uD1: sharp[1] }, cut.uniforms);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = uvm;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec2 vG; ${cut.head} uniform vec3 uP0, uP1, uW; uniform vec4 uB; uniform sampler2D uD0, uD1;
          float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          float nn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
          vec3 over(vec3 c, sampler2D t, vec3 p){ vec2 q = (vG - p.xy) / p.z; vec3 s = texture2D(t, q).rgb; vec2 e = min(q, 1. - q); return mix(c, s, smoothstep(.0, .06, min(e.x, e.y))); }`)
          .replace('#include <map_fragment>', `
          ${cut.body}
          vec3 g0 = over(over(texture2D(map, vMapUv).rgb, uD0, uP0), uD1, uP1);
          vec2 o = min(vG - uB.xy, uB.zw - vG); float k0 = smoothstep(0., 14., min(o.x, o.y) + 9. * (nn(vG * .13) - .5));
          float wide = nn(vG * .035) * .6 + nn(vG * .21) * .4; vec3 wild = uW * (.72 + .6 * wide);
          vec3 col = mix(wild, g0, k0);
          float near = 1. - smoothstep(6., 34., length(vViewPosition)); float gr = nn(vG * 9.) * .5 + nn(vG * 31.) * .3 + nn(vG * 83.) * .2;
          col *= 1. + near * (gr - .5) * .5; diffuseColor.rgb *= col;`);
      };
      const line = (a, b, step) => { const n = Math.ceil((b - a) / step), l = [700, 520, 380, 270, 190, 130, 80, 40, 16].map((d) => a - d); for (let i = 0; i <= n; i++) l.push(a + ((b - a) * i) / n); for (const d of [16, 40, 80, 130, 190, 270, 380, 520, 700]) l.push(b + d); return l; };
      const step = (phone ? 7 : 5) * Math.max(1, span / 900), us = line(u0, u1, step), vs = line(v0, v1, step), n = us.length, m = vs.length, P = new Float32Array(n * m * 3), T = new Float32Array(n * m * 2), G = new Float32Array(n * m * 2), ix = [];
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * n + i, u = us[i], v = vs[j]; P.set([u, S.land ? S.land(u, v) : S.ground(u, v), -v], k * 3); T.set([(u - u0) / (u1 - u0), (v - v0) / (v1 - v0)], k * 2); G.set([u, v], k * 2); if (i && j) ix.push(k - n - 1, k - n, k, k - n - 1, k, k - 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('uvm', new THREE.BufferAttribute(G, 2)); g.setIndex(ix); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, land); mesh.receiveShadow = true; mesh.frustumCulled = false; S.root.add(mesh);
      await breathe();
    }
    { // The land beyond, out to the horizon.
      const A = 200, R = [260], end = FAR * 0.78, P = [], C = [], ix = [], c = new THREE.Color(), w0 = new THREE.Color(wild), hill = new THREE.Color('#56603c'), sea = new THREE.Color('#3f7d92'); while (R.at(-1) < end) R.push(R.at(-1) * 1.1);
      R.forEach((r, j) => { for (let i = 0; i <= A; i++) { const a = (i / A) * Math.PI * 2, e = Math.cos(a) * r, n = Math.sin(a) * r, h = wide(e, n) ?? h0, inner = clamp((r - 700) / 500, 0, 1); P.push(e, S.sea && h <= 0.4 ? -40 : (h <= 0 ? 0 : h) - h0 - (1 - inner) * 12 - inner * 1.5, -n); const q = Math.sin(e * 0.004 + Math.sin(n * 0.003) * 2) * Math.cos(n * 0.0047) * 0.12; if (h <= 0.4) c.copy(sea); else c.copy(w0).lerp(hill, clamp((h - h0) / 250, 0, 1)).multiplyScalar(0.95 + q); C.push(c.r, c.g, c.b); if (i && j) { const z = j * (A + 1) + i; ix.push(z - 1, z, z - A - 1, z - 1, z - A - 1, z - A - 2); } } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
      m.onBeforeCompile = (s) => { // woods and clearings, so that far hills are not one flat green
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vF; float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          float nn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
          if (diffuseColor.b < diffuseColor.g * 1.02) { float d = length(vViewPosition), w = nn(vF.xz * .0042) * .55 + nn(vF.xz * .015) * .45, c = nn(vF.xz * .085) * .6 + nn(vF.xz * .21) * .4;
            float wood = smoothstep(.44, .62, w), dots = mix(c, .5, smoothstep(1500., 5200., d)); diffuseColor.rgb *= mix(1.16, .5, wood * smoothstep(.3, .62, dots)) * (.9 + .24 * w); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.05, .8), (1. - wood) * .6); }`);
      };
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); made.push(m);
    }
    const water = S.sea ? ocean() : null; if (water) { scene.add(water); made.push(water.material); }
    S.root.updateMatrixWorld(true);
    const at = (u, h, v, out = new THREE.Vector3()) => S.root.localToWorld(out.set(u, h, -v));
    return {
      scene, S, sky: true, light, height: (u, v) => S.ground(u, v), at, near: 0.3,
      update(t, shot) { site.update((shot.from ?? site.t0) + t); train?.update(train.t0 + (shot.train ?? 0) + t); if (water) water.material.uniforms.t.value = t; },
      after: bridge ? (t, shot) => bridge.draw((shot.from ?? 14) + t, h0) : null,
      done() { S.board?.map.dispose(); S.board?.dispose(); S.drop?.(); for (const x of made) x.dispose(); for (const c of shut) c.width = 1; }, // first the place's own pictures: its boards, the airport's apron
    };
  }
  // The older places have no frame, trees or painted ground of their own: u is east, v north.
  async function plain(D, site, ground) {
    const g = new THREE.Group(), { R } = D, r = GROW.dice(77), trees = [], wild = D.wild ?? '#55632f'; site.scene.add(g);
    site.scene.traverse((o) => { if (o.isMesh) { if (o.material.transparent && o.geometry.type === 'PlaneGeometry') o.visible = false; else o.castShadow = o.receiveShadow = true; } });
    for (let i = 0, n = D.trees * (phone ? 0.42 : 1); i < n; i++) { const a = [r.in(-R, R) * 0.98, r.in(-R, R) * 0.98], q = Math.sin(a[0] * 0.013 + 1.7) * Math.cos(a[1] * 0.017) + Math.sin(a[0] * 0.031 - a[1] * 0.023) * 0.6; if (q >= r.in(-0.6, 0.9) && !D.avoid(...a)) trees.push([a[0], a[1], r.in(0.7, 1.35) * (phone ? 1.15 : 1)]); }
    if (trees.length) { GROW.forest(trees, g, GROW.materials(), true)((u, v) => ground([u, v])); await breathe(); }
    return { U: [1, 0], V: [0, 1], root: g, wild, ground: (u, v) => ground([u, v]), ground0: { bounds: [-R, -R, R, R], shadows() {}, draw(c, view) {
      const q = GROW.dice(5), pal = D.dry ? GROW.DRY : GROW.GRASS; c.fillStyle = wild; c.fillRect(-R, -R, 2 * R, 2 * R);
      for (const [x, y, w, h, a, col, row] of D.fields ?? []) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.globalAlpha = 0.85; c.fillRect(-w / 2, -h / 2, w, h); c.globalAlpha = 0.35; c.fillStyle = row; for (let k = -h / 2 + 1; k < h / 2; k += 3) c.fillRect(-w / 2, k, w, 1.3); c.restore(); }
      GROW.speckle(c, q, -R, -R, R, R, 2600, pal, R / 26); if (!view || !phone) GROW.speckle(c, q, -R, -R, R, R, phone ? 14000 : 42000, pal, 1.9);
    } } };
  }
  // The sea: small moving waves, the sky in it, the sun on it.
  function ocean() {
    const m = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, sun: { value: SUN }, haze: { value: HAZE } },
      vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 w; uniform float t; uniform vec3 sun, haze;
        float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float nn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
        float sea(vec2 p){ return nn(p * .035 + vec2(t * .10, t * .05)) * 1.6 + nn(p * .11 + vec2(-t * .22, t * .16)) * .75 + nn(p * .37 + vec2(t * .5, -t * .4)) * .3; }
        void main(){
          vec3 e = cameraPosition - w; float d = length(e); e /= d; vec2 q = vec2(.6, 0.); float far = 1. / (1. + d * .0025);
          float h = sea(w.xz); vec3 n = normalize(vec3((h - sea(w.xz + q)) * .62 * far, 1., (h - sea(w.xz + q.yx)) * .62 * far));
          float fr = .03 + .97 * pow(1. - max(dot(n, e), 0.), 5.); vec3 r = reflect(-e, n);
          vec3 sky = mix(haze * .96, vec3(.20, .42, .74), pow(clamp(r.y, 0., 1.), .55)), deep = mix(vec3(.012, .115, .17), vec3(.02, .22, .26), clamp(h * .3, 0., 1.));
          vec3 c = mix(deep, sky, clamp(fr, 0., 1.) * .8); c += vec3(1., .93, .78) * pow(max(dot(r, sun), 0.), 320.) * 1.5 * far;
          c = mix(c, haze, 1. - exp(-pow(d * .000085, 1.35))); gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    });
    const g = new THREE.CircleGeometry(FAR * 0.88, 64).rotateX(-Math.PI / 2), o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
  }

  // --- the bridge of route 41: cap3d.js draws it over the stage, as it does over the map ------------------------------
  async function bridgeStage(opts) {
    const [{ addCapCorridor3D }, meta] = await Promise.all([import('./cap3d.js?v=20261224a'), fetch('data/bridge41.json').then((r) => r.json())]);
    let layer = null, base = 0; const data = [], gl = renderer.getContext(), M = new THREE.Matrix4(), P = new THREE.Matrix4();
    const map = {
      terrain: { exaggeration: 1 }, getZoom: () => 17, getCenter: () => ({ lng: meta.origin[0], lat: meta.origin[1] }), getCanvas: () => canvas, triggerRepaint() {}, on() {}, off() {}, getSource() {}, getLayer() {}, getPaintProperty() {}, setPaintProperty() {},
      addSource: (id, d) => { if (id === 'bridge41-ground') data.push(d.data); }, addLayer: (l) => { if (l.type === 'custom') layer = l; },
      transform: { getMatrixForModel: () => M.makeTranslation(0, -base, 0).toArray() },
    };
    const api = addCapCorridor3D(map, { route41: country.route41, phone });
    await api.load(); if (api.state !== 'ready') throw new Error('bridge not loaded');
    await api.loadTrain(); if (!api.trainReady) throw new Error('train not loaded');
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); // as a new renderer expects to find them
    layer.onAdd(map, gl); renderer.resetState();
    const st = await placeStage('bridge', { ...opts, place: { type: 'bridge', center: meta.origin }, bridge: {
      line: meta.line.filter((_, i) => i * meta.lineStep > meta.at.mouthA && i * meta.lineStep < meta.at.mouthB),
      draw(t, h0) { // its clock is ours: window.__m3dT is the one it already listens to
        base = h0; const was = window.__m3dT; window.__m3dT = t;
        layer.render(gl, { defaultProjectionData: { mainMatrix: P.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).toArray() } });
        window.__m3dT = was; renderer.resetState();
      },
    }, extra: data });
    return st;
  }

  // --- the country: a relief model with the network on it ---------------------------------------------------------------
  async function countryStage() {
    const BOX = [-75.0, 17.75, -71.2, 20.35], LAT = 19, UP = 5.5; // the frame of assets/tour/country-*.webp; heights drawn 5.5 times taller
    const my = (lat) => { const s = Math.sin(lat * DEG); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); }, K = (40075.017 * Math.cos(LAT * DEG)); // kilometres
    const cx = (BOX[0] + BOX[2]) / 2 / 360, X = (lng) => (lng / 360 - cx) * K, Z = (lat) => (my(lat) - my(LAT)) * K;
    const load = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; };
    const [pic, hp] = await Promise.all([load(`assets/tour/country-${phone ? 1440 : 2560}.webp?v=1`), load('assets/tour/country-h.png?v=1'), document.fonts?.load('700 40px Archivo').catch(() => {})]);
    const hc = document.createElement('canvas'); hc.width = hp.width; hc.height = hp.height; const hg = hc.getContext('2d', { willReadFrequently: true }); hg.drawImage(hp, 0, 0); const hd = hg.getImageData(0, 0, hp.width, hp.height).data;
    const x0 = X(BOX[0]), x1 = X(BOX[2]), z0 = Z(BOX[3]), z1 = Z(BOX[1]), W = hp.width, H = hp.height, q = (i, j) => hd[(clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)) * 4];
    const high = (x, z) => { const a = ((x - x0) / (x1 - x0)) * W - 0.5, b = ((z - z0) / (z1 - z0)) * H - 0.5, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return (((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v) / 255) * 2.8 * UP; };
    const scene = new THREE.Scene(), made = [], mist = new THREE.Color(0xb9d3df);
    scene.background = mist;
    const map = new THREE.Texture(pic); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = aniso; map.needsUpdate = true; made.push(map);
    const nx = phone ? 300 : 440, nz = Math.round((nx * (z1 - z0)) / (x1 - x0)), g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2), pos = g.attributes.position; g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    for (let i = 0; i < pos.count; i++) pos.setY(i, high(pos.getX(i), pos.getZ(i)));
    // The light is in the picture already. Towards its edges the land goes into the sea's haze.
    const relief = new THREE.ShaderMaterial({ uniforms: { map: { value: map }, mist: { value: mist }, deep: { value: new THREE.Color('#134766') }, far: { value: new THREE.Vector2(330, 900) } },
      vertexShader: 'varying vec2 q; varying float d; void main(){ q = uv; vec4 p = modelViewMatrix * vec4(position, 1.); d = -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 q; varying float d; uniform sampler2D map; uniform vec3 mist, deep; uniform vec2 far;
        void main(){ vec3 c = texture2D(map, q).rgb; vec2 e = min(q, 1. - q); c = mix(deep, c, smoothstep(0., .07, min(e.x, e.y))); gl_FragColor = vec4(mix(c, mist, smoothstep(far.x, far.y, d)), 1.);
        #include <colorspace_fragment>
        }` });
    const model = new THREE.Mesh(g, relief); model.frustumCulled = false; scene.add(model); made.push(relief);
    const seaM = new THREE.ShaderMaterial({ uniforms: relief.uniforms, vertexShader: 'varying float d; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); d = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float d; uniform vec3 mist, deep; uniform vec2 far; void main(){ gl_FragColor = vec4(mix(deep, mist, smoothstep(far.x, far.y, d)), 1.);\n#include <colorspace_fragment>\n}' });
    const sea = new THREE.Mesh(new THREE.CircleGeometry(3000, 48).rotateX(-Math.PI / 2), seaM); sea.position.y = -0.4; scene.add(sea); made.push(seaM);

    // Lines as ribbons of a fixed width on the screen. `when` 0..1: the moment each point is reached.
    const px = { value: new THREE.Vector2(1, 1) };
    const ribbons = (list, { width, order = 1, dots = 0, dash = 0 }) => {
      const P = [], T = [], Q = [], C = [], ix = [], c = new THREE.Color();
      for (const { pts, color, wide = 1 } of list) {
        c.set(color); const b = P.length / 3; let km = 0;
        pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], n = pts[Math.min(pts.length - 1, i + 1)]; if (i) km += Math.hypot(p[0] - a[0], p[2] - a[2]); for (const s of [-1, 1]) { P.push(p[0], p[1], p[2]); T.push(n[0] - a[0], n[1] - a[1], n[2] - a[2]); Q.push(s * wide, p[3], km); C.push(c.r, c.g, c.b); } if (i) { const k = b + i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
      }
      const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', P], ['tan', T], ['info', Q], ['color', C]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(ix);
      const u = { px, w: { value: width }, now: { value: 0 }, o: { value: 1 }, clock: { value: 0 }, pulse: { value: 0 }, dash: { value: dash } };
      const make = (extra, dark) => { const m = new THREE.ShaderMaterial({ uniforms: { ...u, extra: { value: extra }, dark: { value: dark } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `attribute vec3 tan, info, color; uniform vec2 px; uniform float w, extra; varying vec3 vC, vI; varying float side;
          void main(){ vC = color; vI = info; side = sign(info.x); vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.), b = projectionMatrix * modelViewMatrix * vec4(position + normalize(tan) * .5, 1.);
            vec2 d = (b.xy / b.w - a.xy / a.w) * px; d = length(d) > 1e-6 ? normalize(d) : vec2(1., 0.); a.xy += vec2(-d.y, d.x) * (w * abs(info.x) + extra) / px * info.x / abs(info.x) * a.w; gl_Position = a; }`,
        fragmentShader: `varying vec3 vC, vI; varying float side; uniform float now, o, clock, pulse, dash, dark, w, extra;
          void main(){ if (vI.y > now) discard; if (dash > 0. && fract(vI.z / dash) > .56) discard; float e = 1. - smoothstep(.55, 1., abs(side)); if (dark > .5) { gl_FragColor = vec4(.03, .07, .1, .5 * o * e); return; }
            float head = exp(-(now - vI.y) * 46.) * step(now, .999); float run = pulse * smoothstep(.955, 1., fract(vI.z / 46. - clock * .16));
            gl_FragColor = vec4(mix(vC, vec3(1.), clamp(head * .85 + run, 0., 1.)), o * smoothstep(1., .72, abs(side)));
            #include <colorspace_fragment>
          }` }); made.push(m); return m; };
      if (!dash) { const s = new THREE.Mesh(g, make(1.6, 1)); s.frustumCulled = false; s.renderOrder = order; scene.add(s); }
      const m = new THREE.Mesh(g, make(0, 0)); m.frustumCulled = false; m.renderOrder = order + 1; scene.add(m);
      return u;
    };
    // A line on the relief, with a point every 2 km or closer.
    const lay = (coords, lift = 0.5) => { const out = []; coords.forEach(([lng, lat], i) => { const b = [X(lng), Z(lat)]; if (i) { const a = [X(coords[i - 1][0]), Z(coords[i - 1][1])], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2); for (let k = 1; k < n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; out.push([x, high(x, z) + lift, z, 0]); } } out.push([b[0], high(...b) + lift, b[1], 0]); }); return out; };
    // The network grows out of the capital: a line starts when the drawing reaches one of its ends.
    const home = [X(country.trip.a.at[0]), Z(country.trip.a.at[1])], todo = country.routes.map((r) => ({ ...r, pts: lay(r.coords) })), done = [[home[0], 0, home[1], 0]], drawn = [];
    const gap = (p, l) => { let b = [1e9, 0]; for (const s of l) { const d = Math.hypot(p[0] - s[0], p[2] - s[2]); if (d + s[3] * 0.2 < b[0]) b = [d + s[3] * 0.2, d, s[3]]; } return b; };
    while (todo.length) {
      let best = null; for (const r of todo) for (const back of [false, true]) { const [, d, at] = gap(back ? r.pts.at(-1) : r.pts[0], done), s = at + d * 1.5; if (!best || s < best.s) best = { r, back, s }; }
      const { r, back, s } = best; if (back) r.pts.reverse(); let km = s; r.pts.forEach((p, i) => { if (i) { const a = r.pts[i - 1]; km += Math.hypot(p[0] - a[0], p[2] - a[2]); } p[3] = km; });
      done.push(...r.pts.filter((_, i) => i % 3 === 0 || i === r.pts.length - 1)); drawn.push(r); todo.splice(todo.indexOf(r), 1);
    }
    const last = Math.max(...drawn.map((r) => r.pts.at(-1)[3])); for (const r of drawn) for (const p of r.pts) p[3] = Math.min(1, Math.pow(p[3] / last, 0.9)); // a little quicker at the end
    const wpx = phone ? 1.7 : 2.3, one = (list) => list.map((l, i) => { const pts = lay(l.coords); pts.forEach((p, k) => (p[3] = (i / list.length) * 0.5 + (k / (pts.length - 1)) * 0.5)); return { ...l, pts }; });
    const net = ribbons(drawn, { width: wpx, order: 3 }), rings = ribbons(one(country.rings), { width: wpx * 1.15, order: 7 }), links = ribbons(one(country.links), { width: wpx * 1.25, order: 7, dash: 2.6 });
    // Today's trip: a dotted arc in the air, not a road.
    const [A, B] = [country.trip.a.at, country.trip.b.at].map(([a, b]) => [X(a), Z(b)]), arc = Array.from({ length: 90 }, (_, i) => { const k = i / 89, x = A[0] + (B[0] - A[0]) * k, z = A[1] + (B[1] - A[1]) * k; return [x, high(x, z) * 0.35 + 3 + Math.sin(k * Math.PI) * 26, z, k]; });
    const trip = ribbons([{ pts: arc, color: '#ffffff' }], { width: phone ? 1.5 : 2, order: 9, dash: 4 });

    // Round marks and names that keep their size on the screen.
    const sprite = (w, h, draw, order) => { const c = document.createElement('canvas'), z = 3; c.width = w * z; c.height = h * z; const k = c.getContext('2d'); k.scale(z, z); draw(k); const t = tex(c), m = new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false }), s = new THREE.Sprite(m); s.userData = { w, h }; s.renderOrder = order; scene.add(s); made.push(t, m); return s; };
    const dot = (r, fill, edge, order = 12) => sprite(r * 2 + 6, r * 2 + 6, (k) => { k.beginPath(); k.arc(r + 3, r + 3, r, 0, 7); k.fillStyle = edge; k.fill(); k.beginPath(); k.arc(r + 3, r + 3, r * 0.62, 0, 7); k.fillStyle = fill; k.fill(); }, order);
    const put = (s, [lng, lat], lift = 0.6) => { const x = X(lng), z = Z(lat); s.position.set(x, high(x, z) + lift, z); return s; };
    const font = (n) => `700 ${n}px Archivo, 'Helvetica Neue', Arial, sans-serif`, FS = phone ? 15 : 18, probe = document.createElement('canvas').getContext('2d');
    const name = (text, at, side = 0) => { probe.font = font(FS); const w = Math.ceil(probe.measureText(text).width) + 20, h = FS + 13; const s = put(sprite(w, h, (k) => { k.beginPath(); k.roundRect(0.5, 0.5, w - 1, h - 1, h / 2); k.fillStyle = 'rgba(12,18,24,0.86)'; k.fill(); k.font = font(FS); k.fillStyle = '#fff'; k.textBaseline = 'middle'; k.textAlign = 'center'; k.fillText(text, w / 2, h / 2 + 1); }, 14), at); s.center.set(side < 0 ? 1 + 12 / w : side > 0 ? -12 / w : 0.5, side ? 0.5 : -0.55); return s; };
    const marks = { a: put(dot(8, '#d6001c', '#fff'), country.trip.a.at), b: put(dot(8, '#d6001c', '#fff'), country.trip.b.at), car: dot(7, '#fff', '#14171c', 15), train: dot(8, '#d6001c', '#fff', 15) };
    const stops = country.stations.map((s) => { const m = put(dot(phone ? 3.4 : 4.4, '#ffffff', '#14171c', 10), s); const [, d, w] = gap([m.position.x, 0, m.position.z], drawn.flatMap((r) => r.pts)); m.userData.when = d < 6 ? w : 0.9; return m; });
    const names = { trip: [name(country.trip.a.name, country.trip.a.at, country.trip.a.side), name(country.trip.b.name, country.trip.b.at, country.trip.b.side)], islands: country.islands.map((i) => name(i.name, i.at, i.side)) };
    const path = drawn.filter((r) => country.trip.ids.includes(r.id)).sort((a, b) => country.trip.ids.indexOf(a.id) - country.trip.ids.indexOf(b.id)).flatMap((r) => r.pts);
    const along = (l, k) => { const i = clamp(k, 0, 1) * (l.length - 1), a = Math.min(l.length - 2, Math.floor(i)), u = i - a; return [0, 1, 2].map((n) => l[a][n] + (l[a + 1][n] - l[a][n]) * u); };
    return {
      scene, sky: false, near: 2, light: null, height: () => 0, at: (u, h, v, out = new THREE.Vector3()) => out.set(u, h, -v),
      // A shot says how each thing goes: [value at the start, value at the end, from second, to second]
      update(t, shot) {
        const v = (k, z = 0) => { const a = shot.show?.[k]; return a == null ? z : typeof a === 'number' ? a : a[0] + (a[1] - a[0]) * clamp((t - (a[2] ?? 0)) / ((a[3] ?? 1) - (a[2] ?? 0)), 0, 1); };
        { const d = camera.position.length(); relief.uniforms.far.value.set(d + 90, d + 620); }
        net.now.value = v('net'); net.clock.value = t; net.pulse.value = v('pulse'); net.o.value = v('netO', 1);
        rings.now.value = v('rings'); links.now.value = v('links'); trip.now.value = v('arc'); trip.o.value = v('arcO', 1);
        const op = (s, o) => { s.visible = o > 0.01; s.material.opacity = o; };
        for (const k of ['a', 'b']) op(marks[k], v('ends')); names.trip.forEach((s) => op(s, shot.bare ? 0 : v('names'))); names.islands.forEach((s) => op(s, shot.bare ? 0 : v('islands')));
        op(marks.car, v('arc') > 0 ? v('arcO', 1) : 0); marks.car.position.set(...along(arc, v('arc')));
        const w = v('train'); op(marks.train, w > 0 && w < 1 ? 1 : 0); marks.train.position.set(...along(path, w));
        for (const s of stops) op(s, clamp((net.now.value - s.userData.when) * 30, 0, 1) * v('stops', 1));
        const [w0, h0] = size.split('x').map(Number); px.value.set(w0 / 2, h0 / 2);
        const z = (2 * Math.tan((camera.fov * DEG) / 2)) / h0; scene.traverse((o) => { if (o.isSprite) o.scale.set(o.userData.w * z, o.userData.h * z, 1); });
      },
      done() { for (const x of made) x.dispose(); },
    };
  }

  // --- the tunnel has a canvas of its own ---------------------------------------------------------------------------------
  async function tunnelStage() {
    const box = document.createElement('div'); box.className = 'film-tunnel'; host.append(box);
    try { const m = await import('./tunnel3d.js?v=20261224a'), ride = await m.tunnelRide(box, { km: tunnelKm, phone }); return { own: box, ride, done() { ride.dispose(); box.remove(); } }; } catch (e) { box.remove(); throw e; }
  }

  // --- building ahead, freeing behind ------------------------------------------------------------------------------------
  // Waits until the graphics card has the scene's programs. three's own compileAsync() goes on asking after the tour is
  // closed and its materials are gone, which logs an error; this one stops as soon as nobody needs the scene any more.
  async function shaders(scene, off) {
    try {
      const left = renderer.compile(scene, camera);
      while (!off() && !renderer.getContext().isContextLost()) {
        for (const m of left) if (renderer.properties.get(m).currentProgram?.isReady() ?? true) left.delete(m);
        if (!left.size) return;
        await new Promise((ok) => setTimeout(ok, 10));
      }
    } catch (e) { console.warn('Tour: programs not ready ahead:', e); }
  }
  function prepare(key, opts = {}) {
    if (stages.has(key)) return stages.get(key).wait;
    const e = { st: null, gone: false }; stages.set(key, e);
    const place = list.find((p) => p.type === (key === 'port' ? 'ship' : key) && p.id !== '-town');
    e.wait = (key === 'country' ? countryStage() : key === 'tunnel' ? tunnelStage() : key === 'bridge' ? bridgeStage(opts) : place ? placeStage(key, { ...opts, place, rail: key === 'town' ? list.find((p) => p.id === '-town') : null }) : Promise.reject(new Error('no such place: ' + key)))
      .then(async (st) => {
        if (e.gone || dead) { st.done(); return null; }
        if (st.scene && opts.first) { // one tiny picture now: shapes, pictures and shadows go to the graphics memory before the shot starts
          resize(); pose(st, opts.first, 0); st.light?.(opts.first.light?.[0]?.slice(1) ?? [0, 0, 110]); st.update(0, opts.first);
          await shaders(st.scene, () => e.gone || dead);
          if (e.gone || dead) { drop(st); return null; }
          pose(st, opts.first, 0); renderer.setRenderTarget(small); renderer.render(st.scene, camera); renderer.setRenderTarget(null);
        }
        return (e.st = st);
      });
    e.wait.catch(() => stages.delete(key)); // tried again the next time it is asked for
    return e.wait;
  }
  function drop(st) {
    st.scene?.remove(dome); st.done();
    st.scene?.traverse((o) => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); o.shadow?.dispose?.(); for (const m of [o.material].flat()) if (m) kept.add(m); });
  }
  function free(key) { const e = stages.get(key); if (!e) return; e.gone = true; stages.delete(key); if (e.st) drop(e.st); }

  // --- filming -----------------------------------------------------------------------------------------------------------
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    if (size === `${w}x${h}`) return;
    size = `${w}x${h}`; renderer.setSize(w, h, false); camera.aspect = w / h;
  }
  // Off slowly, then a steady glide that is still going when the next shot fades in.
  const glide = (t, r = 0.7) => (t - r * (1 - Math.exp(-t / r)));
  // `settle`: it comes to rest just before the end, for a shot that the next one carries on without a cut.
  const run = (shot, t) => (shot.settle ? smooth(t / (shot.sec - 0.7)) : clamp(glide(t) / glide(shot.sec + 0.7), 0, 1));
  function pose(st, shot, t) {
    const [w, h] = size.split('x').map(Number), kind = w < h ? 'tall' : 'wide', K = shot[kind] ?? shot.wide ?? shot.tall;
    st.keys ??= new Map(); if (!st.keys.has(K)) st.keys.set(K, K.map(([k, eu, ev, eh, tu, tv, th, lens]) => [k, eu, ev, st.height(eu, ev) + eh, tu, tv, st.height(tu, tv) + th, lens]));
    const L = st.keys.get(K), s = L.length > 1 ? run(shot, t) : 0; let i = 0; while (i < L.length - 2 && s > L[i + 1][0]) i++;
    const at = (n) => { // a smooth curve through the keys
      if (L.length < 2) return L[0][n];
      const a = L[i], b = L[i + 1], d = b[0] - a[0], q = (s - a[0]) / d, slope = (j) => { const p = L[Math.max(0, j - 1)], z = L[Math.min(L.length - 1, j + 1)]; return (z[n] - p[n]) / (z[0] - p[0]); }, q2 = q * q, q3 = q2 * q;
      return (2 * q3 - 3 * q2 + 1) * a[n] + (q3 - 2 * q2 + q) * d * slope(i) + (3 * q2 - 2 * q3) * b[n] + (q3 - q2) * d * slope(i + 1);
    };
    const tan = Math.tan((at(7) * DEG) / 2); // upright angle of the still; wider screens keep its width and lose top and bottom
    camera.fov = (2 * Math.atan(w / h > REF[kind] ? (tan * REF[kind]) / (w / h) : tan)) / DEG; camera.near = st.near; camera.updateProjectionMatrix();
    st.at(at(1), at(3), at(2), camera.position); camera.lookAt(st.at(at(4), at(6), at(5), V)); camera.updateMatrixWorld();
  }
  let shown = null;
  // Draws the shot `t` seconds in. False: its stage is not there (yet).
  function draw(shot, t) {
    const st = stages.get(shot.stage)?.st; if (!st || dead) return false;
    if (st.own) { if (shown !== st) { shown?.own?.classList.remove('on'); st.own.classList.add('on'); shown = st; } st.ride.frame(shot.p[0] + (shot.p[1] - shot.p[0]) * clamp(t / shot.sec, 0, 1)); return !st.ride.lost; }
    if (renderer.getContext().isContextLost()) return false;
    resize();
    if (shown !== st) { shown?.own?.classList.remove('on'); shown = st; if (st.sky) st.scene.add(dome); }
    if (st.light) { const l = shot.light ?? [[0, 0, 0, 110]], s = run(shot, t); st.light(l.filter((x) => x[0] <= s).at(-1).slice(1)); }
    pose(st, shot, t); st.update(t, shot); renderer.render(st.scene, camera); st.after?.(t, shot);
    return true;
  }

  host.prepend(canvas);
  HOLD.on = true; // the map underneath rests
  return {
    canvas, renderer, prepare, free, draw, stages,
    ready: (key) => !!stages.get(key)?.st,
    get lost() { return renderer.getContext().isContextLost(); },
    // Fewer pixels, for a slow device.
    softer() { if (ratio <= 1) return false; ratio = Math.max(1, ratio * 0.75); renderer.setPixelRatio(ratio); size = ''; return true; },
    dispose() {
      if (dead) return; dead = true;
      for (const k of [...stages.keys()]) free(k);
      HOLD.on = false;
      for (const m of kept) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) m[k]?.dispose(); m.dispose(); } // the map puts its own copies back by itself
      dome.geometry.dispose(); dome.material.dispose(); dome.userData.rt.dispose(); small.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); canvas.remove();
    },
  };
}
