// The windows on the board: where each one sits, which are closed or minimised, which is in front.
// State is immutable and kept in localStorage when the browser allows it; the board works without it.
import { LAYOUTS, IDS, itemOf } from './layout.js';
import { play, settleIn, still } from './motion.js';

const KEY = 'jh-board-v9';   // bump when the default layout changes, so saved boards don't hide it
const SNAP = 8, STEP = 16, BIG_STEP = 64;   // board px
const DRAG_PX = 4, TOP = 104;               // press travel before a drag; room kept above a body for its title bar
const OUT_MS = 200, DOCK_MS = 360, SNAP_MS = 200;   // a close, the trip to or from the dock, a dropped window finding the grid
const TAIL = 1.2;   // a leaving window is taken off the board this far into its spring: all but gone, without waiting out the spring's long rest
const DROP = 8, CLOSED = 0.96, DOCKED = 0.06;       // a closing window sinks this many screen px and shrinks to CLOSED; a minimised one to DOCKED
const ARROWS = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] });

/** @typedef {{ pos: Record<string, Record<string, { x: number, y: number }>>, closed: string[], min: string[] }} BoardState */
/** @type {BoardState} */
const EMPTY = Object.freeze({ pos: Object.freeze({ landscape: Object.freeze({}), portrait: Object.freeze({}) }), closed: Object.freeze([]), min: Object.freeze([]) });

const known = list => (Array.isArray(list) ? list.filter(id => IDS.includes(id)) : []);
/** Stored data is untrusted: keep only known windows and finite numbers. @returns {BoardState} */
function parse(text) {
  const raw = JSON.parse(text ?? 'null');
  if (!raw || typeof raw !== 'object') return EMPTY;
  const places = src => Object.fromEntries(Object.entries(src && typeof src === 'object' ? src : {})
    .filter(([id, p]) => IDS.includes(id) && Number.isFinite(p?.x) && Number.isFinite(p?.y)).map(([id, p]) => [id, { x: p.x, y: p.y }]));
  return { pos: { landscape: places(raw.pos?.landscape), portrait: places(raw.pos?.portrait) }, closed: known(raw.closed), min: known(raw.min) };
}
function load() {
  try { return parse(localStorage.getItem(KEY)); } catch { return EMPTY; }   // storage blocked or corrupt: start from the default board
}
function save(state) {
  try { if (state === EMPTY) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window: the session still works, it just is not remembered */ }
}

/**
 * @param {{ world: HTMLElement, layout: () => 'landscape'|'portrait', zoom: () => number, reduced: () => boolean,
 *   dock: (id: string) => { x: number, y: number }, open: (id: string) => void, announce: (text: string) => void,
 *   onChange: (state: BoardState, what: { kind: string, id?: string }) => void }} opts
 */
