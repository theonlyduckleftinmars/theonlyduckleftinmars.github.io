// The first-person view: one full-screen WebGL2 fragment shader that marches a ray per pixel through the maze grid.
import { WALL, EXIT } from './maze.js';

const MAX_DPR = 1.5;
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uMaze;
uniform vec2 uRes, uPos;      // canvas px; the eye, in tiles
uniform vec2 uExit;          // the exit tile's centre
uniform float uAng, uTime, uN, uGrain;
out vec4 color;
float FOV = 1.0;              // half-width of the view plane at distance 1; it breathes (main)

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float tile(vec2 c) { return c.x < 0. || c.y < 0. || c.x >= uN || c.y >= uN ? .5 : texelFetch(uMaze, ivec2(c), 0).r; }   // off the grid is light: only the exit leads there

// the lamp you carry: it falls off with distance and is never quite steady
float lamp(float d, float flick) { return flick / (1. + .5 * d * d); }

// old brickwork: w runs along the wall in tiles, v goes from floor (0) to ceiling (1), t is the distance
float bricks(float w, float v, float t) {
  float rows = 7., vy = v * rows + .18 * (fbm(vec2(w * 1.3, 3.1)) - .5);          // courses that wander
  float row = floor(vy), bu = w * 3.4 + .5 * mod(row, 2.) + .35 * (hash(vec2(row, 9.1)) - .5);   // a ragged bond
  vec2 f = vec2(fract(bu), fract(vy));
  float edge = min(min(f.x, 1. - f.x) / 3.4, min(f.y, 1. - f.y) / rows);         // to the brick's edge, in tiles
  float mw = .003 + .005 * noise(vec2(w, v) * 38.);                               // thin mortar that is never one width
  float tone = (.7 + .3 * hash(vec2(floor(bu), row))) * (.7 + .3 * fbm(vec2(w, v) * 24.)) * (.78 + .22 * fbm(vec2(w, v) * 5. + 2.));
  tone *= mix(.55, 1., smoothstep(mw, mw + .006, edge)) * mix(.78, 1., smoothstep(mw, mw + .05, edge));   // sunk joints, worn edges
  float detail = smoothstep(8., 2., t);                                             // far walls go plain, so nothing shimmers
  tone = mix(.62, tone, detail);
  float damp = smoothstep(.6, 0., v + .35 * (fbm(vec2(w * 2.1, 0.)) - .5));         // damp rising from the floor
  float drip = smoothstep(.5, .78, fbm(vec2(w * 8., v * .7 + 3. + uTime * .012))) * smoothstep(.1, .95, v);   // streaks that slowly crawl down
  tone *= mix(1., .05, step(.996, hash(vec2(floor(bu), row) + 41.3)) * detail);    // now and then a brick is simply not there
  float stain = smoothstep(.45, .75, fbm(vec2(w * .6, v * .9) + 7.));              // old water marks
  return tone * (1. - .6 * damp) * (1. - .5 * drip * detail) * (1. - .35 * stain);
}

