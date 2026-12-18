// What the windows say, from Jose's resume: one short line per item, nothing else.
// Every image is a placeholder: point it at a real file (same aspect ratio) to swap it in.

export const PORTRAIT = 'assets/portrait.png';    // Jose's avatar (460×460), cut out of its grey background so it sits on the window

/** About's work rows (its name, role, location and education lines are in index.html). */
export const WORK = Object.freeze({
  company: 'JPMorganChase', place: 'Houston, TX',
  roles: Object.freeze([
    { role: 'Software Engineer I', dates: 'Feb 2026 – now' },
    { role: 'Software Engineer Intern', dates: 'Jun – Aug 2025' },
    { role: 'Software Engineer Intern', dates: 'Jun – Aug 2024' },
  ]),
});

const shots = name => Object.freeze(['', '-2', '-3'].map(n => `assets/placeholders/${name}${n}.svg`));

/** Projects: one window each (id is its window and its #hash). `images` are three 16:10 screenshots, all placeholders;
 *  the first is the window's thumbnail. Replace a path with a real file to swap it in, e.g. images: ['assets/chess-1.png', ...].
 *  Work projects never go here. */
export const PROJECTS = Object.freeze([
  { id: 'chess-coach', name: 'Chess Coach', type: 'Side project', images: shots('chess-coach'), line: 'Turns your chess mistakes into puzzles; Maia-2 on ONNX Runtime', stack: ['React', 'FastAPI', 'PyTorch'], github: 'https://github.com/theonlyduckleftinmars/chess-trainer-ai' },
  { id: 'pompeii', name: 'Pompeii Floorplans', type: 'Capstone', role: 'Capstone lead', images: shots('pompeii-floorplans'), line: 'Mask R-CNN floorplan segmentation, IoU 72% → 81%', stack: ['Python', 'PyTorch', 'OpenCV'] },
]);

/** Photos: one window each that shows only its picture (id is its window and its #hash). The file is a placeholder:
 *  point `image` at the real photo; any shape works, it is cropped to fill the window. */
export const PHOTOS = Object.freeze([
  { id: 'code-for-good', name: 'Code For Good Hackathon 1st place', image: 'assets/placeholders/code-for-good.svg' },
]);

export const CONTACT = Object.freeze({
  email: 'jhernandez.256e@gmail.com',
  linkedin: 'https://www.linkedin.com/in/jehdev',
  github: 'https://github.com/theonlyduckleftinmars',
});
