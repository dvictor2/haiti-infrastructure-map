// The ride through a tunnel: a lit double-track tunnel with the train in it, on a canvas of its own over the map
// (the map cannot look under its own ground). app.js imports this file only when a tunnel ride starts.
//
// The tunnel is a typical one, not a design: the real length and progress are in the label, and long tunnels are
// shown in 14 to 26 seconds. Metres; the line runs towards -Z; x = right, y = up from the tunnel floor.
// Walls and floor carry their own painted light, so nothing here can draw black. Models: 3DAssets.dev (CC0).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SPEED = 50; // m/s on screen
const LAMP = 12; // a lamp on both walls every 12 m
const TRACK = 2.35; // each track's distance from the middle
const R = 6, CY = 2.5; // the bore: a circle of 6 m around a point 2.5 m above the floor
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const rideSeconds = (km) => clamp(11 + km * 1.4, 14, 26);

// The line bends gently left and right (curves of about 1.5 km radius).
const bend = (s) => 14 * Math.sin((s / 900) * 2 * Math.PI);
function at(s, x = 0, y = 0) {
  const a = Math.atan2(bend(s + 0.5) - bend(s - 0.5), 1);
  return { p: new THREE.Vector3(bend(s) + x * Math.cos(a), y, -s + x * Math.sin(a)), yaw: -a };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function asTexture(c, aniso) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}
// Concrete in the light of the lamps. `lamps`: [along 0..1, across 0..1, reach along, reach across, strength]
function litConcrete(photo, w, h, { base, lamps, draw }) {
  const [c, g] = canvas(w, h);
  for (let x = 0; x < w; x += 256) for (let y = 0; y < h; y += 256) g.drawImage(photo, x, y, 256, 256);
  const px = g.getImageData(0, 0, w, h), d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 178 + ((d[i] + d[i + 1] + d[i + 2]) / 3 - 126) * 0.7;
    d[i] = v; d[i + 1] = v; d[i + 2] = v;
  }
  g.putImageData(px, 0, 0);
  draw(g);
  const [l, k] = canvas(w, h);
  k.fillStyle = base; k.fillRect(0, 0, w, h);
  k.globalCompositeOperation = 'lighter';
  for (const [u, v, ru, rv, a] of lamps) for (const rep of [-1, 0, 1]) {
    k.save();
    k.translate((u + rep) * w, v * h); k.scale(ru * w, rv * h);
    const q = k.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, `rgba(255,236,205,${a})`); q.addColorStop(0.35, `rgba(232,212,184,${a * 0.5})`); q.addColorStop(1, 'rgba(120,90,60,0)');
    k.fillStyle = q; k.fillRect(-1, -1, 2, 2);
    k.restore();
  }
  g.globalCompositeOperation = 'multiply';
  g.drawImage(l, 0, 0);
  g.globalCompositeOperation = 'source-over';
  return c;
}

// A strip pulled along the line: `side` is its cross-section [[x, y], ...].
function sweep(side, from, to, material) {
  const STEP = 6, n = Math.ceil((to - from) / STEP), pos = [], uv = [], idx = [], m = side.length;
  const cum = [0];
  for (let i = 1; i < m; i++) cum.push(cum[i - 1] + Math.hypot(side[i][0] - side[i - 1][0], side[i][1] - side[i - 1][1]));
  for (let j = 0; j <= n; j++) {
    const s = from + ((to - from) * j) / n;
    side.forEach(([x, y], i) => { const { p } = at(s, x, y); pos.push(p.x, p.y, p.z); uv.push(s / LAMP, cum[i] / cum[m - 1]); });
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i; idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return mesh;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// A model as one piece per material, wheels at y = 0, centred.
async function model(name, centreZ = true) {
  const root = (await loader.loadAsync(`assets/models/${name}.glb`)).scene;
  root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(root), mid = bb.getCenter(new THREE.Vector3());
  const move = new THREE.Matrix4().makeTranslation(centreZ ? -mid.x : 0, -bb.min.y, centreZ ? -mid.z : 0), by = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry(), src = o.geometry;
    for (const key of ['position', 'normal']) {
      const a = src.attributes[key], out = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
      g.setAttribute(key, new THREE.BufferAttribute(out, 3));
    }
    g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: src.attributes.position.count }, (_, i) => i));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(move, o.matrixWorld));
    const m = o.material;
    if (!by.has(m.name)) by.set(m.name, { m, list: [] });
    by.get(m.name).list.push(g);
  });
  return { length: bb.max.z - bb.min.z, height: bb.max.y - bb.min.y, parts: [...by.values()].map(({ m, list }) => ({ g: mergeGeometries(list), m })) };
}

