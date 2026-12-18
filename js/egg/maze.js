// The maze: a seeded grid of tiles and the rules for moving in it. Pure functions, frozen values.
// A maze of C x C cells is (2C + 1) x (2C + 1) tiles: cells on odd tiles, walls and passages between them.

/** @typedef {{ x: number, y: number, dir: number }} Pose   a tile and a facing: 0 north, 1 east, 2 south, 3 west */
/** @typedef {{ n: number, tiles: readonly number[], start: Pose, exit: { x: number, y: number } }} Maze */

export const OPEN = 0, WALL = 1, EXIT = 2;
export const CELLS = 12;
export const DIRS = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);

/** A seeded random source: the same seed always builds the same maze. @returns {() => number} in [0, 1) */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Recursive backtracker: start in the top-left cell, one opening in the east wall, in its lower half. @returns {Maze} */
export function buildMaze(seed, cells = CELLS) {
  const n = cells * 2 + 1, rand = mulberry32(seed), tiles = new Array(n * n).fill(WALL);
  const seen = new Set([0]), stack = [[0, 0]];
  tiles[n + 1] = OPEN;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const next = DIRS.map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < cells && y < cells && !seen.has(y * cells + x));
    if (!next.length) { stack.pop(); continue; }
    const [nx, ny] = next[Math.floor(rand() * next.length)];
    seen.add(ny * cells + nx);
    tiles[(cy + ny + 1) * n + cx + nx + 1] = OPEN;   // the passage between the two cells
    tiles[(ny * 2 + 1) * n + nx * 2 + 1] = OPEN;
    stack.push([nx, ny]);
  }
  const half = cells >> 1, exitY = 2 * (half + Math.floor(rand() * (cells - half))) + 1;
  tiles[exitY * n + n - 1] = EXIT;
  const dir = DIRS.findIndex(([dx, dy]) => tiles[(1 + dy) * n + 1 + dx] === OPEN);
  return Object.freeze({ n, tiles: Object.freeze(tiles), start: Object.freeze({ x: 1, y: 1, dir }), exit: Object.freeze({ x: n - 1, y: exitY }) });
}

/** Anything off the grid is wall. */
export const tileAt = (maze, x, y) => (x >= 0 && y >= 0 && x < maze.n && y < maze.n ? maze.tiles[y * maze.n + x] : WALL);

/**
 * One move: a quarter turn, or one tile forward or back. A blocked step returns the same pose object.
 * @param {Maze} maze @param {Pose} pose @param {'forward'|'back'|'left'|'right'} act @returns {Pose}
 */
export function advance(maze, pose, act) {
  if (act === 'left' || act === 'right') return Object.freeze({ ...pose, dir: (pose.dir + (act === 'left' ? 3 : 1)) % 4 });
  const [dx, dy] = DIRS[pose.dir], k = act === 'back' ? -1 : 1, x = pose.x + dx * k, y = pose.y + dy * k;
  return tileAt(maze, x, y) === WALL ? pose : Object.freeze({ ...pose, x, y });
}

/** Breadth-first from a tile: every tile it reaches, mapped to the tile it was reached from. @returns {Map<number, number>} */
function flood(maze, from) {
  const prev = new Map([[from.y * maze.n + from.x, -1]]), queue = [[from.x, from.y]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of DIRS) {
      const key = (y + dy) * maze.n + x + dx;
      if (tileAt(maze, x + dx, y + dy) === WALL || prev.has(key)) continue;
      prev.set(key, y * maze.n + x);
      queue.push([x + dx, y + dy]);
    }
  }
  return prev;
}

/** The tiles to walk from a tile to the exit (the first is the tile after `from`), or null. @returns {{ x: number, y: number }[] | null} */
export function solve(maze, from) {
  const prev = flood(maze, from), path = [];
  let key = maze.exit.y * maze.n + maze.exit.x;
  if (!prev.has(key)) return null;
  for (; prev.get(key) !== -1; key = prev.get(key)) path.unshift(Object.freeze({ x: key % maze.n, y: Math.floor(key / maze.n) }));
  return path;
}

/** Stored positions are untrusted: a pose counts only if it stands on an open tile of this maze. */
export const validPose = (maze, p) => [p?.x, p?.y, p?.dir].every(Number.isInteger) && p.dir >= 0 && p.dir < 4 && tileAt(maze, p.x, p.y) === OPEN;

// self-check (?selfcheck): every maze is perfect (all cells reached, no loops), deterministic, and its exit can be walked to
if (new URLSearchParams(location.search).has('selfcheck')) {
  for (const seed of [0, 1, 7, 404, 0xDEADBEEF, 4294967295]) {
    const m = buildMaze(seed), open = m.tiles.filter(t => t !== WALL).length, path = solve(m, m.start);
    console.assert(flood(m, m.start).size === open && open === 2 * CELLS * CELLS, `maze ${seed}: every cell is reached by exactly one route`);
    console.assert(path && path.length >= CELLS && tileAt(m, m.exit.x, m.exit.y) === EXIT && m.exit.x === m.n - 1, `maze ${seed}: the exit is on the far wall and reachable`);
    console.assert(advance(m, m.start, 'forward') !== m.start && validPose(m, m.start), `maze ${seed}: the start faces an open corridor`);
    console.assert(buildMaze(seed).tiles.join('') === m.tiles.join(''), `maze ${seed}: the same seed builds the same maze`);
  }
}
