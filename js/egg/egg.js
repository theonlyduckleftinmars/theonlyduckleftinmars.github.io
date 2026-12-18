// The easter egg: a door far to the left of the board, the maze behind it, and the trap that survives a refresh.
// While 'jh-maze' is in localStorage the portfolio never renders: a refresh shows a 404 for two seconds, then
// the maze again. Walking out of the exit removes the key; so does clearing the site's data. Nothing else does.
// The inline script at the top of index.html sets html.egg-404 before the first paint.
import { canRender } from './view.js';

const KEY = 'jh-maze', VERSION = 1;
const HOLD_404_MS = 2000, FADE_MS = 260;
const html = document.documentElement;
const ON = html.dataset.egg === 'on';   // the feature flag, set by the inline script in index.html's <head>; off: nothing here runs or touches storage
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(done => setTimeout(done, ms));
const painted = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));

/** Stored data is untrusted: only a version-1 record with an integer seed counts (game.js checks the position). */
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return raw?.v === VERSION && Number.isInteger(raw.seed) ? raw : null;
  } catch { return null; }   // storage blocked or corrupt: there is no trap
}
function save(seed, pose) {
  try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, seed, x: pose.x, y: pose.y, dir: pose.dir })); } catch { /* private window: the maze still runs, it just does not survive a refresh */ }
}
function clear() {
  try { localStorage.removeItem(KEY); } catch { /* nothing was stored */ }
}

// a black sheet over everything: the only transition in or out
let veil = null;
async function fade(on) {
  if (on) { veil = document.createElement('div'); veil.className = 'egg-veil'; document.body.append(veil); veil.getBoundingClientRect(); }
  if (!veil) return;
  veil.classList.toggle('is-on', on);
  await wait(reduced.matches ? 0 : FADE_MS);
  if (!on) { veil.remove(); veil = null; }
}

/** Everything that is not the maze is hidden and inert while it runs. */
function setBehind(inert) {
  for (const el of document.body.children) if (!el.matches('.maze, .egg-veil')) el.toggleAttribute('inert', inert);
  html.classList.toggle('egg-game', inert);
}

/** Runs the maze until the visitor walks out of it. Rejects if it cannot start. */
async function play(seed, at, shown = () => {}) {
  const { createGame } = await import('./game.js');
  let game = null;
  try {
    await new Promise(left => {
      game = createGame({ seed, at, onMove: pose => save(seed, pose), onExit: left });
      setBehind(true);
      html.classList.remove('egg-404');
      shown();
    });
    clear();
    await fade(true);
  } finally {
    game?.destroy();
    setBehind(false);
  }
}

/**
 * Holds the page while a saved maze traps the visitor: the 404, then the maze, until they walk out.
 * @returns {Promise<boolean>} at once with false when there is no trap; true once it has been left
 */
export async function whileTrapped() {
  if (!ON || !html.classList.contains('egg-404')) return false;
  const saved = load();
  import('./game.js').catch(() => {});   // warm it during the 404; play() reports a failure
  await painted();
  await wait(HOLD_404_MS);
  try {
    if (saved) await play(saved.seed, saved);
  } catch (err) {
    console.warn('maze: could not resume, letting the visitor go', err);
  }
  clear();   // also frees a visitor whose record is corrupt or whose browser cannot draw the maze
  html.classList.remove('egg-404');
  document.title = html.dataset.title ?? document.title;
  painted().then(() => fade(false));
  return true;
}

/**
 * Puts the door on the board. Pointer only, and unnamed on purpose: assistive tech and the Tab order never meet it.
 * @param {{ world: HTMLElement, overview: () => void }} opts overview shows the whole board, without a flight
 */
export function initEgg({ world, overview }) {
  if (!ON || !canRender()) return;
  world.insertAdjacentHTML('beforeend', '<button class="egg-door" type="button" tabindex="-1" aria-hidden="true" data-nopan></button>');
  const door = world.lastElementChild;
  let busy = false;
  door.addEventListener('mousedown', e => e.preventDefault());   // a press must not focus what assistive tech cannot see
  door.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    try {
      await fade(true);
      document.activeElement?.blur();
      await play(seed, null, () => fade(false));
    } catch (err) {
      clear();
      console.warn('maze: could not start', err);
    }
    overview();
    await fade(false);
    busy = false;
  });
}

if (ON && new URLSearchParams(location.search).has('selfcheck')) import('./maze.js');   // run the maze's own checks without entering it
