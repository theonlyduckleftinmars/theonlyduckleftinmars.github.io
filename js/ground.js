// The board's galaxy ground (js/ripple.js) on a layer that lives on the board (main.js gives its parent the camera's
// transform), so it pans and zooms with the windows instead of following the screen. It drifts slowly on the kit's
// own frame loop (30 fps, stopped off screen, in a hidden tab and under reduced motion); a phone holds one still
// frame, and the bar's pause button holds it anywhere (and whatever follows it: the name's fill). The layer reaches as far as the camera can ever show and
// fades out past that; a static grain on the screen (styles/board.css) stays fine at any zoom and keeps the scaled
// gradient from banding. Without WebGL the plain near-black stays. The layer paints nothing of its own (no fill, no
// mask; styles/board.css): only the canvas, which a phone's compositor moves without repainting.
import ripple from './ripple.js';
import { config } from '../vendor/fx.js';

const SEED = 7;                 // picks the flow; one fixed layout, the same on every visit
const RES = 0.4;                // canvas px per board px at most: the field has no fine detail
const PIXELS = 2.4e6;           // and no more canvas px than this, however far the layer reaches: a frame stays cheap
const BASE = 1600;              // board px past the windows the pattern was laid out on; the shader keeps it there
const FADE = 512, STEP = 1024;  // board px of fade at the layer's edge; its reach grows in steps, not with every resize
const stillQuery = matchMedia('(pointer: coarse), (max-width: 720px)');

/**
 * @param {HTMLElement} el the layer
 * @param {HTMLButtonElement} button the bar's pause control
 */
export function createGround(el, button) {
  let inst = null, others = [], paused = false, grow = { growX: 1, growY: 1, fadeX: 0.05, fadeY: 0.05 };
  const sync = () => { for (const i of [inst, ...others]) i?.[paused || stillQuery.matches ? 'pause' : 'resume'](); };

  /** Size the layer: the board plus what the camera can show past it. @param {{ w: number, h: number }} board @param {{ x: number, y: number }} past */
  function place(board, past) {
    const mx = Math.ceil((past.x + FADE) / STEP) * STEP, my = Math.ceil((past.y + FADE) / STEP) * STEP;
    const w = board.w + 2 * mx, h = board.h + 2 * my, res = Math.min(RES, Math.sqrt(PIXELS / (w * h)));
    const cw = Math.round(w * res), ch = Math.round(h * res);   // the layer's own px are its canvas px; a transform stretches it over the board
    Object.assign(el.style, { left: `${-mx}px`, top: `${-my}px`, width: `${cw}px`, height: `${ch}px`, transform: `scale(${w / cw}, ${h / ch})` });
    const next = { growX: w / (board.w + 2 * BASE), growY: h / (board.h + 2 * BASE), fadeX: FADE / w, fadeY: FADE / h };
    if (Object.keys(next).every(k => next[k] === grow[k])) return;
    grow = next;
    inst?.set(grow);
  }

  /** @param {(name: string) => string} token reads a CSS custom property */
  function mount(token) {
    config.maxDpr = 1;          // the layer's size, not the screen's, sets its pixels (the name's fill passes its own cap)
    inst = ripple.mount(el, {
      palette: { bg: token('--bg') },
      colours: [token('--ground-blue'), token('--ground-purple'), token('--ground-orange')],
      params: grow,
      seed: SEED,
    });
    sync();
  }

  button.addEventListener('click', () => {
    paused = !paused;
    button.setAttribute('aria-pressed', String(paused));
    button.querySelector('use').setAttribute('href', paused ? '#i-play' : '#i-pause');
    sync();
  });
  stillQuery.addEventListener('change', sync);
  /** Another kit effect that pauses and plays with the ground. @param {{ pause: () => void, resume: () => void }} other */
  const follow = other => { others = [...others, other]; sync(); };
  return { place, mount, follow };
}
