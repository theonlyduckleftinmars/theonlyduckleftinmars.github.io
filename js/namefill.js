// The fill inside the letters of the name: a bright, slowly flowing cousin of the galaxy ground (js/ripple.js): the same
// noise warped through itself, with soft ripples travelling along the flow. Baby blue, light purple and warm orange,
// with white on the ripple crests; every colour it can show is light, so the name stays well over 4.5:1 on its window.
// The h1 stays real white text. A small canvas lies over it with mix-blend-mode: darken (styles/board.css): through
// white letters the canvas shows; the dark window, darker than every canvas pixel, is left exactly as it was.
// The canvas takes no pointer events, so the liquid-type ripple on the name still feels the pointer.
// Still frame under reduced motion and on phones; plain white name without WebGL.
import { shader, color } from '../vendor/fx.js';
import { FBM } from './ripple.js';

const params = {
  scale:   { default: 0.42, min: 0.2, max: 4 },   // shape size: lower is bigger
  ripples: { default: 1.6,  min: 0, max: 8 },     // ripples across the flow
  crest:   { default: 0.45, min: 0, max: 1 },     // how white a ripple's crest gets
};
const RIPPLE_S = 10;     // seconds for one ripple to pass a point
const DRIFT = 0.012;     // pattern units per second the flow drifts: calm, but seen within a few seconds
const WHITE = '#ffffff';

const frag = /* glsl */ `
${FBM}
float full(float v) { return clamp((v - .5) * 2.6 + .5, 0., 1.); }   // layered noise clusters around its middle: stretch it to its range

void main() {
  vec2 p = (fx_uv() - .5) * vec2(u_res.x / u_res.y, 1.) * u_scale + u_seed * .37;
  vec2 drift = u_time * ${DRIFT} * vec2(1., .4);
  vec2 q = vec2(fbm(p + drift), fbm(p + vec2(5.2, 1.3) - drift));
  vec2 r = vec2(fbm(p + 3. * q + vec2(1.7, 9.2)), fbm(p + 3. * q + vec2(8.3, 2.8)));
  float f = full(fbm(p + 3. * r)), rx = full(r.x), qy = full(q.y);
  float rip = .5 + .5 * sin((f * 1.4 + .7 * rx) * u_ripples * 6.2832 - u_time * ${(6.2832 / RIPPLE_S).toFixed(5)});
  vec3 col = mix(u_k1, u_k2, smoothstep(.3, .7, rx));              // blue into purple
  col = mix(col, u_k3, smoothstep(.4, .75, qy) * smoothstep(.2, .6, f));   // orange where the flow gathers
  col = mix(col, u_k0, rip * rip * rip * u_crest);                 // white on the crests
  fxColor = vec4(fx_rgb(col), 1.);
}
`;

/**
 * @param {HTMLElement} h1 the name; its fill is laid over its box
 * @param {(name: string) => string} token reads a CSS custom property
 * @returns {{ pause: () => void, resume: () => void }}
 */
export function mountNameFill(h1, token) {
  const host = document.createElement('span');
  host.className = 'name__fx';
  host.setAttribute('aria-hidden', 'true');
  h1.append(host);
  return shader(host, {
    frag,
    schema: params,
    palette: { bg: WHITE },    // under the canvas, and all there is without WebGL: white changes nothing under the darken blend
    fallback: () => WHITE,
    seed: 5,
    uniforms: () => ({ u_k0: color.labVec(WHITE), u_k1: color.labVec(token('--blue')), u_k2: color.labVec(token('--name-purple')), u_k3: color.labVec(token('--name-orange')) }),
    still: 0,
    fps: 30,
    maxDpr: 2,
  });
}
