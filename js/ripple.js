// The board's galaxy ground: one rippling gradient that drifts very slowly. Large colour fields come from noise warped through itself
// (flowing, uneven shapes, never circles), and soft ripples follow that flow; their crests catch more of the colour,
// so orange gathers in long filaments rather than a brown wash. Navy spreads widest, purple sits in the middle,
// orange in one region. Over time the warp creeps and the ripples travel along the flow, one passing in about 25 s;
// at time 0 it is the still the page shows on phones and under reduced motion. Mixed in OKLab on the kit's fx.js shader helper (its noise, dither, DPR cap, fallback).
import { shader, color } from '../vendor/fx.js';

const params = {
  scale:   { default: 0.8,  min: 0.3, max: 4 },   // shape size: lower is bigger
  ripples: { default: 2,    min: 0, max: 12 },   // ripples across the flow
  warmX:   { default: 0.36, min: 0, max: 1 },    // where the orange sits, as a share of the layer (the board's lower left)
  warmY:   { default: 0.6,  min: 0, max: 1 },
  amount:  { default: 0.72, min: 0, max: 1 },    // overall strength: how far the colours rise from the black (quiet)
  growX:   { default: 1, min: 0.1, max: 64 },    // how much wider and taller the layer is than the one the pattern was
  growY:   { default: 1, min: 0.1, max: 64 },    // laid out on (js/ground.js): the pattern keeps its place on the board
  fadeX:   { default: 0.05, min: 0.001, max: 0.5 }, // share of the layer's width, then height, over which its edges fade into the black
  fadeY:   { default: 0.05, min: 0.001, max: 0.5 },
};
const RIPPLE_S = 25;      // seconds for one ripple to pass a point
const CREEP = 0.00015;    // pattern units per second the warp drifts: slow enough that no shape is seen changing

/** Layered noise, 0..1: shared with the name's fill (js/namefill.js). */
export const FBM = /* glsl */ `float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * (fx_noise(p) * .5 + .5); p = p * 2.02 + 17.1; a *= .5; } return s; }`;

const frag = /* glsl */ `
${FBM}

void main() {
  vec2 grow = vec2(u_growX, u_growY);
  vec2 uv = (fx_uv() - .5) * grow + .5;                                    // the layer the pattern was laid out on
  vec2 p = (uv - .5) * vec2(u_res.x * grow.y / (u_res.y * grow.x), 1.) * u_scale + u_seed * .37;
  vec2 creep = u_time * ${CREEP} * vec2(1., .6);
  vec2 q = vec2(fbm(p + creep), fbm(p + vec2(5.2, 1.3) - creep));          // the noise, warped through itself twice:
  vec2 r = vec2(fbm(p + 3. * q + vec2(1.7, 9.2)), fbm(p + 3. * q + vec2(8.3, 2.8)));   // big flowing shapes
  // layered noise clusters around its middle: stretch each to its full range so every colour can appear
  float f = clamp((fbm(p + 3. * r) - .5) * 2.6 + .5, 0., 1.), rx = clamp((r.x - .5) * 2.6 + .5, 0., 1.), qy = clamp((q.y - .5) * 2.6 + .5, 0., 1.);
  float rip = .5 + .5 * sin((f * 1.4 + .7 * rx) * u_ripples * 6.2832 - u_time * ${(6.2832 / RIPPLE_S).toFixed(5)});   // soft ripples travelling along the flow
  float crest = rip * rip * rip;
  float navy = smoothstep(.15, .85, f);
  float purple = smoothstep(.35, .9, rx) * smoothstep(.25, .8, f);
  vec2 z = (uv - vec2(u_warmX, u_warmY)) / vec2(.2, .13);                               // the warm region (the board's lower left), shaped by the flow
  float orange = (.35 + .65 * qy) * smoothstep(.1, .7, f) * exp(-dot(z, z) * (.5 + .7 * rx));
  vec3 col = u_k0;
  col = mix(col, u_k1, navy * (.5 + .3 * crest) * u_amount);
  col = mix(col, u_k2, purple * (.3 + .4 * crest) * u_amount);
  col = mix(col, u_k3, orange * (.26 + .7 * crest) * u_amount);
  // the layer's edges fade into the board's black here, not with a CSS mask: a mask makes phones repaint this many-screen layer on every move
  vec2 e = fx_uv(), edge = clamp(min(e, 1. - e) / vec2(u_fadeX, u_fadeY), 0., 1.);
  col = mix(u_k0, col, edge.x * edge.y);
  fxColor = vec4(fx_dither(fx_rgb(col)), 1.);
}
`;

export default {
  id: 'ripple-galaxy',
  params,
  /** @param {HTMLElement} el @param {{ palette: { bg: string }, colours: string[], params?: object, seed?: number }} opts colours: navy, purple, orange */
  mount(el, { palette, colours, params: given, seed }) {
    const [navy, purple, orange] = colours;
    return shader(el, {
      frag,
      schema: params,
      params: given,
      palette,
      seed,
      uniforms: ({ palette: P }) => ({ u_k0: color.labVec(P.bg), u_k1: color.labVec(navy), u_k2: color.labVec(purple), u_k3: color.labVec(orange) }),
      still: 0,
      fps: 30,
    });
  },
};
