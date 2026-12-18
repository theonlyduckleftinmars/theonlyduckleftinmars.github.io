// The board: the camera, which window is opened, keyboard, the URL hash and the control bar.
import { LAYOUTS, IDS, itemOf, layoutName } from './layout.js';
import { windowHTML, aboutRest, shot, esc } from './render.js';
import { PORTRAIT, PHOTOS, PROJECTS } from './content.js';
import { createCamera, fit, limitsAt, reach } from './camera.js';
import { createWindows } from './windows.js';
import { initCopy } from './contact.js';
import { initProjects } from './projects.js';
import { initLock } from './lock.js';
import { mountNameFill } from './namefill.js';
import { createGround } from './ground.js';
import { moves, play } from './motion.js';

const ENTER_HOLD_MS = 1000, ENTER_FLY_MS = 700;
const OPEN_MAX_Z = 1.5;                  // a small window is not blown up past this when flown into
const FULL_BAR = 168, FULL_BAR_TOUCH = 300, SHORT_BAR = 136;   // screen px a title bar needs with and without its lights, at least
// bar px a bar needs beyond its title's text, beside the lights and alone (styles/board.css: .chrome padding and its two column gaps, .win__title padding, .lights; 2 to spare)
const LIGHTS_ROOM = 125, LIGHTS_ROOM_TOUCH = 174, TITLE_ROOM = 62;
const BAR_MAX_K = 2.5;                   // a title bar never grows past the room the layout leaves above a window
const ZOOM_STEP = 1.25;
const CHIP_MS = 200, CHIP_H = 44;        // a dock chip popping in; its height, for where the next one will appear
const EGG_DOOR = { x: -2600, half: 22 }; // the egg's door, left of the board (styles/egg.css): in reach only while the flag is on
const HOME = 'about';                    // the window the entrance starts on; it holds the contact block the bar flies to
const $ = (sel, root = document) => root.querySelector(sel);
const coarse = matchMedia('(pointer: coarse)');

// the easter egg is behind a flag (EGG in index.html's <head>): while it is off, none of its modules load
const egg = document.documentElement.dataset.egg === 'on' ? await import('./egg/egg.js') : null;
const escaped = egg ? await egg.whileTrapped() : false;   // at once, unless a saved maze holds the visitor (js/egg/egg.js)
// the lock (data-lock on <html>): only the ground shows, at the overview, behind a password box nothing opens (js/lock.js)
const locked = document.documentElement.dataset.lock === 'on';

const board = $('#board'), world = $('#world'), groundEl = $('#ground'), hud = $('#hud'), live = $('#live');
const plane = $('#ground-plane'), ground = createGround($('#ground-field'), $('#motion'));
// the gradient reaches as far past the windows as the camera can ever show (furthest out, pulled to the limit), so its fade-out is never in view
const placeField = () => { const z = minZ(), v = camera.view(), { rect, pad: p } = bounds(); const b = { x: 0, y: 0, w: layout().w, h: layout().h }; ground.place(b, reach(b, limitsAt(rect, v, p, z), v, z)); };
$('.about__top').insertAdjacentHTML('afterbegin', `<img class="avatar" src="${PORTRAIT}" alt="Avatar of Jose Hernandez" width="460" height="460" decoding="async" draggable="false">`);
$('#about-rest').insertAdjacentHTML('beforeend', aboutRest());
$('#about-rest').inert = true;   // until About is opened (setOpen)
world.insertAdjacentHTML('beforeend', [...PHOTOS, ...PROJECTS].map(windowHTML).join(''));
initCopy({ email: $('#contact-email'), copy: $('#contact-copy'), status: $('#contact-status') });

let name = layoutName(), openId = null;
const layout = () => LAYOUTS[name];
const useLayout = () => { name = layoutName(); world.dataset.layout = name; };
useLayout();
const announce = text => { live.textContent = text; };
const setHash = id => history.replaceState(null, '', id ? `#${id}` : location.pathname + location.search);
const titleOf = id => $('.win__title', wins.els.get(id));
const hashId = () => { const id = decodeURIComponent(location.hash.slice(1)); return IDS.includes(id) ? id : null; };

// camera targets: the whole board, or one window under its title bar and clear of the control bar
const barH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-h'));
let padNow = null;   // measured once per resize or dock change, not on every pointer move
const pad = () => (padNow ??= (g => ({ top: 16, right: g, bottom: innerHeight - hud.getBoundingClientRect().top + 16, left: g }))(innerWidth <= 720 ? 8 : 32));
// the view stays on the windows: every place a window can sit (the layout's board), plus the egg's door while its flag is on
const bounds = () => { const b = layout(), x = egg ? EGG_DOOR.x - EGG_DOOR.half : 0; return { rect: { x, y: 0, w: b.w - x, h: b.h }, pad: pad() }; };
const minZ = () => Math.min(0.25, fitAll().z * 0.9);
const fitAll = () => fit({ x: 0, y: 0, w: layout().w, h: layout().h }, camera.view(), pad());
const fitWin = (id, maxZ = OPEN_MAX_Z) => {
  const p = pad(), v = camera.view(), r = wins.rect(id), top = p.top + barH() + 8;
  // an upright window taller than the view is fitted by width and read by panning down
  const h = r.h > r.w ? Math.min(r.h, r.w * (v.h - top - p.bottom) / (v.w - p.left - p.right)) : r.h;
  return fit({ ...r, h }, v, { ...p, top }, maxZ);
};

