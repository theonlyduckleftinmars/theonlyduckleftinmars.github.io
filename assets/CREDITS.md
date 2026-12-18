# Credits

## vendor/

`moments/` (`moments.js`, `lib.js`, `liquid-type/`) is the taste-kit moment loader and its liquid-type moment, unchanged.

## assets/placeholders/

The placeholder images are drawn for this page; replace each with the real photo or screenshot (paths are in `js/content.js`):

- `code-for-good.svg` (1600×1000: the Code For Good Hackathon 1st place window's photo; a real photo of any shape is cropped to fill it)
- `chess-coach.svg`, `chess-coach-2.svg`, `chess-coach-3.svg` (1600×1000 each: the Chess Coach window; the first is its thumbnail)
- `pompeii-floorplans.svg`, `pompeii-floorplans-2.svg`, `pompeii-floorplans-3.svg` (1600×1000 each: the Pompeii Floorplans window; the first is its thumbnail)

## vendor/

`motion.js` is Motion 12.23.24 (motion.dev, the `motion` npm package), its UMD build, unchanged, from https://cdn.jsdelivr.net/npm/motion@12.23.24/dist/motion.js. MIT licence, © Motion B.V. It drives the window, camera, project-details and copy-button springs (`js/motion.js`); it is loaded from this folder, never from a CDN.

`fx.js` is the taste-kit effects library's shader helper, copied unchanged; `js/ripple.js` is this page's own slowly drifting galaxy ground, written on it, and `js/namefill.js` is this page's own flowing fill for the name, written on it too (not a copy of any other site's effect).

## portrait.png

Jose's own avatar (`pfp.jpeg`, supplied by Jose), with its flat grey background cut out to transparency (only background connected to the image edge, feathered and de-greyed at the boundary), used in the About window.
