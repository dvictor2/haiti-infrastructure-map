// "How it reaches and leaves your home": one street, cut open. Tap a service and its path lights up, step by step.
// Its own part of the app, fetched only when opened: openStreetScreen() in app.js makes the box, keeps the browser's
// history and the address, and this file fills the box. Drawing: street.js. Words, 5 languages: street-words.js.
import { drawStreet, COLORS } from './street.js?v=20261231a';
import { wordsIn, ORDER, icon } from './street-words.js?v=20261231a';

// A last step set apart from the others: what happens without a pipe, or later. And steps with another service's colour.
const APART = { water: 3, dirty: 4, gas: 5 };
const OTHER = { dirty: { 3: 'water' }, gas: { 5: 'power' } };

const CSS = `
.street-panel { position: absolute; z-index: 2; top: 0; left: 0; bottom: 0; width: 440px; padding: 34px 28px 24px; background: var(--paper); overflow-y: auto; overscroll-behavior: contain; }
.street-scene { position: absolute; inset: 0 0 0 440px; overflow: hidden; }
.street-scene > div { position: absolute; inset: 0; animation: walk-in 0.3s; }
.street-scene svg { position: absolute; left: 0; top: 0; display: block; }
.street-scene .moves { will-change: transform; }
.street-scene .flow { animation: street-flow 1.7s linear infinite; }
@keyframes street-flow { to { stroke-dashoffset: var(--flow); } }
.street-note { position: absolute; z-index: 2; right: 16px; bottom: 16px; padding: 5px 10px 6px; border-radius: 8px; background: rgb(20 23 28 / 0.8); color: #fff; font-size: 13px; line-height: 1.25; }
.street-panel h1 { font-size: 40px; line-height: 1.05; font-weight: 750; letter-spacing: -0.025em; overflow-wrap: break-word; }
.street-panel .sub { margin-top: 10px; font-size: 18px; color: var(--ink-2); }
.street-list { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 26px; }
.street-list button { display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; gap: 10px; min-width: 0; min-height: 104px; padding: 12px; border-radius: 16px; background: var(--fill); font-weight: 650; font-size: 15px; line-height: 1.15; }
.street-list button:hover { background: var(--fill-2); }
.street-list i { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; background: var(--c); color: #fff; }
.street-list svg { width: 23px; height: 23px; }
.street-list span { max-width: 100%; }
.street-back { display: flex; align-items: center; gap: 6px; height: 44px; margin-bottom: 22px; padding: 0 16px 0 12px; border-radius: 22px; background: var(--fill); font-weight: 700; white-space: nowrap; }
.street-back:hover { background: var(--fill-2); }
.street-panel.on h1 { color: color-mix(in srgb, var(--c) 80%, #000); } /* a little darker than the path: yellow is hard to read on white */
.street-steps { display: grid; gap: 20px; margin-top: 26px; }
.street-steps li { display: grid; grid-template-columns: 36px 1fr; gap: 14px; align-items: center; font-size: 20px; line-height: 1.22; font-weight: 550; }
.street-steps b { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: var(--c); color: #fff; font-size: 18px; }
.street-steps .apart { border-top: 1px solid var(--rule); padding-top: 20px; }
@media (min-width: 761px) and (max-width: 1100px), (min-width: 761px) and (max-height: 640px) {
  .street-panel { width: 340px; padding: 22px 20px; }
  .street-scene { left: 340px; }
  .street-panel h1 { font-size: 30px; }
  .street-list { margin-top: 18px; grid-template-columns: repeat(2, 1fr); }
  .street-list button { min-height: 92px; }
  .street-back { margin-bottom: 14px; }
  .street-steps { gap: 14px; margin-top: 18px; }
  .street-steps li { font-size: 17px; }
}
@media (max-width: 760px) {
  .street-scene { left: 0; bottom: var(--sheet); }
  .street-panel { top: auto; right: 0; width: auto; height: calc(var(--sheet) + 18px); padding: 18px 18px calc(12px + var(--safe)); border-radius: 18px 18px 0 0; box-shadow: 0 -6px 24px rgb(20 40 55 / 0.13); }
  .street-panel h1 { font-size: 25px; }
  .street-panel .sub { margin-top: 3px; font-size: 16px; }
  .street-list { display: flex; gap: 8px; margin: 14px -18px 0; padding: 0 18px 4px; overflow-x: auto; scrollbar-width: none; scroll-padding: 0 18px; }
  .street-list button { flex: 0 0 106px; min-height: 104px; padding: 12px 10px; font-size: 14px; }
  .street-note { top: 10px; bottom: auto; left: 10px; right: auto; max-width: calc(100% - 78px); padding: 4px 8px 5px; font-size: 12px; }
  .on .street-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-direction: row-reverse; }
  .street-panel.on h1 { min-width: 0; }
  .street-back { flex: none; margin: 0; }
  .street-steps { gap: 9px; margin-top: 12px; }
  .street-steps li { grid-template-columns: 26px 1fr; gap: 10px; font-size: 16px; }
  .street-steps b { width: 26px; height: 26px; font-size: 14px; }
  .street-steps .apart { padding-top: 9px; }
}
@media (prefers-reduced-motion: reduce) { .street-scene > div, .street-scene .flow { animation: none; } }`;

