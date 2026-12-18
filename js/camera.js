// The board camera. State is an immutable { x, y, z }: a board point p shows at p * z + (x, y).
// Pure helpers first, then one controller that turns pointer, wheel and pinch input into camera moves.
import { moves, run } from './motion.js';

/** @typedef {{ x: number, y: number, z: number }} Cam */
/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {{ top: number, right: number, bottom: number, left: number }} Pad */

export const MAX_Z = 2;
const DRAG_PX = 4;          // travel before a press becomes a pan (below it, the click goes through)
const FLY_MS = 600, ZOOM_MS = 240, BACK_MS = 360;   // a flight, a zoom step, the spring back from past the edge
const WHEEL_ZOOM = 0.01;
const EDGE = 1 / 3;         // the share of the view that may be empty past an edge of the board
const BAND = 1 / 4;         // the share of the view a drag can pull past that, at most
const PULL = 0.55;          // how soon the pull stiffens
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** @returns {Cam} */
export const cam = (x, y, z) => Object.freeze({ x, y, z });
/** @param {Cam} c @returns {Cam} */
export const pan = (c, dx, dy) => cam(c.x + dx, c.y + dy, c.z);
/** Zoom by a factor, keeping the board point under (px, py) where it is. @returns {Cam} */
export function zoomAt(c, factor, px, py, minZ) {
  const z = clamp(c.z * factor, minZ, MAX_Z), k = z / c.z;
  return cam(px - (px - c.x) * k, py - (py - c.y) * k, z);
}
/** The camera that fits a board rectangle inside the view, centred within the padding. @returns {Cam} */
export function fit(rect, view, pad, maxZ = MAX_Z) {
  const w = view.w - pad.left - pad.right, h = view.h - pad.top - pad.bottom;
  const z = Math.min(maxZ, w / rect.w, h / rect.h);
  return cam(pad.left + (w - rect.w * z) / 2 - rect.x * z, pad.top + (h - rect.h * z) / 2 - rect.y * z, z);
}
/** Between two cameras: the view centre moves in a line, the zoom changes by ratio. @returns {Cam} */
export function mix(a, b, t, view) {
  const cx = c => (view.w / 2 - c.x) / c.z, cy = c => (view.h / 2 - c.y) / c.z;
  const z = a.z * (b.z / a.z) ** t;
  return cam(view.w / 2 - (cx(a) + (cx(b) - cx(a)) * t) * z, view.h / 2 - (cy(a) + (cy(b) - cy(a)) * t) * z, z);
}
/** @typedef {{ x: [number, number], y: [number, number] }} Limits the camera x and y a view may take at one zoom */
/**
 * How far the camera may go at zoom z: at most EDGE of the view is empty past any edge of rect (when rect is
 * smaller than that leaves room for, it stays whole inside the view). Where fit() would centre rect is always allowed.
 * @param {Rect} rect @param {{ w: number, h: number }} view @param {Pad} pad @returns {Limits}
 */
export function limitsAt(rect, view, pad, z) {
  const axis = (r0, size, v, p0, p1) => {
    const a = v * EDGE - r0 * z, b = v * (1 - EDGE) - (r0 + size) * z, c = p0 + (v - p0 - p1 - size * z) / 2 - r0 * z;
    return [Math.min(a, b, c), Math.max(a, b, c)];
  };
  return { x: axis(rect.x, rect.w, view.w, pad.left, pad.right), y: axis(rect.y, rect.h, view.h, pad.top, pad.bottom) };
}
/** @param {Cam} c @param {Limits} lim @returns {Cam} */
export const clampTo = (c, lim) => cam(clamp(c.x, lim.x[0], lim.x[1]), clamp(c.y, lim.y[0], lim.y[1]), c.z);
/** Past the limits the camera follows less and less, never further than BAND of the view. @returns {Cam} */
export function rubber(c, lim, view) {
  const k = clampTo(c, lim), band = (over, max) => Math.sign(over) * max * (1 - 1 / (Math.abs(over) * PULL / max + 1));
  return cam(k.x + band(c.x - k.x, view.w * BAND), k.y + band(c.y - k.y, view.h * BAND), c.z);
}
/** Board px the view can show past rect on each axis at zoom z, a full pull included: what the ground has to cover. */
export function reach(rect, lim, view, z) {
  const past = ([lo, hi], r0, size, v) => Math.max((hi + v * BAND) / z + r0, (v - lo + v * BAND) / z - r0 - size);
  return { x: past(lim.x, rect.x, rect.w, view.w), y: past(lim.y, rect.y, rect.h, view.h) };
}
/** The board rectangle the view shows. @returns {Rect} */
export const visible = (c, view) => ({ x: -c.x / c.z, y: -c.y / c.z, w: view.w / c.z, h: view.h / c.z });

/**
 * @param {HTMLElement} el the element that receives input (the whole board)
 * @param {{ onChange: (c: Cam) => void, minZ: () => number, bounds: () => { rect: Rect, pad: Pad } }} opts
 *   bounds: the board rectangle the view has to stay on, and the padding fit() centres within
 */
