// Pictures of the app: which picture stands for which kind of thing, and the pieces of page that show them.
// The files are assets/pics/NAME-960.webp (covers) and NAME-480.webp (windows), made from our own 3D by
// tools/look/3d/pics.mjs. What is used where, and what has no picture on purpose: docs/pictures.md.
import { t } from './i18n.js?v=20261231a';

// Only proposals get a picture. Kinds that are missing here have no good 3D yet and stay without one.
const OF_KIND = {
  healthGap: 'clinic', researchAgri: 'campus', agriHub: 'farm', newTown: 'town', tod: 'town', waterPlant: 'drink', sewagePlant: 'water',
  solar: 'solar', wind: 'wind', airportNew: 'airstrip', airportHub: 'airport',
};
// The port only at Port-au-Prince, where our 3D port stands. The dam only where our 3D dam stands: the other hydro sites are proposed as small run-of-river plants, without a high dam.
export const picOf = (p) => (p.category === 'station' ? 'station' : p.id === 'd2463' ? 'dam' : p.id === 'd2513' ? 'ship' : p.status === 'proposed' ? OF_KIND[p.kind] ?? null : null);
export const picOfKind = (kind) => OF_KIND[kind] ?? null;
export const PLANNED = ['newTown', 'healthGap', 'waterPlant', 'agriHub', 'solar', 'wind', 'sewagePlant', 'researchAgri', 'airportNew'];
// What must stay in sight when a picture is cut wide or square (CSS object-position).
const AT = { clinic: '50% 62%', town: '40% 70%', station: '55% 68%', train: '70% 70%', campus: '45% 60%', farm: '70% 45%', drink: '60% 72%', water: '45% 62%', dam: '50% 60%', solar: '60% 85%', wind: '72% 42%', airport: '45% 62%', airstrip: '38% 50%', ship: '58% 30%', bridge: '40% 38%', tunnel: '45% 62%', street: '50% 60%' };
const VER = 4; // raise it when a picture is taken again

const FILE = { airport: 'airport-hub', airstrip: 'airport' }; // the national airport has its terminal; a small one keeps the plain runway
const file = (key, w) => `assets/pics/${FILE[key] ?? key}-${w}.webp?v=${VER}`;
export const picFile = file;
// An <img> that is only fetched when it is about to be seen (watchPics). Its box has its size from the start.
export const pic = (key, wide = false) => `<img class="pic" data-src="${file(key, 480)}" ${wide ? `data-srcset="${file(key, 480)} 480w, ${file(key, 960)} 960w" sizes="(max-width: 760px) 100vw, 460px"` : ''} alt="${t(`pic.${key}`)}" width="960" height="540" decoding="async" style="object-position:${AT[key]}">`;

// These show the picture only as an example, with nothing to tap: our only 3D airport is the large national one, and a
// small regional one must not seem to get that terminal.
export const lookOnly = (kind) => kind === 'airportNew';

// The large picture on top of a page. `attrs` says what a tap does, `label` names it, `top` is the row of round buttons.
// Without a `label` it is only a picture.
export const cover = (key, { attrs = `data-pic="${key}"`, icon = '', label, top = '' }) => `<div class="cover">
    <${label ? `button class="cover-pic" ${attrs}` : 'div class="cover-pic"'}>${pic(key, true)}<span class="cover-foot"><small>${t('pic.note')}</small>${label ? `<span class="cover-go">${icon}${label}</span>` : ''}</span></${label ? 'button' : 'div'}>${top}</div>`;

// A row of windows, like the side of a train. `wins`: [{ key, attrs, name, sub }]; names must be escaped already.
export const band = (title, wins, { id = '', head = '' } = {}) => (wins.length ? `<section class="band" ${id ? `id="${id}"` : ''} aria-label="${title}">
    ${head || `<h3>${title}</h3>`}
    <ul>${wins.map((w) => `<li><button class="win" ${w.attrs}>${pic(w.key)}<b>${w.name}</b><small>${w.sub ?? ''}</small></button></li>`).join('')}</ul>
    <p>${t('pic.note')}</p></section>` : '');

// Fetch each picture when it comes near the screen, wherever and whenever a page draws one.
export function watchPics(root) {
  const show = (img) => {
    img.onload = () => img.classList.add('in');
    img.onerror = () => img.classList.add('none'); // the plain box stays, the words and the button still work
    if (img.dataset.srcset) img.srcset = img.dataset.srcset;
    img.src = img.dataset.src;
    delete img.dataset.src;
  };
  const seen = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (seen.unobserve(e.target), e.target.dataset.src && show(e.target))), { rootMargin: '160px', scrollMargin: '160px' });
  const find = () => root.querySelectorAll('img.pic[data-src]:not([data-w])').forEach((i) => ((i.dataset.w = ''), seen.observe(i)));
  new MutationObserver(find).observe(root, { childList: true, subtree: true });
  find();
}
