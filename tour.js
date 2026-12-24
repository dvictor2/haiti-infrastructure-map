// The tour: a film of about two minutes through the plan, over the whole screen. docs/tour.md explains it.
//
// SCENES says what is shown, in order; adding a scene is one entry here, its words in i18n-net.js (tour.<id>.t and .p)
// and its pictures (tools/look/3d/film.mjs). Each shot has a still picture, assets/tour/<shot>-tall|wide.webp, that is
// exactly its first 3D frame: the still fades in, film3d.js takes its place underneath, the camera starts to move.
// Late, missing or lost 3D: the still stays and the tour goes on.
//
// A shot: stage (film3d.js), sec, tall/wide (camera keys), light (square with real shadows: [when, u, v, half size]),
// from (clock of the place, seconds), join (carries on from the shot before without a cut), settle (comes to rest at the
// end, for the next to join), poster (second whose picture says it all, for when nothing moves), note (invented place).
export const SCENES = [
  { id: 'today', at: [-72.34, 18.55], shots: [{ id: 'today', stage: 'country', sec: 8, settle: true, poster: 6.6,
    tall: [[0, 60, -205, 92, 86, -8, 0, 46], [1, 66, -190, 104, 87, 6, 0, 46]], wide: [[0, -40, -190, 84, 74, 2, 0, 34], [1, -26, -180, 96, 78, 8, 0, 34]],
    show: { ends: 1, names: [0, 1, 0.6, 1.2], arc: [0, 1, 0.8, 6.4], net: 0 } }] },
  { id: 'net', shots: [{ id: 'net', stage: 'country', sec: 11, join: true, settle: true, poster: 9.5,
    tall: [[0, 66, -190, 104, 87, 6, 0, 46], [1, -6, -365, 462, 2, 2, 0, 46]], wide: [[0, -26, -180, 96, 78, 8, 0, 34], [1, -30, -330, 330, -4, -26, 0, 34]],
    show: { ends: [1, 0.999, 0, 1], names: [1, 0, 6, 7], arc: 1, arcO: [1, 0, 0.2, 1.4], net: [0, 1, 0.8, 7.6], pulse: [0, 1, 7.6, 8.4], train: [0, 1, 7, 10.6] } }] },
  { id: 'links', shots: [{ id: 'links', stage: 'country', sec: 7, join: true, poster: 6.5,
    tall: [[0, -6, -365, 462, 2, 2, 0, 46], [1, -44, -225, 282, 5, -3, 0, 46]], wide: [[0, -30, -330, 330, -4, -26, 0, 34], [1, -50, -300, 285, -6, -34, 0, 34]],
    show: { net: 1, netO: [1, 0.35, 0, 1.2], stops: [1, 0, 0, 1], rings: [0, 1, 0.6, 3.2], links: [0, 1, 2.2, 5], islands: [0, 1, 2.4, 3.2] } }] },
  { id: 'bridge', at: [-72.175, 19.592], shots: [{ id: 'bridge', stage: 'bridge', sec: 9, from: 10.5, light: [[0, 0, 0, 330]],
    tall: [[0, 50, -250, 50, -96, -170, 30, 46], [1, 200, 10, 52, 64, 104, 28, 46]], wide: [[0, 40, -270, 46, -90, -150, 34, 36], [1, 210, 20, 50, 74, 130, 30, 36]] }] },
  { id: 'tunnel', shots: [{ id: 'tunnel', stage: 'tunnel', sec: 8, p: [0.3, 1] }] },
  { id: 'station', at: [-71.93, 19.649], shots: [{ id: 'station', stage: 'town', sec: 7, settle: true, note: true, train: 11, light: [[0, 0, -300, 130]],
    tall: [[0, -20, -352, 14, 24, -308, 6, 46], [1, -40, -392, 30, 6, -270, 3, 44]], wide: [[0, -34, -356, 13, 34, -300, 5, 40], [1, -90, -385, 34, 10, -270, 3, 40]] }] },
  { id: 'town', at: [-71.93, 19.649], shots: [{ id: 'town', stage: 'town', train: 19, sec: 7, join: true, settle: true, note: true, light: [[0, 0, -120, 230]],
    tall: [[0, -40, -392, 30, 6, -270, 3, 44], [1, -90, -262, 46, 10, -80, 0, 46]], wide: [[0, -90, -385, 34, 10, -270, 3, 40], [1, -150, -262, 42, 10, -80, 2, 42]] }] },
  { id: 'street', at: [-71.93, 19.649], shots: [{ id: 'street', stage: 'town', sec: 6, note: true, light: [[0, 30, -190, 70]],
    tall: [[0, 30, -206, 1.7, 60, -196, 2.4, 60], [1, 35, -206, 1.7, 65, -197, 2.4, 60]], wide: [[0, 30, -206, 1.7, 60, -196, 2.4, 50], [1, 35, -206, 1.7, 65, -197, 2.4, 50]] }] },
  { id: 'clinic', at: [-71.849, 19.085], shots: [{ id: 'clinic', stage: 'clinic', sec: 7, note: true, light: [[0, 0, -10, 110]],
    tall: [[0, 30, -90, 9, -6, -10, 7, 48], [1, 52, -66, 24, -8, -2, 4, 48]], wide: [[0, 34, -78, 7, -10, -6, 8, 46], [1, 66, -58, 24, -10, 0, 4, 46]] }] },
  { id: 'water', at: [-72.65, 19.4], shots: [
    { id: 'drink', stage: 'drink', sec: 6, note: true, light: [[0, 0, 0, 120]], tall: [[0, 80, -92, 26, 2, 6, 0, 46], [1, 104, -58, 30, 4, 2, 0, 46]], wide: [[0, 105, -72, 26, -5, 0, 3, 42], [1, 122, -36, 30, -4, 2, 2, 42]] },
    { id: 'water', at: [-72.647, 18.516], stage: 'water', sec: 5, note: true, light: [[0, 30, 0, 150]], tall: [[0, 104, -42, 31, 17, -4, 0, 46], [1, 95, -61, 33, 19, 0, 0, 46]], wide: [[0, 118, -52, 30, 14, 6, 0, 42], [1, 104, -76, 32, 16, 4, 0, 42]] }] },
  { id: 'energy', at: [-72.323, 19.096], shots: [
    { id: 'dam', stage: 'dam', sec: 5, note: true, light: [[0, 0, 0, 170]], tall: [[0, -90, -174, 46, 13, 0, 6, 48], [1, -56, -184, 41, 14, 0, 6, 48]], wide: [[0, -90, -170, 45, 10, 0, 6, 42], [1, -52, -180, 38, 10, 0, 8, 42]] },
    { id: 'wind', at: [-72.064, 18.595], stage: 'wind', sec: 4, note: true, light: [[0, 40, 0, 560]], tall: [[0, 300, -230, 34, 30, 6, 66, 50], [1, 276, -266, 48, 30, 6, 62, 50]], wide: [[0, 600, -420, 60, 40, 60, 45, 40], [1, 570, -480, 76, 40, 60, 45, 40]] },
    { id: 'solar', at: [-72.647, 19.354], stage: 'solar', sec: 4, note: true, light: [[0, 0, 0, 170]], tall: [[0, -20, -74, 6, 8, 20, 1, 50], [1, -14, -86, 24, 10, 20, 0, 50]], wide: [[0, -20, -62, 5, 10, 20, 1, 46], [1, -14, -80, 24, 12, 20, 0, 46]] }] },
  { id: 'farm', at: [-72.192, 19.673], shots: [{ id: 'farm', stage: 'farm', sec: 6, note: true, light: [[0, 90, 60, 220]],
    tall: [[0, 170, 136, 34, 38, 24, 0, 46], [1, 186, 92, 30, 36, 20, 0, 46]], wide: [[0, 196, 150, 36, 40, 32, 0, 44], [1, 214, 92, 30, 36, 30, 0, 44]] }] },
  { id: 'campus', at: [-72.634, 19.244], shots: [{ id: 'campus', stage: 'campus', sec: 6, note: true, light: [[0, 0, 100, 190]],
    tall: [[0, -92, -40, 32, 6, 96, 0, 46], [1, -78, -44, 28, 6, 96, 2, 46]], wide: [[0, -110, -20, 30, 10, 100, 2, 42], [1, -78, -48, 26, 8, 100, 2, 42]] }] },
  { id: 'airport', at: [-72.505, 19.101], shots: [
    { id: 'airport', stage: 'airport', sec: 4, from: 20, note: true, light: [[0, 300, 250, 230]], tall: [[0, 170, 203, 15, 284, 284, 9, 50], [1, 161, 162, 29, 305, 250, 10, 50]], wide: [[0, 172, 206, 22, 283, 276, 10, 42], [1, 150, 166, 30, 318, 222, 15, 42]] },
    { id: 'takeoff', at: [-72.505, 19.101], stage: 'airport', sec: 5, from: 60.6, note: true, light: [[0, 280, 330, 230]], // the keys follow the plane, worked out second by second from its run (buildAirport)
      tall: [[0, 160, 520, 42, 324.2, 8, -28.3, 26], [0.0935, 155.3, 520.9, 43.3, 398.7, 10.5, -31.3, 25.5], [0.268, 146.6, 522.7, 45.8, 471.7, 10, -34.2, 24.7], [0.4619, 136.9, 524.6, 48.5, 544.2, 6.9, -33.4, 23.7], [0.6604, 127, 526.6, 51.2, 617.1, 1.7, -28.6, 22.7], [1, 110, 530, 56, 742.1, -10.9, -17.3, 21]],
      wide: [[0, 180, 466, 38, 360.7, 20.9, -18.4, 20], [0.0935, 175.5, 467.5, 39.3, 432.4, 28.8, -20.5, 19.6], [0.268, 167.1, 470.3, 41.8, 500.9, 31.2, -21.8, 18.8], [0.4619, 157.8, 473.4, 44.5, 569, 29, -19.2, 17.9], [0.6604, 148.3, 476.6, 47.2, 637.8, 23.2, -12.5, 17], [1, 132, 482, 52, 756.5, 6.8, 2.5, 15.5]] }] },
  { id: 'port', at: [-72.35, 18.557], shots: [{ id: 'port', stage: 'port', sec: 7, from: 40, note: true, light: [[0, -20, 30, 200]],
    tall: [[0, 110, -110, 9, 4, 0, 18, 52], [1, 116, -118, 50, 2, 30, 8, 52]], wide: [[0, 132, -100, 9, -4, 0, 18, 42], [1, 118, -156, 36, -8, 20, 0, 37]] }] },
  { id: 'end', shots: [{ id: 'end', stage: 'country', sec: 40, stay: true,
    tall: [[0, -90, -400, 410, 5, -4, 0, 46], [1, 80, -400, 410, 5, -4, 0, 46]], wide: [[0, -140, -330, 300, -10, -28, 0, 34], [1, 60, -345, 300, -10, -28, 0, 34]],
    show: { net: 1, pulse: 1, rings: 1, links: 1 } }] },
];
// The sharp pieces of painted ground, where a camera comes close: [u, v, side in metres].
const PATCHES = { town: [[0, -290, 150], [50, -196, 110]], clinic: [[-4, -20, 170]], drink: [[0, 0, 200]], water: [[30, 0, 240]], farm: [[90, 60, 300]], campus: [[0, 90, 260]], dam: [[0, 0, 260]], airport: [[290, 250, 240], [230, 350, 170]], port: [[-10, 30, 200], [90, 10, 90]] };
export const SHOTS = SCENES.flatMap((s, n) => s.shots.map((x) => ({ at: s.at, ...x, scene: n, name: s.id })));
const FADE = 600;
export const pic = (s, kind, poster, v) => `assets/tour/${s.id}${poster && s.poster ? '-full' : ''}-${kind}.webp?v=${v}`; // v: TOUR_PICS in app.js