let assets = null;
const loadAssets = () => (assets ??= (async () => {
  const photo = new Image();
  photo.src = 'assets/textures/concrete-diff.jpg';
  const [power, coach, track] = await Promise.all([model('train-power-car'), model('train-trailer-car'), model('slab-track-6m', false), photo.decode()]);
  return { power, coach, track, photo };
})().catch((e) => { assets = null; throw e; }));

export async function tunnelRide(host, { km, phone = false }) {
  const { power, coach, track, photo } = await loadAssets();
  const canvasEl = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 2 : 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const HAZE = new THREE.Color(0x2a2420);
  scene.background = HAZE;
  scene.fog = new THREE.Fog(HAZE, 50, 430);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1600);

  const CARS = phone ? 3 : 4, GAP = 0.5;
  const trainLen = 2 * power.length + CARS * coach.length + (CARS + 1) * GAP;
  const seconds = rideSeconds(km), first = trainLen + 40, END = first + SPEED * seconds + 6;

  // --- the tunnel ---
  const wide = Math.sqrt(R * R - CY * CY), a0 = Math.atan2(-CY, wide), N = 30;
  const arc = Array.from({ length: N + 1 }, (_, i) => { const a = a0 + ((Math.PI - 2 * a0) * i) / N; return [R * Math.cos(a), CY + R * Math.sin(a)]; });
  const across = (y) => (Math.asin((y - CY) / R) - a0) / (Math.PI - 2 * a0); // where a height on the right wall falls in the picture
  const HI = across(4.9), H = 1024, W = 1024;
  const wall = litConcrete(photo, W, H, {
    base: 'rgb(104,99,96)',
    lamps: [[0.5, HI, 0.62, 0.36, 0.9], [0.5, 1 - HI, 0.62, 0.36, 0.9]],
    draw(g) {
      // Lining segments: a ring joint every 2 m, and long joints that step from ring to ring.
      for (let i = 0; i < 6; i++) {
        const x = (i / 6) * W;
        g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x, 0, 4, H);
        g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x + 4, 0, 2, H);
        for (const v of [0.17, 0.33, 0.5, 0.67, 0.83]) { g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(x, (v + (i % 2 ? 0.035 : -0.035)) * H, W / 6, 4); }
      }
      // Cables on brackets along both walls.
      for (const y of [2.5, 2.75, 3.0]) for (const v of [across(y), 1 - across(y)]) { g.fillStyle = '#1b1c1f'; g.fillRect(0, v * H, W, 8); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(0, v * H, W, 2); }
    },
  });
  const flat = (tex) => new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const T = (c) => asTexture(c, aniso);
  scene.add(sweep(arc, 0, END, flat(T(wall))));
  const floor = litConcrete(photo, 512, 512, { base: 'rgb(84,80,77)', lamps: [[0.5, 0.02, 0.5, 0.5, 0.42], [0.5, 0.98, 0.5, 0.5, 0.42]], draw(g) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 236, 512, 40); } });
  scene.add(sweep([[wide, 0], [-wide, 0]], 0, END, flat(T(floor))));
  // Walkways on both sides, with a yellow edge.
  const kerb = litConcrete(photo, 512, 256, { base: 'rgb(96,90,84)', lamps: [[0.5, 0.7, 0.5, 0.7, 0.7]], draw(g) { g.fillStyle = '#f0b81c'; g.fillRect(0, 100, 512, 20); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 0, 3, 256); g.fillRect(256, 0, 3, 256); } });
  const kerbMat = flat(T(kerb));
  for (const k of [1, -1]) scene.add(sweep([[4.5 * k, 0], [4.5 * k, 0.95], [5.8 * k, 0.95]], 0, END, kerbMat));
  // Handrails and the overhead wires.
  const rail = new THREE.MeshBasicMaterial({ color: 0x9aa0a6 }), wire = new THREE.MeshBasicMaterial({ color: 0x5d5148 });
  const bar = (x, y, r, m) => scene.add(sweep([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]], 0, END, m));
  for (const k of [1, -1]) { bar(5.62 * k, 1.95, 0.03, rail); bar(TRACK * k, 6.1, 0.018, wire); }

  // Lamps: a bright tube with a soft glow, and a green exit sign every 48 m.
  const count = Math.floor(END / LAMP), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
  const put = (s, x, y, yaw = 0, roll = 0) => { const q = at(s, x, y); return M.compose(q.p, Q.setFromEuler(E.set(0, q.yaw + yaw, roll, 'YXZ')), ONE); };
  const many = (g, m, n) => { const im = new THREE.InstancedMesh(g, m, n); im.frustumCulled = false; scene.add(im); return im; };
  const lampX = Math.sqrt(R * R - (4.9 - CY) ** 2) - 0.1;
  const tubes = many(new THREE.BoxGeometry(0.12, 0.16, 1.7), new THREE.MeshBasicMaterial({ color: 0xfff4de, fog: false, toneMapped: false }), count * 2);
  const [gc, gg] = canvas(64, 64), gq = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
  gq.addColorStop(0, 'rgba(255,240,214,0.9)'); gq.addColorStop(0.25, 'rgba(255,226,186,0.32)'); gq.addColorStop(1, 'rgba(255,210,160,0)');
  gg.fillStyle = gq; gg.fillRect(0, 0, 64, 64);
  const glowTex = asTexture(gc, 1);
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const halos = many(new THREE.PlaneGeometry(3.4, 1.7).rotateY(Math.PI / 2), glowMat, count * 2);
  for (let i = 0; i < count; i++) for (const k of [0, 1]) {
    const s = (i + 0.5) * LAMP, side = k ? -1 : 1;
    tubes.setMatrixAt(i * 2 + k, put(s, side * lampX, 4.9));
    halos.setMatrixAt(i * 2 + k, put(s, side * (lampX - 0.12), 4.9));
  }
  const [sc, sg] = canvas(128, 64);
  sg.fillStyle = '#0b8f4d'; sg.fillRect(0, 0, 128, 64); sg.fillStyle = '#fff'; sg.fillRect(12, 10, 26, 44); sg.fillStyle = '#0b8f4d'; sg.fillRect(17, 15, 16, 39);
  sg.fillStyle = '#fff'; sg.fillRect(52, 28, 38, 9); sg.beginPath(); sg.moveTo(88, 15); sg.lineTo(116, 32); sg.lineTo(88, 50); sg.fill();
  const signs = many(new THREE.PlaneGeometry(1.3, 0.65), new THREE.MeshBasicMaterial({ map: asTexture(sc, aniso), side: THREE.DoubleSide, toneMapped: false }), Math.floor(count / 4) * 2);
  for (let i = 0; i < Math.floor(count / 4); i++) for (const k of [0, 1]) signs.setMatrixAt(i * 2 + k, put(i * 48 + 24, (k ? -1 : 1) * 5.45, 3.35, (k ? 1 : -1) * Math.PI / 2));

  // Daylight at the far end: it grows as the train comes nearer.
  const [dc, dg] = canvas(16, 256), dq = dg.createLinearGradient(0, 0, 0, 256);
  dq.addColorStop(0, '#dff1ff'); dq.addColorStop(0.5, '#ffffff'); dq.addColorStop(0.62, '#f2f7e6'); dq.addColorStop(1, '#cfdcae');
  dg.fillStyle = dq; dg.fillRect(0, 0, 16, 256);
  const day = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshBasicMaterial({ map: asTexture(dc, 1), fog: false, toneMapped: false }));
  const out = at(END + 1, 0, CY);
  day.position.copy(out.p); day.rotation.y = out.yaw;
  scene.add(day);
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
  flare.position.copy(at(END - 1, 0, CY + 0.6).p);
  scene.add(flare);

  // --- track: only the stretch around the camera is laid, and moves along with it ---
  const LAID = 64, laid = track.parts.map(({ g, m }) => {
    const mat = m.clone(); mat.metalness = 0.1; mat.color.multiplyScalar({ concrete: 0.2, steel: 0.32 }[m.name] ?? 0.6);
    return many(g, mat, LAID * 2);
  });
  const railTop = track.height;
  let laidFrom = null;
  function layTrack(s) {
    const from = Math.floor((s - 90) / 6);
    if (from === laidFrom) return;
    laidFrom = from;
    for (let i = 0; i < LAID; i++) for (const k of [0, 1]) {
      const m = put((from + i) * 6, k ? -TRACK : TRACK, 0.01, Math.PI);
      for (const im of laid) im.setMatrixAt(i * 2 + k, m);
    }
    for (const im of laid) im.instanceMatrix.needsUpdate = true;
  }

  // --- the train: white with the map's red band and lit windows ---
  const paint = new Map();
  const painted = (m) => {
    if (paint.has(m.name)) return paint.get(m.name);
    const c = m.clone();
    c.metalness = 0.08;
    if (m.name === 'accent') c.color.setHex(0xc8102e);
    if (m.name === 'shell') c.roughness = 0.42;
    if (m.name === 'glass') { c.color.setHex(0x3a3128); c.emissive = new THREE.Color(0xffd9a0); c.emissiveIntensity = 0.62; }
    paint.set(m.name, c);
    return c;
  };
  const cars = Array.from({ length: CARS + 2 }, (_, i) => {
    const end = i === 0 || i === CARS + 1, src = end ? power : coach, g = new THREE.Group();
    for (const p of src.parts) { const mesh = new THREE.Mesh(p.g, painted(p.m)); mesh.frustumCulled = false; g.add(mesh); }
    scene.add(g);
    return { g, length: src.length, flip: i === CARS + 1 };
  });
  const beam = [-0.85, 0.85].map((x) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })); sp.scale.set(1.5, 1.5, 1); scene.add(sp); return { sp, x }; });
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x8a8078, 2.3));
  // Three lamps really shine; they hop from lamp to lamp along the train, so the light runs over it.
  const live = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffeed6, 85, 24, 1.6); scene.add(l); return l; });

  let view = 'auto', inCab = false, size = '';
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    if (size === `${w}x${h}`) return;
    size = `${w}x${h}`;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 74 : 58;
    camera.updateProjectionMatrix();
  }
  const look = new THREE.Vector3();
  // p: how far through the tunnel, 0..1
  function frame(p) {
    resize();
    const head = first + (END - 8 - first) * clamp(p, 0, 1);
    let s = head;
    for (const c of cars) {
      const a = at(s, TRACK, 0).p, b = at(s - c.length, TRACK, 0).p;
      c.g.position.copy(a).add(b).multiplyScalar(0.5).setY(railTop);
      c.g.rotation.y = Math.atan2(a.x - b.x, a.z - b.z) + (c.flip ? Math.PI : 0);
      s -= c.length + GAP;
    }
    const cab = view === 'cab' || (view === 'auto' && p > 0.64);
    inCab = cab;
    let camS;
    if (cab) {
      camS = head + 0.6;
      camera.position.copy(at(camS, TRACK, 3.1).p);
      look.copy(at(camS + 45, TRACK * 0.8, 2.6).p);
    } else {
      // Alongside, on the empty track: from the tail, past the windows, to a look back at the front of the train.
      const q = smooth(view === 'auto' ? p / 0.6 : (p * 1.15) % 1), off = -0.62 * trainLen + (0.62 * trainLen + (phone ? 20 : 19)) * q;
      camS = Math.min(head + off, END - 4);
      camera.position.copy(at(camS, -2.9, 2.3 + 0.7 * q).p);
      look.copy(at(head - 5, TRACK * 0.7, 2.2).p);
    }
    camera.lookAt(look);
    layTrack(camS);
    beam.forEach(({ sp, x }) => { sp.visible = !cab; sp.position.copy(at(head - 0.4, TRACK + x, railTop + 1.35).p); });
    live.forEach((l, i) => l.position.copy(at((Math.round((cab ? head + 10 : (camS + head) / 2) / LAMP - 0.5) + i - 1 + 0.5) * LAMP, -3.4, 4.3).p));
    const left = Math.max(1, END - camS);
    flare.scale.setScalar(12 + 1500 / (left + 28));
    flare.material.opacity = clamp(0.35 + 40 / (left + 30), 0, 1);
    renderer.render(scene, camera);
  }
  host.appendChild(canvasEl);
  frame(0);
  return {
    seconds, frame,
    get cab() { return inCab; },
    get lost() { return renderer.getContext().isContextLost(); },
    setView(v) { view = v; },
    dispose() {
      scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      const kept = new Set([...power.parts, ...coach.parts, ...track.parts].map((x) => x.g));
      scene.traverse((o) => {
        if (o.geometry && !kept.has(o.geometry)) o.geometry.dispose();
        for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      canvasEl.remove();
    },
  };
}
