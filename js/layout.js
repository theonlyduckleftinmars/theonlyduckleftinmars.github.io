// Where every window sits on the board, in board px on an 8px grid. Two compositions: a wide one for desktops
// (About on the left, the photo and project windows to its right) and a tall two-column one for phones.
// Bodies only: each title bar sits above its body.
import { PHOTOS, PROJECTS } from './content.js';

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {{ w: number, h: number, items: Readonly<Record<string, Rect>> }} Layout */

const at = (x, y, w, h) => Object.freeze({ x, y, w, h });

/** @type {Readonly<Record<'landscape'|'portrait', Layout>>} A project window's box is its 16:10 thumbnail plus 16px all round. */
export const LAYOUTS = Object.freeze({
  landscape: Object.freeze({
    w: 3400, h: 1424,
    items: Object.freeze({
      about: at(0, 216, 1400, 1096),
      'code-for-good': at(1664, 104, 736, 472),
      'chess-coach': at(2664, 104, 736, 472),
      pompeii: at(2168, 952, 736, 472),
    }),
  }),
  portrait: Object.freeze({
    w: 1288, h: 2200,
    items: Object.freeze({
      about: at(0, 104, 512, 1544),
      'code-for-good': at(776, 104, 512, 448),
      'chess-coach': at(776, 928, 512, 448),
      pompeii: at(776, 1752, 512, 448),
    }),
  }),
});

/** Every window on the board, in reading order: About, the photo, then one per project. */
export const ITEMS = Object.freeze([{ id: 'about', name: 'About' }, ...PHOTOS, ...PROJECTS].map(p => Object.freeze({ id: p.id, name: p.name })));
export const IDS = Object.freeze(ITEMS.map(i => i.id));
export const itemOf = id => ITEMS.find(i => i.id === id);

/** @returns {'landscape'|'portrait'} */
export const layoutName = () => (innerWidth <= 720 || innerWidth < innerHeight * 0.8 ? 'portrait' : 'landscape');

// self-check (?selfcheck): every window is on the board and keeps GAP clear of the others (plus the room a title bar takes above a body)
if (new URLSearchParams(location.search).has('selfcheck')) {
  const BAR_ROOM = 112, GAP = 260;
  for (const [name, { w, h, items }] of Object.entries(LAYOUTS)) {
    const list = Object.entries(items);
    console.assert(list.length === IDS.length && IDS.every(id => items[id]), `${name}: places every window`);
    for (const [id, a] of list) {
      console.assert(a.x >= 0 && a.x + a.w <= w && a.y >= BAR_ROOM - 8 && a.y + a.h <= h && a.x % 8 === 0 && a.y % 8 === 0, `${name}: ${id} is on the board and on the grid`);
      for (const [other, b] of list) {
        if (id === other) continue;
        const apart = a.x + a.w + GAP <= b.x || b.x + b.w + GAP <= a.x || a.y + a.h + GAP <= b.y - BAR_ROOM || b.y + b.h + GAP <= a.y - BAR_ROOM;
        console.assert(apart, `${name}: ${id} is too close to ${other}`);
      }
    }
  }
}