// `c`: what the app gives: t (words), icons, list and country (film3d.js), numbers for the words, land (rings of the
// coast), phone, still (nothing may move by itself), no3d, close(), go(name).
export function openTour(box, c) {
  const { t, icons } = c, q = (s) => box.querySelector(s);
  box.innerHTML = `<div class="film"><div class="film-stills"></div><button class="film-tap" tabindex="-1" aria-hidden="true"></button></div>
    <div class="film-shade"></div>
    <div class="tour-bars" aria-hidden="true">${SCENES.map(() => '<i><b></b></i>').join('')}</div>
    <button class="round-btn tour-x" data-x aria-label="${t('tour.close')}" title="${t('tour.close')}">${icons.close}</button>
    <div class="tour-foot"><div class="tour-words" aria-live="polite"></div>
      <div class="tour-end" hidden><button class="btn primary" data-go="trip">${icons.route} ${t('btn.trip')}</button><button class="btn" data-go="exp">${icons.cube} ${t('exp.title')}</button><button class="btn" data-go="map">${icons.map} ${t('tour.map')}</button><button class="btn" data-go="again">${icons.again} ${t('tour.again')}</button><p class="tour-credit">© OpenStreetMap · Mapzen · 3D: 3DAssets.dev (CC0), DoobiDooba, Harri Snellman, RM02 (CC BY 4.0) · <a href="https://github.com/dvictor2/haiti-infrastructure-map/blob/main/ASSET_CREDITS.md" target="_blank" rel="noopener">${t('tour.credits')}</a></p></div>
      <div class="tour-ctl"><div class="tour-where" aria-hidden="true"><canvas></canvas><i></i></div>
        <div class="tour-keys"><button data-b aria-label="${t('tour.prev')}" title="${t('tour.prev')}">${icons.prev}</button><button data-p></button><button data-n aria-label="${t('tour.next')}" title="${t('tour.next')}">${icons.next}</button></div>
        <button class="tour-skip" data-s>${t('tour.skip')}</button></div></div>`;
  const host = q('.film'), stills = q('.film-stills'), words = q('.tour-words'), bars = [...box.querySelectorAll('.tour-bars b')], playB = q('[data-p]');
  const secs = SCENES.map((s) => s.shots.reduce((a, x) => a + x.sec, 0));
  let i = -1, told = null, clock = 0, playing = !c.still, film = null, live = null, holding = false, gone = false, tries = 0, order = 0, last = 0, dirty = false, timers = new Set();
  const later = (f, ms) => { const id = setTimeout(() => (timers.delete(id), gone || f()), ms); timers.add(id); return id; };
  const kind = () => (host.clientWidth < host.clientHeight ? 'tall' : 'wide');

  // --- where we are, on a small Haiti ---
  const where = (() => {
    const cv = q('.tour-where canvas'), dot = q('.tour-where i'), W = 58, H = 46, d = Math.min(3, devicePixelRatio || 1), g = cv.getContext('2d'), x = (lng) => ((lng + 74.52) / 2.95) * W, y = (lat) => ((20.12 - lat) / 2.14) * H;
    cv.width = W * d; cv.height = H * d; cv.style.width = `${W}px`; cv.style.height = `${H}px`; g.scale(d, d); g.fillStyle = g.strokeStyle = '#8d979f'; g.lineWidth = 0.6;
    for (const r of c.land) { g.beginPath(); r.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](x(p[0]), y(p[1]))); g.closePath(); g.fill(); g.stroke(); }
    return (at) => { dot.hidden = !at; if (at) dot.style.transform = `translate(${x(at[0])}px, ${y(at[1])}px)`; };
  })();

  // --- the pictures ---
  const cache = new Map();
  const picture = (url) => { // decoded and ready to show; null if it does not come
    if (!cache.has(url)) { const m = new Image(); m.fetchPriority = 'high'; m.src = url; m.alt = ''; m.draggable = false; cache.set(url, m.decode().then(() => m, () => (cache.delete(url), null))); }
    return cache.get(url);
  };
  // All of them, in the order of the film, one by one. The 3D's big files wait until the pictures of the next scenes are here.
  let ahead = 0;
  async function fetchAhead() {
    const me = ++ahead, k = kind();
    for (const s of [...SHOTS.slice(Math.max(i, 0)), ...SHOTS.slice(0, Math.max(i, 0))]) { if (gone || me !== ahead) return; await picture(pic(s, k, s.join || c.still || c.no3d, c.v)); }
  }
  const soon = () => Promise.all(SHOTS.slice(i, i + 4).filter((s) => !s.join).map((s) => picture(pic(s, kind(), (c.still || c.no3d) && s.poster, c.v))));
  // --- the 3D: this stage and the next one, no others ---
  const nextStage = (k) => SHOTS.slice(k + 1).find((s) => s.stage !== SHOTS[k].stage);
  let job = 0;
  async function stock() {
    const me = ++job, now = SHOTS[i], then = nextStage(i), keep = [now.stage, then?.stage, live?.shot.stage];
    if (!film) return;
    for (const k of [...film.stages.keys()]) if (!keep.includes(k)) film.free(k);
    await soon();
    for (const s of [now, then]) {
      if (!s || gone || me !== job || !film) return;
      if (!film.stages.has(s.stage)) await new Promise((ok) => later(ok, s === now ? 60 : 900)); // the shot starts smoothly first
      if (gone || me !== job || !film) return;
      await film.prepare(s.stage, { patches: PATCHES[s.stage], first: s }).catch((e) => gone || console.warn(`Tour: no 3D for ${s.stage}:`, e));
    }
  }
  function openFilm() {
    if (c.no3d || gone) return;
    import('./film3d.js?v=20261224b').then((m) => (gone ? null : m.openFilm(host, { list: c.list, country: c.country, phone: c.phone, tunnelKm: c.tunnelKm }))).then((f) => {
      if (!f) return;
      if (gone) return f.dispose();
      film = f; film.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost(); });
      stock();
    }).catch((e) => console.warn('Tour without 3D:', e));
  }
  // The device took the graphics memory back, or it is far too slow: pictures from here on; one more try after a loss.
  function lost(again = true) {
    const f = film; if (!f) return;
    film = null; live = null; job++;
    still(SHOTS[i], true).then(() => later(() => f.dispose(), FADE));
    if (again && tries++ < 1) later(openFilm, 2500);
  }

  // --- one shot after the other ---
  const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // Fades a picture in over whatever is there. False: something else came first. Null: there is no picture.
  async function still(s, poster, here) {
    const me = ++order, m = await Promise.race([picture(pic(s, kind(), poster, c.v)), nap(20000)]);
    if (gone || me !== order) return false;
    if (!m) return null;
    here?.();
    const el = m.cloneNode(); el.className = poster ? 'drift' : ''; stills.append(el);
    await el.decode().catch(() => {});
    if (gone || me !== order) return (el.remove(), false);
    void el.offsetWidth; el.classList.add('on');
    await new Promise((ok) => setTimeout(ok, FADE + 30));
    for (const o of [...stills.children]) if (o !== el && el.compareDocumentPosition(o) & 2) o.remove();
    return !gone && me === order;
  }
  function clear(ms = 320) { for (const o of stills.children) { o.style.transitionDuration = `${ms}ms`; o.classList.remove('on'); setTimeout(() => o.remove(), ms + 40); } }
  const canLive = (s) => film && !film.lost && film.ready(s.stage);
  function roll(s, from = 0, ms) { // the 3D takes over from the still, which is its first frame
    live = { shot: s, t0: clock - from }; quick = [];
    if (!film.draw(s, from)) return void (live = null);
    order++; clear(ms); stock();
  }
  async function enter(k, { cut = false } = {}) {
    if (gone || k < 0 || k >= SHOTS.length) return;
    const s = SHOTS[k], joined = !cut && s.join && live?.shot === SHOTS[k - 1] && canLive(s);
    i = k; clock = 0; dirty = true;
    const tell = () => { host.classList.remove('wait'); if (told !== s) (told?.name === s.name ? label : say)(s); told = s; where(s.at); mark(); }; // the words come with their picture, never before it
    if (joined) { tell(); live = { shot: s, t0: 0 }; stock(); return; }
    holding = true;
    if (cut || !told) later(() => { if (SHOTS[i] === s && told !== s) { tell(); host.classList.add('wait'); } }, told ? 300 : 0); // asked for by hand: answer at once, and dim the old picture
    const poster = !!s.poster && !canLive(s) && (c.still || c.no3d || k > 0);
    let ok = await still(s, poster, tell);
    if (ok === null) { // no picture: the 3D if it comes, else the next scene
      for (let n = 0; n < 40 && !gone && SHOTS[i] === s && !canLive(s) && !c.no3d && !c.still; n++) await nap(200);
      if (gone || SHOTS[i] !== s) return;
      if (!canLive(s) && !s.stay) return enter(k + 1);
      tell(); clear(); ok = true;
    }
    if (!ok) return;
    holding = false; clock = Math.max(clock, FADE / 1000);
    if (canLive(s) && !poster) roll(s);
    else { live = null; stills.lastElementChild?.classList.add('drift'); }
    stock();
  }
  const step = (d) => { const s = SHOTS[i]; let k = i + d; if (d < 0 && s.scene === SHOTS[k]?.scene) while (SHOTS[k - 1]?.scene === s.scene) k--; else if (d < 0) while (k > 0 && SHOTS[k - 1].scene === SHOTS[k].scene) k--; enter(clamp(k, 0, SHOTS.length - 1), { cut: true }); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // --- words and controls ---
  function label(s) { const k = words.querySelector('.tour-kick'); if (k) k.innerHTML = kick(s); }
  const kick = (s) => `${esc(c.kick(s))}${s.note ? `<small>${t('pic.note')}</small>` : ''}`;
  const esc = (x) => String(x).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]);
  function say(s) {
    words.innerHTML = `<div class="tour-say"><p class="tour-kick">${kick(s)}</p><h2>${t(`tour.${s.name}.t`, c.numbers)}</h2><p>${t(`tour.${s.name}.p`, c.numbers).replace('Port-au-Prince', '<span class="one">$&</span>')}</p></div>`;
    const end = !!s.stay;
    box.classList.toggle('at-end', end); q('.tour-end').hidden = !end; q('[data-s]').hidden = end; q('[data-n]').disabled = end; q('[data-b]').disabled = s.scene === 0;
    q('.tour-keys').hidden = false; playB.hidden = c.still || end;
  }
  function mark() { const s = SHOTS[i], before = SCENES[s.scene].shots.slice(0, SCENES[s.scene].shots.findIndex((x) => x.id === s.id)).reduce((a, x) => a + x.sec, 0); bars.forEach((b, n) => (b.style.transform = `scaleX(${n < s.scene ? 1 : n > s.scene ? 0 : c.still || s.stay ? 1 : Math.min(1, (before + clock) / secs[n])})`)); }
  function setPlaying(on) { playing = on && !c.still; playB.innerHTML = playing ? icons.pause : icons.play; const l = t(playing ? 'tour.pause' : 'tour.play'); playB.setAttribute('aria-label', l); playB.title = l; box.classList.toggle('paused', !playing); last = 0; }

  // --- the clock ---
  let raf = 0, quick = [], soft = 0;
  function tick(now) {
    if (gone) return;
    raf = requestAnimationFrame(tick);
    const gap = last ? (now - last) / 1000 : 0, dt = playing && !document.hidden ? Math.min(gap, 0.1) : 0; last = now;
    if (i < 0) return;
    const s = SHOTS[i];
    if (!holding || clock < FADE / 1000) clock += dt;
    if (live && (dt || dirty)) {
      live.t = live.shot === s ? clock - live.t0 : (live.t ?? 0) + dt;
      if (!film?.draw(live.shot, live.t)) live = null;
    } else if (!live && !holding && canLive(s) && !(s.poster && i > 0 && !s.stay) && (s.stay || s.sec - clock > 2.5)) roll(s, clock, 600); // it came late, but in time
    dirty = false; if (dt) mark();
    // Too slow: fewer pixels first, then the still pictures.
    if (dt && live && !live.shot.p) { quick.push(gap); if (quick.length > 45) { const mid = quick.sort((a, b) => a - b)[22]; quick = []; if (mid > 0.045 && !film.softer() && mid > 0.12 && ++soft > 1) { c.no3d = true; lost(false); } } }
    if (!holding && !s.stay && playing && clock >= s.sec) enter(i + 1);
  }

  // --- hands and keys ---
  const key = (e) => {
    if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === ' ' && !e.target.closest?.('button')) setPlaying(!playing); else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', key);
  q('[data-x]').onclick = () => c.close();
  q('[data-n]').onclick = () => step(1); q('[data-b]').onclick = () => step(-1); playB.onclick = () => setPlaying(!playing);
  q('[data-s]').onclick = () => enter(SHOTS.length - 1, { cut: true });
  for (const b of box.querySelectorAll('[data-go]')) b.onclick = () => (b.dataset.go === 'again' ? (setPlaying(true), enter(0, { cut: true })) : c.go(b.dataset.go));
  const tap = q('.film-tap'); let down = null;
  tap.onpointerdown = (e) => (down = [e.clientX, e.clientY]);
  tap.onpointerup = (e) => { if (!down) return; const x = e.clientX - down[0], y = e.clientY - down[1]; down = null; if (Math.abs(x) > 46 && Math.abs(x) > Math.abs(y) * 1.4) step(x < 0 ? 1 : -1); else if (Math.hypot(x, y) < 12) (c.still ? step(1) : SHOTS[i].stay || setPlaying(!playing)); };
  const again = () => { dirty = true; fetchAhead(); if (!live) still(SHOTS[i], !!SHOTS[i].poster && i > 0); }, turned = matchMedia('(orientation: portrait)');
  const sized = () => (dirty = true); addEventListener('resize', sized); turned.addEventListener('change', again);

  setPlaying(true); enter(0); fetchAhead(); openFilm(); raf = requestAnimationFrame(tick);
  const me = {
    get i() { return i; }, get t() { return clock; }, set t(v) { clock = v; }, get live() { return live; }, get film() { return film; }, get playing() { return playing; }, get holding() { return holding; }, enter, setPlaying, SHOTS, SCENES, PATCHES, c,
    stop() { // the canvas stays as it is while the screen fades out; dispose() then gives everything back
      if (gone) return; gone = true; cancelAnimationFrame(raf); timers.forEach(clearTimeout); document.removeEventListener('keydown', key); removeEventListener('resize', sized); turned.removeEventListener('change', again);
    },
    dispose() { me.stop(); film?.dispose(); film = null; live = null; cache.clear(); },
  };
  return me;
}