export function createCamera(el, { onChange, minZ, bounds }) {
  let state = cam(0, 0, 1), flight = null, land = null;
  const view = () => ({ w: el.clientWidth, h: el.clientHeight });
  const limits = z => { const { rect, pad } = bounds(); return limitsAt(rect, view(), pad, z); };
  const inside = c => clampTo(c, limits(c.z));
  const stop = () => { flight?.stop(); flight = null; land?.(); land = null; };
  const put = next => { state = next; onChange(state); };
  const set = next => put(inside(next));   // every move but a drag's pull lands inside the limits

  /** A spring to a camera inside the limits. @param {Cam} to @param {number} [ms] @returns {Promise<void>} resolves when the flight lands or is cut */
  const flyTo = (to, ms = FLY_MS) => new Promise(done => {
    stop();
    const end = inside(to);
    if (!moves() || ms <= 0) { put(end); return done(); }
    const from = state, v = view();
    land = done;
    flight = run(ms, t => put(mix(from, end, t, v)), () => { put(end); flight = null; land = null; done(); });
  });

  // pointers: one drags the board, two pinch it
  const pts = new Map();
  let dragging = false, swallow = false, free = state;   // free: where the drag would be with no limits
  const local = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const spread = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };

  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('[data-nopan]')) return;
    // a mouse press inside an opened window selects text; touch still pans there, which is how a tall window is read
    if (e.pointerType === 'mouse' && e.target.closest('.win.is-open .win__body')) return;
    const [x, y] = local(e);
    pts.set(e.pointerId, { x, y, sx: x, sy: y });
    if (pts.size === 2) dragging = true;
  });
  el.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const [x, y] = local(e);
    if (!dragging && Math.hypot(x - p.sx, y - p.sy) < DRAG_PX) return;
    if (!dragging) { dragging = true; stop(); free = state; el.setPointerCapture(e.pointerId); el.classList.add('is-panning'); }
    if (pts.size === 2) {
      const before = spread();
      pts.set(e.pointerId, { ...p, x, y });
      const after = spread();
      set(zoomAt(pan(state, after.x - before.x, after.y - before.y), after.d / before.d, after.x, after.y, minZ()));
      free = state;
    } else {
      free = pan(free, x - p.x, y - p.y);
      put(rubber(free, limits(free.z), view()));   // past the edge the board resists
      pts.set(e.pointerId, { ...p, x, y });
    }
  });
  const lift = e => {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size) return;
    swallow = dragging && e.type === 'pointerup';
    dragging = false;
    el.classList.remove('is-panning');
    setTimeout(() => { swallow = false; });
    const back = inside(state);
    if (back.x !== state.x || back.y !== state.y) flyTo(back, BACK_MS);   // let go past the edge: back inside
  };
  el.addEventListener('pointerup', lift);
  el.addEventListener('pointercancel', lift);
  // the click that ends a pan is not a click on whatever sat under the pointer
  el.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); } }, true);

  el.addEventListener('wheel', e => {
    e.preventDefault();
    stop();
    const [x, y] = local(e);
    set(e.ctrlKey || e.metaKey ? zoomAt(state, Math.exp(-e.deltaY * WHEEL_ZOOM), x, y, minZ()) : pan(state, -e.deltaX, -e.deltaY));
  }, { passive: false });

  return {
    get state() { return state; },
    view, set: next => { stop(); set(next); }, flyTo, stop,
    /** zoom by a factor around the centre of the view */
    zoomBy: factor => { const v = view(); return flyTo(zoomAt(state, factor, v.w / 2, v.h / 2, minZ()), ZOOM_MS); },
  };
}

// self-check (?selfcheck): fitting then reading back the visible rectangle contains the target, and a zoom keeps its anchor
if (new URLSearchParams(location.search).has('selfcheck')) {
  const view = { w: 1000, h: 600 }, r = { x: 100, y: 50, w: 400, h: 400 };
  const c = fit(r, view, { top: 0, right: 0, bottom: 0, left: 0 });
  const v = visible(c, view);
  console.assert(c.z === 1.5 && v.x <= r.x && v.y <= r.y && v.x + v.w >= r.x + r.w, 'fit contains the rectangle');
  const zc = zoomAt(c, 2, 300, 200, 0.1);
  console.assert(Math.abs((300 - zc.x) / zc.z - (300 - c.x) / c.z) < 1e-9 && zc.z === MAX_Z, 'zoom keeps the anchor and clamps');
  console.assert(mix(c, zc, 1, view).z === zc.z, 'mix ends on the target');
  const none = { top: 0, right: 0, bottom: 0, left: 0 }, lim = limitsAt(r, view, none, 1), far = cam(-5000, 5000, 1), held = clampTo(far, lim), pulled = rubber(far, lim, view);
  console.assert(clampTo(fit(r, view, none), limitsAt(r, view, none, 1.5)).x === c.x && clampTo(fit(r, view, { ...none, bottom: 300 }, 1), limitsAt(r, view, { ...none, bottom: 300 }, 1)).y === fit(r, view, { ...none, bottom: 300 }, 1).y, 'a fitted camera is inside the limits');
  console.assert(Math.abs(held.x + r.x + r.w - view.w * (1 - EDGE)) < 1e-9 && Math.abs(held.y + r.y - view.h * EDGE) < 1e-9, 'a far camera is held with a third of the view empty');
  console.assert(pulled.x < held.x && pulled.x > held.x - view.w * BAND && pulled.y > held.y && pulled.y < held.y + view.h * BAND, 'a pull past the edge is short and bounded');
  const seen = reach(r, lim, view, 1);
  console.assert(-(pulled.x) + view.w <= r.x + r.w + seen.x && -pulled.y >= r.y - seen.y, 'the reach covers the furthest pull');
}
