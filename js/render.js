// Builds the project windows and About's work and contact blocks from content.js. About's name and education are in index.html.
import { WORK, CONTACT } from './content.js';

const ESC = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' });
export const esc = text => String(text).replace(/[&<>"]/g, c => ESC[c]);

const icon = id => `<svg class="ico" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const light = (act, glyph, label) => `<button class="light light--${act}" type="button" data-act="${act}" aria-label="${esc(label)}">${icon(glyph)}</button>`;
const pill = (label, value) => `<div class="pill"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
const out = (href, text) => `<a class="link" href="${esc(href)}" target="_blank" rel="noopener">${esc(text)} ${icon('ne')}</a>`;

/** An image slot: width and height hold its box before the file loads. */
export const shot = (src, alt, w, h) => `<img class="shot" src="${esc(src)}" alt="${esc(alt)}" width="${w}" height="${h}" decoding="async" draggable="false">`;

const work = () => `<section class="sec" aria-labelledby="work-h">
  <h2 class="sec__h" id="work-h">Work</h2>
  <p class="sec__org">${esc(WORK.company)} · ${esc(WORK.place)}</p>
  <ol class="rows">${WORK.roles.map(r => `<li class="row"><b class="row__name">${esc(r.role)}</b><span class="row__meta">${esc(r.dates)}</span></li>`).join('')}</ol>
</section>`;

const contact = () => `<section class="sec" id="contact" tabindex="-1" aria-labelledby="contact-h">
  <h2 class="sec__h" id="contact-h">Contact</h2>
  <div class="contact__top">
    <a class="contact__mail" id="contact-email" href="mailto:${esc(CONTACT.email)}">${esc(CONTACT.email)}</a>
    <button class="btn" id="contact-copy" type="button">${icon('copy')}<span>Copy</span></button>
  </div>
  <div class="contact__row">
    ${out(CONTACT.linkedin, 'LinkedIn')}
    ${out(CONTACT.github, 'GitHub')}
  </div>
  <p class="contact__status" id="contact-status" role="status"></p>
</section>`;

/** What About holds under its education row: work, then contact. */
export const aboutRest = () => work() + contact();

// A project window's body: its thumbnail (a button), and its details, hidden until the thumbnail is pressed (js/projects.js).
// The details are the row of screenshots, then what the project is.
const project = p => `<button class="proj__thumb" type="button" data-act="details" aria-label="Open ${esc(p.name)} details">${shot(p.images[0], '', 1600, 1000)}</button>
<div class="proj__details" hidden inert>
  <button class="pill pill--link proj__back" type="button" data-back aria-label="Back to the ${esc(p.name)} thumbnail">${icon('back')} Back</button>
  <div class="proj__row">${p.images.map((src, i) => `<figure>${shot(src, `${p.name} screenshot ${i + 1} (placeholder)`, 1600, 1000)}</figure>`).join('')}</div>
  <div class="proj__info">
    <h3 class="sec__h">Scope</h3>
    <span class="row__line">${esc(p.line)}</span>
    <dl class="pills">${pill('Type', p.type)}${p.role ? pill('Role', p.role) : ''}${pill('Stack', p.stack.join(' · '))}</dl>
    ${p.github ? `<a class="pill pill--link" href="${esc(p.github)}" target="_blank" rel="noopener" aria-label="${esc(p.name)} on GitHub">GitHub ${icon('ne')}</a>` : ''}
  </div>
</div>`;

/**
 * A photo's or a project's window: title bar (traffic lights, title) over its body, which is the photo alone or the project's thumbnail and details.
 * @param {{ id: string, name: string, image?: string }} p a photo or a project from content.js
 * @returns {string}
 */
export function windowHTML(p) {
  const name = esc(p.name);
  return `<article class="win" id="w-${p.id}" data-id="${p.id}">
  <header class="chrome win__bar" data-nopan>
    <div class="lights">
      ${light('close', 'close', `Close ${p.name}`)}${light('min', 'minus', `Minimise ${p.name}`)}${light('zoom', 'plus', `Zoom to ${p.name}`)}
    </div>
    <h2 class="chrome__h"><button class="win__title" type="button" data-act="open" aria-describedby="win-hint">${name}</button></h2>
  </header>
  <div class="win__body" tabindex="-1" role="group" aria-label="${name}">
    ${p.image ? `<div class="win__in photo">${shot(p.image, `${p.name} (placeholder)`, 1600, 1000)}</div>` : `<div class="win__in proj">${project(p)}</div>`}
  </div>
</article>`;
}