// each title's text width in bar px, from the canvas (it matches the rendered text in Chrome and WebKit); again once the web font is in
let titleW = new Map();
const measureTitles = () => {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return;
  titleW = new Map([...wins.els.keys()].map(id => { const t = titleOf(id); ctx.font = getComputedStyle(t).font; return [id, ctx.measureText(t.textContent).width]; }));
};

function onCamera(c) {
  world.style.transform = `translate3d(${c.x}px, ${c.y}px, 0) scale(${c.z})`;
  plane.style.transform = world.style.transform;   // the gradient lives on the board, so it moves with it
  // title bars keep their screen size; a window too narrow on screen for its title beside the lights shows its title alone, whole.
  // Never a window opened to the screen's width: it keeps its lights, and a title too long for them is cut short.
  const touch = coarse.matches, inv = 1 / c.z, p = pad(), widest = innerWidth - p.left - p.right - 1;
  for (const [id, el] of wins.els) {
    const w = wins.rect(id).w, text = titleW.get(id) ?? 0;
    const full = Math.min(widest, Math.max(touch ? FULL_BAR_TOUCH : FULL_BAR, text + (touch ? LIGHTS_ROOM_TOUCH : LIGHTS_ROOM)));
    const far = inv > w / full;
    el.style.setProperty('--k', String(Math.min(BAR_MAX_K, far ? Math.min(inv, w / Math.max(SHORT_BAR, text + TITLE_ROOM)) : inv)));
    el.classList.toggle('is-far', far);
  }
  world.style.setProperty('--inv', String(inv));   // for the one thing on the board that keeps its screen size without a title bar
  $('#zoom-level').textContent = `${Math.round(c.z * 100)}%`;
  // the dot grid follows the camera, doubling its step when the dots would crowd
  groundEl.style.setProperty('--gs', `${32 * c.z * 2 ** Math.max(0, Math.ceil(Math.log2(14 / (32 * c.z))))}px`);
  groundEl.style.setProperty('--gx', `${c.x}px`);
  groundEl.style.setProperty('--gy', `${c.y}px`);
}

const camera = createCamera(board, { onChange: onCamera, minZ, bounds });
placeField();

const wins = createWindows({
  world, layout: () => name, zoom: () => camera.state.z,
  // where a window's dock chip is, or where it is about to appear: above the bar, in the middle
  dock: id => { const r = ($(`[data-restore="${CSS.escape(id)}"]`) ?? hud).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.height > CHIP_H ? r.top - CHIP_H / 2 : r.top + r.height / 2 }; },
  open: id => open(id), announce, onChange: onWindows,
});
measureTitles();
document.fonts.ready.then(() => { measureTitles(); onCamera(camera.state); });
const projects = initProjects(world, { announce });   // after the windows: a press on a thumbnail has flown to its window by the time its details show

function setOpen(id) {
  for (const [other, el] of wins.els) {
    el.classList.toggle('is-open', other === id);
    const rest = $('.about__rest', el);   // About's links wait until it is opened; its name always feels the pointer, and a project's thumbnail is always live
    if (rest) rest.inert = other !== id;
  }
  openId = id;
  document.body.classList.toggle('has-open', id !== null);
}

/** Fly into a window (restoring it first if it was closed or minimised). */
function open(id, { animate = true } = {}) {
  if (!IDS.includes(id)) return;
  wins.restore(id);
  setOpen(id);
  wins.front(id);
  camera.flyTo(fitWin(id), animate ? undefined : 0);
  setHash(id);
  $('.win__body', wins.els.get(id)).focus({ preventScroll: true });
  announce(`${itemOf(id).name}, ${IDS.indexOf(id) + 1} of ${IDS.length}`);
}

/** The bar's Contact: into About, with its contact block in view (a phone's About is taller than the screen) and holding focus. */
function toContact() {
  open(HOME);
  const c = fitWin(HOME), r = wins.rect(HOME), floor = innerHeight - pad().bottom, over = (r.y + r.h) * c.z + c.y - floor;
  if (over > 0) camera.flyTo({ ...c, y: c.y - over });
  $('#contact').focus({ preventScroll: true });
}

/** Back out to the whole board; focus returns to the window that was opened. quiet: no announcement (leaving the maze). */
function overview({ animate = true, quiet = false } = {}) {
  const id = openId;
  setOpen(null);
  if (id && !wins.isAway(id)) titleOf(id).focus({ preventScroll: true });   // before the flight: focus must not start one of its own
  camera.flyTo(fitAll(), animate ? undefined : 0);
  setHash('');
  if (!quiet) announce('Board overview');
}

function step(dir) {
  const ids = IDS.filter(id => !wins.isAway(id));
  if (!ids.length) return;
  const i = ids.indexOf(openId);
  open(ids[i < 0 ? (dir > 0 ? 0 : ids.length - 1) : (i + dir + ids.length) % ids.length]);
}

