// The Contact window's Copy button: copies the address and says so.
import { play } from './motion.js';

const CONFIRM_MS = 1500, SWAP_MS = 200;

/** @param {{ email: HTMLAnchorElement, copy: HTMLButtonElement, status: HTMLElement }} els */
export function initCopy({ email, copy, status }) {
  const label = copy.querySelector('span'), glyph = copy.querySelector('svg'), use = glyph.querySelector('use');
  let timer = 0;
  /** The glyph changes in place: the new one fades up from a little smaller. */
  const show = id => {
    if (use.getAttribute('href') === id) return;
    use.setAttribute('href', id);
    play(glyph, { opacity: [0, 1], scale: [0.8, 1] }, SWAP_MS);
  };
  copy.addEventListener('click', async () => {
    const address = email.textContent.trim();
    try {
      await navigator.clipboard.writeText(address);
      label.textContent = 'Copied';
      show('#i-check');
      status.textContent = `${address} copied.`;
    } catch {
      // no clipboard permission: select the address so the visitor can copy it by hand
      getSelection()?.selectAllChildren(email);
      status.textContent = 'Could not copy. The address is selected: press Ctrl or Cmd + C.';
    }
    clearTimeout(timer);
    timer = setTimeout(() => { label.textContent = 'Copy'; status.textContent = ''; show('#i-copy'); }, CONFIRM_MS);
  });
}