void main() {
  float breath = sin(uTime * 1.1) * .005 + sin(uTime * .37 + 1.7) * .004;          // the view is never perfectly still
  FOV = 1. + .035 * sin(uTime * .19);                                               // and the corridor slowly breathes, like a dolly zoom
  vec2 uv = (gl_FragCoord.xy - .5 * uRes) / min(uRes.x, uRes.y);                    // an upright phone keeps a wide view
  uv.y += breath;
  float ang = uAng + sin(uTime * .53) * .004;
  float flick = .92 + .08 * noise(vec2(uTime * 7., 1.)) - .3 * smoothstep(.9, .97, noise(vec2(uTime * .8, 4.)))
              - .8 * smoothstep(.955, .985, noise(vec2(uTime * .45, 9.)));         // rarely, the lamp nearly dies
  flick = max(flick, .04);
  vec2 fwd = vec2(sin(ang), -cos(ang)), rd = fwd + vec2(-fwd.y, fwd.x) * uv.x * FOV;  // unnormalised: t is distance along the view axis, so walls stay straight
  rd += step(abs(rd), vec2(1e-5)) * 1e-5;
  vec2 cell = floor(uPos), dd = abs(1. / rd), st = sign(rd), side = (st * (cell - uPos) + st * .5 + .5) * dd;
  float t = 0., face = 0., kind = tile(cell), c, glow = 1.;
  for (int i = 0; i < 64 && kind < .25; i++) {
    if (side.x < side.y) { t = side.x; side.x += dd.x; cell.x += st.x; face = 0.; }
    else { t = side.y; side.y += dd.y; cell.y += st.y; face = 1.; }
    kind = tile(cell);
  }
  float wallTop = .5 / (max(t, 1e-4) * FOV), len = length(rd);
  bool light = kind > .25 && kind < .75;
  if (abs(uv.y) < wallTop) {
    vec2 hit = uPos + rd * t, n = rd / len;
    float w = (face < .5 ? hit.y : hit.x) + (face < .5 ? cell.x : cell.y) * 3.7;   // parallel walls never repeat each other
    float v = uv.y / (2. * wallTop) + .5;
    float facing = face < .5 ? abs(n.x) : abs(n.y);
    vec2 toExit = hit - uExit;
    float spill = 2.4 / (1. + 2.2 * dot(toExit, toExit));                          // the exit's light bleeds onto nearby walls
    float uu = fract(face < .5 ? hit.y : hit.x);
    glow = .8 + .25 * smoothstep(0., .45, min(min(uu, 1. - uu), min(v, 1. - v)));   // the opening: blinding at its heart, softer at its rim
    c = bricks(w, v, t) * (lamp(t * len, flick) * (.3 + .7 * facing) * 1.35 + spill);
    c *= mix(.5, 1., smoothstep(0., .14, min(v, 1. - v)));                          // shadow where wall meets floor and ceiling
  } else {
    float d = .5 / (max(abs(uv.y), 1e-4) * FOV);                                    // the floor or ceiling point under this pixel
    vec2 p = uPos + rd * d;
    float near = smoothstep(7., 1.5, d);
    float ground = uv.y < 0.
      ? .3 * mix(.5, (.55 + .45 * fbm(p * 3.)) * (1. - .45 * smoothstep(.55, .8, fbm(p * .7 + 11.))), near)
      : .12 * mix(.6, .6 + .4 * fbm(p * 2.5 + 5.), near);
    vec2 toExit = p - uExit;
    c = ground * (lamp(d * len, flick) + 2.4 / (1. + 2.2 * dot(toExit, toExit)));
    light = false;
  }
  float beat = pow(max(0., sin(uTime * 1.9)), 14.) + .6 * pow(max(0., sin(uTime * 1.9 - .5)), 14.);   // a faint heartbeat at the edges
  c *= 1. - smoothstep(.3, 1.1, length(uv)) * (.75 + .12 * beat);                  // vignette
  if (light) c = glow;
  float g = hash(floor(gl_FragCoord.xy / uGrain) + fract(uTime * 7.31) * 311.7);     // a light film grain, redrawn every frame
  float frame = floor(uTime * 24.);
  c *= .96 + .08 * hash(vec2(frame, 3.));                                           // old-film flicker, frame to frame
  float scratch = step(.9, hash(vec2(floor(uTime * 3.), 1.))) * (1. - smoothstep(0., 1.5 * uGrain, abs(gl_FragCoord.x - hash(vec2(floor(uTime * 3.), 2.)) * uRes.x)));
  c = mix(c, c * .35 + .12, scratch * .6);                                          // now and then a thin scratch runs down the film
  c = min(c, 1.) + (g - .5) * (light ? .05 : .1 + c * .14);                        // heavy grain
  color = vec4(vec3(c), 1.);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`maze shader: ${gl.getShaderInfoLog(s)}`);
  return s;
}

/** True when this browser can draw the maze at all. Uses a throwaway context and gives it back. */
export function canRender() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch { return false; }
}

/**
 * @param {HTMLCanvasElement} canvas @param {import('./maze.js').Maze} maze
 * @returns {{ draw: (eye: { x: number, y: number, a: number }, seconds: number) => void, resize: () => void, destroy: () => void }}
 * @throws when WebGL2 is unavailable or the shader does not compile
 */
export function createView(canvas, maze) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('maze view: WebGL2 is unavailable');
  let uni = null, last = null;

  const setup = () => {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`maze shader: ${gl.getProgramInfoLog(prog)}`);
    gl.useProgram(prog);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);   // rows are n bytes, and n is odd
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, maze.n, maze.n, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(maze.tiles, t => (t === WALL ? 255 : t === EXIT ? 128 : 0)));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    uni = Object.fromEntries(['uRes', 'uPos', 'uAng', 'uTime', 'uN', 'uGrain', 'uExit'].map(n => [n, gl.getUniformLocation(prog, n)]));
    gl.uniform1f(uni.uN, maze.n);
    gl.uniform2f(uni.uExit, maze.exit.x + .5, maze.exit.y + .5);
  };

  const dpr = () => Math.min(MAX_DPR, devicePixelRatio || 1);
  const resize = () => {
    const w = Math.round(canvas.clientWidth * dpr()), h = Math.round(canvas.clientHeight * dpr());
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  };
  const draw = (eye, seconds) => {
    last = [eye, seconds];
    if (!uni || gl.isContextLost()) return;
    resize();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uni.uRes, canvas.width, canvas.height);
    gl.uniform2f(uni.uPos, eye.x, eye.y);
    gl.uniform1f(uni.uAng, eye.a);
    gl.uniform1f(uni.uTime, seconds % 100);
    gl.uniform1f(uni.uGrain, dpr() * 1.8);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const onLost = e => { e.preventDefault(); uni = null; };
  const onRestored = () => {
    try { setup(); if (last) draw(...last); } catch (err) { console.warn('maze view: could not restore the GPU context', err); }
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  setup();

  return {
    draw, resize,
    destroy: () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