function onWindows(state, { kind, id }) {
  $('#dock').innerHTML = state.min.map(m => `<button class="dock__chip" type="button" data-restore="${m}" aria-label="Restore ${esc(itemOf(m).name)}"><svg class="ico" aria-hidden="true"><use href="#i-up"/></svg>${esc(itemOf(m).name)}</button>`).join('');
  $('#reset').hidden = wins.pristine;
  padNow = null;
  if (kind === 'move') return onCamera(camera.state);
  if (kind === 'restore') return;
  if (id && id === openId) overview();
  if (kind === 'close') { $('#reset').focus(); announce(`Closed ${itemOf(id).name}. Reset board brings it back.`); }
  if (kind === 'min') { const chip = $(`[data-restore="${CSS.escape(id)}"]`); play(chip, { opacity: [0, 1], scale: [0.9, 1] }, CHIP_MS); chip.focus(); announce(`Minimised ${itemOf(id).name}`); }
  if (kind === 'reset') { projects.reset(); overview(); $('#fit').focus(); announce('Board reset'); }
}

document.addEventListener('click', e => {
  const el = e.target.closest('#zoom-in, #zoom-out, #fit, #reset, #contact-go, [data-restore], .skip');
  if (!el) return;
  if (el.id === 'zoom-in') return camera.zoomBy(ZOOM_STEP);
  if (el.id === 'zoom-out') return camera.zoomBy(1 / ZOOM_STEP);
  if (el.id === 'fit') return overview();
  if (el.id === 'reset') return wins.reset();
  if (el.dataset.restore) { const id = el.dataset.restore; wins.restore(id); return titleOf(id).focus({ preventScroll: true }); }
  if (el.matches('.skip')) { e.preventDefault(); return open(PROJECTS[0].id); }
  toContact();
});

document.addEventListener('keydown', e => {
  if (locked || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape') {   // out of a project's details first, then out to the board
    const win = e.target.closest?.('.win') ?? wins.els.get(openId);
    return projects.showing(win) ? projects.back(win) : overview();
  }
  if (e.shiftKey && e.key !== '+') return;                       // Shift + arrows move a window
  if (e.key === 'ArrowRight') return step(1);
  if (e.key === 'ArrowLeft') return step(-1);
  if (e.key === '+' || e.key === '=') return camera.zoomBy(ZOOM_STEP);
  if (e.key === '-') return camera.zoomBy(1 / ZOOM_STEP);
  if (e.key === '0' || e.key.toLowerCase() === 'f') overview();
});

// keyboard focus on a window that is out of view brings it into view at the current zoom
world.addEventListener('focusin', e => {
  const win = e.target.closest('.win');
  if (!win || win.dataset.id === openId || !e.target.matches(':focus-visible')) return;
  const r = win.getBoundingClientRect(), p = pad();
  if (r.left >= 0 && r.right <= innerWidth && r.top >= barH() && r.bottom <= innerHeight - p.bottom + 16) return;
  camera.flyTo(fitWin(win.dataset.id, camera.state.z));
});

function route(animate) {
  const id = hashId();
  if (id) return open(id, { animate });
  if (openId) overview({ animate });
}
addEventListener('hashchange', () => { if (!locked) route(true); });
addEventListener('resize', () => {
  useLayout();
  padNow = null;
  placeField();
  wins.place();
  camera.set(openId ? fitWin(openId) : fitAll());
});

// entrance, once: close on About, then out to the whole board as the other windows settle in; any input skips the hold
onWindows(wins.state, { kind: 'restore' });
if (locked) { camera.set(fitAll()); initLock($('#lock'), announce); }
else if (escaped) overview({ animate: false, quiet: true });   // out of the maze: the whole board, whatever the URL said
else if (hashId()) route(false);
else if (!moves()) camera.set(fitAll());
else {
  const late = IDS.filter(id => id !== HOME);   // built above, never painted yet: hidden until they settle in
  for (const id of late) wins.els.get(id).style.opacity = '0';
  camera.set(fitWin(HOME));
  let waiting = true;
  const timer = setTimeout(() => { waiting = false; wins.enter(late); camera.flyTo(fitAll(), ENTER_FLY_MS); }, ENTER_HOLD_MS);
  const skip = () => { if (waiting) { waiting = false; clearTimeout(timer); camera.set(fitAll()); wins.enter(late); } };
  for (const type of ['pointerdown', 'wheel', 'keydown']) addEventListener(type, skip, { capture: true, once: true });
}
egg?.initEgg({ world, overview: () => overview({ animate: false, quiet: true }) });

// the grainy gradient and the name's fill arrive after first paint (the plain near-black and the white name are already there)
const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const idle = cb => ('requestIdleCallback' in window ? requestIdleCallback(cb, { timeout: 1200 }) : setTimeout(cb, 200));
idle(() => {
  try { ground.mount(token); ground.follow(mountNameFill($('#name'), token)); }
  catch (err) { console.warn('Background or name fill not started; the plain ground and the white name stay.', err); }
});
