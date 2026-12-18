// Motion (motion.dev; vendor/motion.js, a classic script that runs before the modules): every spring on the page.
// A spring here never passes its mark (bounce 0), and only transform and opacity move. Without the library, or
// when the visitor asks for less motion, nothing is animated and everything is simply where it ends up.
const lib = window.Motion;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export const IN_MS = 320, STAGGER_MS = 60;   // a window settling in, and the gap between one and the next
const RISE = 16;                             // screen px a window rises as it settles

/** True when things may move. */
export const moves = () => Boolean(lib) && !reduced.matches;
/** @param {number} ms the time the spring takes to look arrived @param {object} [more] other Motion options */
export const spring = (ms, more) => ({ type: 'spring', bounce: 0, visualDuration: ms / 1000, ...more });

/** Animate with a spring; resolves when it rests (at once when nothing may move). @returns {Promise<void>} */
export function play(target, keyframes, ms, more) {
  if (!moves()) return Promise.resolve();
  return new Promise(done => lib.animate(target, keyframes, spring(ms, more)).then(done, done));
}
/** A number from 0 to 1 on a spring. @returns {{ stop: () => void }} */
export const run = (ms, onUpdate, onComplete) => lib.animate(0, 1, spring(ms, { restDelta: 0.0005, restSpeed: 0.0005, onUpdate, onComplete }));

/** A window arriving: it fades in, rises and grows the last little bit. i staggers a group; zoom keeps the rise in screen px. */
export const settleIn = (el, i = 0, zoom = 1) => play(el, { opacity: [0, 1], y: [RISE / zoom, 0], scale: [0.98, 1] }, IN_MS, { delay: i * STAGGER_MS / 1000 });
/** Back to rest with nothing left over (a window that left keeps no shrink or fade for its return). */
export function still(el) {
  if (lib) lib.animate(el, { x: 0, y: 0, scale: 1, opacity: 1 }, { duration: 0 });
}