export function createWindows({ world, layout, zoom, dock, open, announce, onChange }) {
  let state = load(), top = 1;
  const leaving = new Set();   // windows on their way out: a second press does nothing
  const els = new Map(IDS.map(id => [id, world.querySelector(`#w-${CSS.escape(id)}`)]));
  const isAway = id => state.closed.includes(id) || state.min.includes(id);
  /** @returns {{ x: number, y: number, w: number, h: number }} */
  const rect = id => ({ ...LAYOUTS[layout()].items[id], ...state.pos[layout()][id] });

  const place = () => {
    for (const [id, el] of els) {
      const r = rect(id);
      Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
      el.hidden = isAway(id);
    }
  };
  const commit = (next, what) => { state = next; save(state); place(); onChange(state, what); };
  const front = id => {
    for (const [other, el] of els) el.classList.toggle('is-front', other === id);
    els.get(id).style.zIndex = String(++top);
  };
  /** Kept on the board. */
  const onBoard = (id, x, y) => {
    const b = LAYOUTS[layout()], r = rect(id);
    return { x: Math.min(b.w - r.w, Math.max(0, x)), y: Math.min(b.h - r.h, Math.max(TOP, y)) };
  };
  /** Snapped to the grid and kept on the board. */
  const bounded = (id, x, y) => onBoard(id, Math.round(x / SNAP) * SNAP, Math.round(y / SNAP) * SNAP);
  const moveTo = (id, x, y) => commit({ ...state, pos: { ...state.pos, [layout()]: { ...state.pos[layout()], [id]: bounded(id, x, y) } } }, { kind: 'move', id });

  /** From a window's place to its dock chip, in the window's own px (transform only). */
  const toChip = (el, d) => {
    const box = el.getBoundingClientRect(), z = zoom();
    return { x: (d.x - box.left - box.width / 2) / z, y: (d.y - box.top - box.height / 2) / z };
  };
  /** The window leaves the board: it sinks and fades (close) or shrinks toward its dock chip (minimise). */
  const leave = async (id, list) => {
    if (isAway(id) || leaving.has(id)) return;
    const el = els.get(id), toDock = list === 'min';
    leaving.add(id);
    const ms = toDock ? DOCK_MS : OUT_MS, gone = new Promise(done => setTimeout(done, ms * TAIL));
    await Promise.race([play(el, toDock ? { ...toChip(el, dock(id)), scale: DOCKED, opacity: 0 } : { y: DROP / zoom(), scale: CLOSED, opacity: 0 }, ms), gone]);
    leaving.delete(id);
    commit({ ...state, [list]: [...state[list], id] }, { kind: toDock ? 'min' : 'close', id });
    still(el);
  };
  /** Back on the board: out of its dock chip, or settling in where it was closed. */
  const restore = id => {
    if (!isAway(id)) return;
    const el = els.get(id), from = state.min.includes(id) ? dock(id) : null;
    commit({ ...state, closed: state.closed.filter(x => x !== id), min: state.min.filter(x => x !== id) }, { kind: 'restore', id });
    front(id);
    if (!from) return void settleIn(el, 0, zoom());
    const chip = toChip(el, from);
    play(el, { x: [chip.x, 0], y: [chip.y, 0], scale: [DOCKED, 1], opacity: [0, 1] }, DOCK_MS);
  };

  // drag by the title bar; a press that does not travel stays a click
  let drag = null, swallow = false;
  world.addEventListener('pointerdown', e => {
    const win = e.target.closest('.win');
    if (!win) return;
    front(win.dataset.id);
    if (e.button !== 0 || !e.target.closest('.win__bar') || e.target.closest('.light')) return;
    const r = rect(win.dataset.id);
    drag = { id: win.dataset.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, x: r.x, y: r.y, moved: false, at: r };   // at: where it is held, off the grid
  });
  world.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_PX) return;
    const el = els.get(drag.id);
    if (!drag.moved) { el.setPointerCapture(e.pointerId); el.classList.add('is-dragging'); }
    const at = onBoard(drag.id, drag.x + dx / zoom(), drag.y + dy / zoom());
    drag = { ...drag, moved: true, at };
    el.style.transform = `translate(${at.x - drag.x}px, ${at.y - drag.y}px)`;   // held by transform; its place is set on release
  });
  const drop = e => {
    if (!drag || e.pointerId !== drag.pid) return;
    const { id, moved, at } = drag, el = els.get(id);
    drag = null;
    el.classList.remove('is-dragging');
    if (!moved) return;
    swallow = true;
    setTimeout(() => { swallow = false; });
    moveTo(id, at.x, at.y);
    const to = rect(id);   // on the grid: the window settles the last few px there
    el.style.transform = '';
    play(el, { x: [at.x - to.x, 0], y: [at.y - to.y, 0] }, SNAP_MS);
  };
  world.addEventListener('pointerup', drop);
  world.addEventListener('pointercancel', drop);

  world.addEventListener('click', e => {
    if (swallow) return e.preventDefault();
    const win = e.target.closest('.win');
    if (!win) return;
    const id = win.dataset.id, act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'close') return leave(id, 'closed');
    if (act === 'min') return leave(id, 'min');
    // the zoom light, the title, or anywhere on a window that is not opened yet
    if (act || (!win.classList.contains('is-open') && e.target.closest('.win__body'))) open(id);
  });
  world.addEventListener('focusin', e => { const win = e.target.closest('.win'); if (win) front(win.dataset.id); });
  world.addEventListener('keydown', e => {
    const dir = ARROWS[e.key], win = e.target.closest('.win');
    if (!dir || !e.shiftKey || !win || !e.target.closest('.win__bar')) return;
    e.preventDefault();
    const id = win.dataset.id, r = rect(id), step = e.altKey ? BIG_STEP : STEP;
    moveTo(id, r.x + dir[0] * step, r.y + dir[1] * step);
    announce(`Moved ${itemOf(id).name}`);
  });

  place();
  front(IDS[0]);
  return {
    get state() { return state; },
    get pristine() { return state === EMPTY; },
    els, rect, place, front, isAway, restore,
    /** The windows that were built after first paint settle in, one after another (the page's entrance). */
    enter: ids => ids.forEach((id, i) => settleIn(els.get(id), i, zoom())),
    reset: () => {
      const back = IDS.filter(isAway);
      commit(EMPTY, { kind: 'reset' });
      back.forEach((id, i) => settleIn(els.get(id), i, zoom()));
    },
  };
}