// lang(): the language now. pick(service) and all(): the visitor's taps; app.js answers with show(service or null).
export function openStreet(box, { phone, lang, pick, all }) {
  if (!document.getElementById('streetCss')) document.head.insertAdjacentHTML('beforeend', `<style id="streetCss">${CSS}</style>`);
  box.insertAdjacentHTML('afterbegin', '<div class="street-scene"></div><p class="street-note"></p><div class="street-panel"></div>');
  const [scene, note, panel] = ['scene', 'note', 'panel'].map((k) => box.querySelector(`.street-${k}`));
  let now = null, W = wordsIn('en'), drawn = '', gone = false;

  // The words. The phone's sheet is as high as its text needs, up to a little under half the screen.
  function write() {
    W = wordsIn(lang());
    note.textContent = W.note;
    panel.className = `street-panel${now ? ' on' : ''}`;
    panel.style.setProperty('--c', now ? COLORS[now] : '');
    panel.innerHTML = now
      ? `<div class="street-top"><button class="street-back" data-all><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>${W.all}</button><h1>${W[now].n}</h1></div>
        <ol class="street-steps">${W[now].s.map((x, i) => `<li${APART[now] === i ? ' class="apart"' : ''}${OTHER[now]?.[i] ? ` style="--c:${COLORS[OTHER[now][i]]}"` : ''}><b>${i + 1}</b><span>${x}</span></li>`).join('')}</ol>`
      : `<h1>${W.title}</h1><p class="sub">${W.sub}</p><div class="street-list">${ORDER.map((k) => `<button data-s="${k}" style="--c:${COLORS[k]}"><i>${icon(k)}</i><span>${W[k].n}</span></button>`).join('')}</div>`;
    panel.scrollTop = 0;
  }
  function draw() {
    if (gone) return;
    let sheet = 0;
    if (phone.matches) {
      panel.style.height = 'auto';
      const need = panel.offsetHeight - 18;
      panel.style.height = '';
      sheet = Math.round(Math.min(box.clientHeight * 0.5, need));
    }
    box.style.setProperty('--sheet', `${sheet}px`);
    const w = scene.clientWidth, h = scene.clientHeight, key = [w, h, now, lang()].join();
    if (key === drawn || !w || h < 40) return;
    const again = drawn.split(',')[2] !== String(now ?? ''); // another service: fade it in over the last one
    drawn = key;
    const s = phone.matches ? w / 21.3 : Math.max(Math.min(28, w / 16, h / 17), Math.min(w / 26, h / 22.6));
    box.style.setProperty('--flow', `${-s * 0.54}px`);
    const old = [...scene.children], next = document.createElement('div');
    next.innerHTML = drawStreet({ w, h, s, cx: phone.matches ? w / 2 + 0.4 * s : w / 2 + 0.6 * s, ground: h - (phone.matches ? 5.2 : 4.9) * s, service: now, label: now ? W[now].n : W.title });
    if (!again) next.style.animation = 'none';
    scene.append(next);
    const clear = () => old.forEach((o) => o.remove());
    again && old.length ? setTimeout(clear, 320) : clear();
  }
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-s],[data-all]');
    if (b) b.dataset.s ? pick(b.dataset.s) : all();
  });
  let turn = 0;
  const sized = new ResizeObserver(() => (cancelAnimationFrame(turn), (turn = requestAnimationFrame(draw))));
  sized.observe(box);
  document.fonts?.ready.then(draw);

  return {
    show(service) {
      const was = now, held = panel.contains(document.activeElement);
      now = service;
      write();
      draw();
      // The keyboard stays where it was: on "All", or back on the service just seen.
      const b = panel.querySelector(now ? '[data-all]' : `[data-s="${was}"]`);
      if (!now && was) b?.scrollIntoView({ block: 'nearest', inline: 'center' });
      if (held) b?.focus({ preventScroll: true });
    },
    again: () => (write(), draw()), // the language changed
    title: () => (now ? `${W[now].n} · ${W.title}` : W.title),
    stop: () => ((gone = true), sized.disconnect()),
  };
}
