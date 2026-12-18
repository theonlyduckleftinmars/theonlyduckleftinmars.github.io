// The maze game: where you stand, the four moves, and the loop that redraws the view.
// Nothing here is named or announced: no text, no labels, no way out but the exit.
import { buildMaze, advance, tileAt, validPose, DIRS, EXIT } from './maze.js';
import { createView } from './view.js';

const MOVE_MS = 180, BUMP_MS = 140, BUMP = 0.1;   // a step or turn; the nudge against a wall, in tiles
const GRAIN_MS = 33;                               // standing still still redraws (grain, the lamp's flicker, breathing)
const QUARTER = Math.PI / 2;
const KEYS = Object.freeze({
  ArrowUp: 'forward', w: 'forward', ArrowDown: 'back', s: 'back',
  ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
});
const PAD = ['left', 'forward', 'right', 'back'];
const ease = t => t * t * (3 - 2 * t);
const eyeOf = pose => ({ x: pose.x + 0.5, y: pose.y + 0.5, a: pose.dir * QUARTER });

/**
 * @param {{ seed: number, at?: unknown, onMove: (pose: import('./maze.js').Pose) => void, onExit: () => void }} opts
 *   `at` is a saved pose (untrusted); anything else starts at the maze's start
 * @returns {{ destroy: () => void }}
 * @throws when the view cannot be created
 */
export function createGame({ seed, at, onMove, onExit }) {
  const maze = buildMaze(seed);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.createElement('div');
  root.className = 'maze';
  root.innerHTML = `<canvas class="maze__view" aria-hidden="true"></canvas>
<div class="maze__pad" aria-hidden="true">${PAD.map(act => `<button class="maze__key maze__key--${act}" type="button" tabindex="-1" data-act="${act}"><svg class="ico" aria-hidden="true"><use href="#i-up"/></svg></button>`).join('')}</div>`;
  document.body.append(root);

  let view;
  try { view = createView(root.firstElementChild, maze); } catch (err) { root.remove(); throw err; }

  let pose = validPose(maze, at) ? Object.freeze({ x: at.x, y: at.y, dir: at.dir }) : maze.start;
  let tween = null, raf = 0, out = false;

  const frame = now => {
    raf = 0;
    if (document.hidden) return;
    let eye = eyeOf(pose);
    if (tween) {
      const t = Math.min(1, (now - tween.t0) / tween.ms);
      eye = tween.at(t);
      if (t >= 1) { const { done } = tween; tween = null; done?.(); }
    }
    view.draw(eye, now / 1000);
    if (tween) raf = requestAnimationFrame(frame);
  };
  const redraw = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const run = (ms, at, done) => { tween = { t0: performance.now(), ms, at, done }; redraw(); };

  function act(name) {
    if (tween || out) return;   // one move at a time
    const from = eyeOf(pose), next = advance(maze, pose, name), still = reduced.matches;
    if (next === pose) {        // a wall: lean into it and back
      const [dx, dy] = DIRS[pose.dir], k = name === 'back' ? -BUMP : BUMP;
      if (!still) run(BUMP_MS, t => ({ ...from, x: from.x + dx * k * Math.sin(Math.PI * t), y: from.y + dy * k * Math.sin(Math.PI * t) }));
      return;
    }
    const turn = name === 'left' ? -QUARTER : name === 'right' ? QUARTER : 0;
    const to = { ...eyeOf(next), a: from.a + turn };   // turn the short way, also across north
    pose = next;
    out = tileAt(maze, pose.x, pose.y) === EXIT;
    if (!out) onMove(pose);
    const done = out ? onExit : undefined;
    if (still) { redraw(); done?.(); return; }
    run(MOVE_MS, t => { const e = ease(t); return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, a: from.a + turn * e }; }, done);
  }

  // every key stops here while the maze is up: the board behind must not hear them, and Esc does nothing
  const onKey = e => {
    e.stopPropagation();
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const name = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!name) return;
    e.preventDefault();
    act(name);
  };
  const onPad = e => { const key = e.target.closest('[data-act]'); if (key) act(key.dataset.act); };
  const grain = setInterval(() => { if (!tween && !reduced.matches) redraw(); }, GRAIN_MS);

  addEventListener('keydown', onKey, true);
  addEventListener('resize', redraw);
  document.addEventListener('visibilitychange', redraw);
  root.addEventListener('click', onPad);
  root.addEventListener('mousedown', e => e.preventDefault());   // the unnamed keys never take focus
  onMove(pose);
  redraw();

  return {
    destroy: () => {
      clearInterval(grain);
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey, true);
      removeEventListener('resize', redraw);
      document.removeEventListener('visibilitychange', redraw);
      view.destroy();
      root.remove();
    },
  };
}
