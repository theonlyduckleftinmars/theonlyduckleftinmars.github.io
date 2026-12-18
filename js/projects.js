// A project window's two states, in one box: its thumbnail, and its details once the thumbnail is pressed.
// Only the thumbnail opens the details; Back (or Esc, in main.js) returns. The swap is a Motion spring on opacity
// and scale alone; when nothing may move it is instant.
import { play, still } from './motion.js';

const SWAP_MS = 280;
const SHRINK = 0.97, GROW = 1.03;   // the details come forward from a little smaller as the thumbnail swells away, and back

/**
 * @param {HTMLElement} world holds the windows; listen here after createWindows, so a press has already opened its window
 * @param {{ announce: (text: string) => void }} opts
 */
export function initProjects(world, { announce }) {
  const showing = win => Boolean(win?.querySelector('.proj__details:not([inert])'));

  function show(win, on, { focus = true } = {}) {
    if (!win?.querySelector('.proj') || showing(win) === on) return;
    const thumb = win.querySelector('.proj__thumb'), details = win.querySelector('.proj__details');
    const [next, prev] = on ? [details, thumb] : [thumb, details];
    next.hidden = false;
    next.inert = false;
    prev.inert = true;
    play(next, { opacity: [0, 1], scale: [on ? SHRINK : GROW, 1] }, SWAP_MS);
    play(prev, { opacity: [1, 0], scale: [1, on ? GROW : SHRINK] }, SWAP_MS).then(() => { if (prev.inert) { prev.hidden = true; still(prev); } });
    if (focus) (on ? details.querySelector('[data-back]') : thumb).focus({ preventScroll: true });
    announce(`${win.querySelector('.win__title').textContent} ${on ? 'details' : 'thumbnail'}`);
  }

  world.addEventListener('click', e => {
    if (e.defaultPrevented) return;
    const win = e.target.closest('.win');
    if (e.target.closest('.proj__thumb')) show(win, true);
    else if (e.target.closest('[data-back]')) show(win, false);
  });

  return {
    showing,
    /** Back to the thumbnail. */
    back: win => show(win, false),
    /** Every window back to its thumbnail, quietly (the board's reset). */
    reset: () => { for (const win of world.querySelectorAll('.win')) show(win, false, { focus: false }); },
  };
}
