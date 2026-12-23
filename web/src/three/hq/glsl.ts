/** Small shader helpers shared by the scene. */
export const NOISE = /* glsl */ `
float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return vnoise(p) * .55 + vnoise(p * 2.13 + 7.1) * .3 + vnoise(p * 4.31 + 3.7) * .15; }
`

/** Anti-aliased line of half width w around d = 0; fades out instead of shimmering when it gets thinner than a pixel. */
export const LINE = /* glsl */ `
float line(float d, float w) {
  float fw = max(fwidth(d), 1e-5);
  float drawn = max(w, fw * .6);
  return (1. - smoothstep(drawn - fw * .5, drawn + fw * .5, abs(d))) * min(1., w / drawn);
}
`

/** A bright packet that runs along 0..1 with a soft tail. */
export const PACKET = /* glsl */ `
float packet(float t, float phase, float len) {
  float d = fract(phase - t);
  return exp(-d / len) * smoothstep(0., .012, d);
}
`
