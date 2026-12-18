// The lock (html[data-lock="on"], index.html): a password box with no password. Whatever is typed is wrong: the box
// empties, gives a small shake and says so to screen readers. Nothing opens it; deleting data-lock shows the board again.
import { play } from './motion.js';

const SHAKE_MS = 360;

/** @param {HTMLFormElement} form @param {(text: string) => void} announce */
export function initLock(form, announce) {
  const field = form.querySelector('input');
  form.addEventListener('submit', e => {
    e.preventDefault();
    field.value = '';
    play(field, { x: [0, -8, 8, -5, 5, 0] }, SHAKE_MS, { type: 'tween', duration: SHAKE_MS / 1000, ease: 'easeOut' });
    announce('');   // emptied first, so the same words are read again on every try
    requestAnimationFrame(() => announce('Wrong password'));
  });
}
