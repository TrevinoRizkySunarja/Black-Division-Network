/** Small GLSL helpers shared by the passes and the materials of the worlds. */
export const NOISE = /* glsl */ `
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float vn3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm2(vec2 p) { return vn2(p) * .5 + vn2(p * 2.03 + 7.1) * .27 + vn2(p * 4.1 + 3.7) * .14; }
`

export const FULLSCREEN = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`

/** Mixes the pictures of two scenes. uKind follows KIND below. All kinds are complete at both ends. */
export const MIX = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tA, tB, tMask;
uniform int uKind;
uniform float uT, uAspect, uTime, uAxis;
uniform vec2 uCentre;
uniform vec3 uAccentA, uAccentB, uLightA, uDeepB;
${NOISE}
float ease(float t) { return t * t * (3. - 2. * t); }
vec3 A(vec2 uv) { return texture2D(tA, clamp(uv, .001, .999)).rgb; }
vec3 B(vec2 uv) { return texture2D(tB, clamp(uv, .001, .999)).rgb; }

// the dark closes around the last light like a lid of fog, and the next scene comes out of it from its middle
vec3 shut(vec2 uv) {
  vec2 d = (uv - uCentre) * vec2(uAspect, 1.);
  float dist = length(d);
  float far = length(vec2(max(uCentre.x, 1. - uCentre.x) * uAspect, max(uCentre.y, 1. - uCentre.y)));
  float fog = fbm2(d * 2.4 + vec2(uTime * .02, uT * .9)) * .8 + vn2(d * 9. - uT) * .1;
  float close = ease(clamp(uT / .6, 0., 1.));
  float r = mix(far + .75, -.62, close);
  float lid = smoothstep(r - .5, r + .08, dist + (fog - .45) * .62);
  vec3 a = A(uv + (uCentre - uv) * close * .1) * (1. - lid) * (1. - .55 * close);
  // the last thing you see: a lamp going out behind the fog
  float ember = exp(-dist * mix(3., 11., close)) * smoothstep(.12, .42, uT) * (1. - smoothstep(.5, .74, uT));
  a += uAccentA * (ember * .34 + lid * (1. - lid) * .05 * (1. - close));
  vec2 m = (uv - .5) * vec2(uAspect, 1.);
  float open = ease(clamp((uT - .46) / .54, 0., 1.));
  float q = mix(-.7, length(vec2(uAspect, 1.)) * .5 + .75, open);
  float seen = 1. - smoothstep(q - .55, q + .1, length(m) + (fog - .45) * .7);
  vec3 b = B(uv) * seen * mix(.35, 1., open);
  return a + b + uAccentB * seen * (1. - seen) * .03;
}

// the object's own outline grows into a window on the next scene
vec3 silhouette(vec2 uv) {
  float hold = texture2D(tMask, uv).r;
  float wide = 0.;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.4; float far = .004 + .0022 * float(i);
    wide += texture2D(tMask, uv + vec2(cos(a) / uAspect, sin(a)) * far).r;
  }
  wide /= 12.;
  float inside = smoothstep(.3, .7, hold);
  vec2 d = (uv - uCentre) * vec2(uAspect, 1.);
  // however the outline is shaped, the last bit is a plain opening
  float r = pow(clamp((uT - .5) / .5, 0., 1.), 2.) * (length(vec2(uAspect, 1.)) * .75 + .1);
  float disc = smoothstep(r, r - .12, length(d));
  float window = max(inside, disc);
  float become = smoothstep(.02, .34, uT);
  vec2 shift = (uv - uCentre) * (1. - ease(uT)) * .22;
  vec3 b = B(uv - shift);
  float edge = clamp(abs(wide - hold) * 2.2 + wide * (1. - wide) * 1.6, 0., 1.) * (1. - disc);
  // the room around it goes dark while the window grows
  vec3 a = A(uv) * (1. - .86 * smoothstep(.04, .62, uT) * (1. - window));
  vec3 c = mix(a, b, window * become);
  return c + mix(uAccentA, uLightA, .3) * edge * become * .5 * (1. - smoothstep(.72, 1., uT));
}

// a lens opens; the next scene bends along its edge
vec3 iris(vec2 uv) {
  vec2 d = (uv - uCentre) * vec2(uAspect, 1.);
  float dist = length(d);
  float far = length(vec2(max(uCentre.x, 1. - uCentre.x) * uAspect, max(uCentre.y, 1. - uCentre.y)));
  float r = pow(uT, 1.8) * (far * 1.25 + .1);
  float band = .05 + .16 * r;
  float in1 = smoothstep(r + .002, r - .002, dist);
  float bend = smoothstep(r - band, r, dist) * in1;
  float bulge = bend * bend * (3. - 2. * bend);
  vec2 dir = dist > 1e-4 ? d / dist / vec2(uAspect, 1.) : vec2(0.);
  vec2 zoom = (uv - uCentre) * (1. - ease(uT)) * .3;
  vec2 q = uv - zoom - dir * bulge * band * 1.5;
  vec3 b = vec3(B(q + dir * .006 * bend).r, B(q).g, B(q - dir * .006 * bend).b);
  float ring = smoothstep(band * .9, 0., abs(dist - r - band * .32));
  vec2 qa = uv + dir * ring * .05;
  vec3 a = A(qa) * (1. - .5 * ring * smoothstep(0., .15, uT)) * (1. - .7 * smoothstep(.05, .7, uT));
  vec3 c = mix(a, b, in1);
  float glint = smoothstep(.012 + r * .01, 0., abs(dist - r)) * (.35 + .65 * pow(.5 + .5 * sin(atan(d.y, d.x) * 2. + 1.1), 3.));
  c += uLightA * glint * .42 * smoothstep(0., .06, uT) * (1. - smoothstep(.85, 1., uT));
  c += uAccentA * bend * .1 * (1. - smoothstep(.7, 1., uT));
  return c;
}

// sheets of paper slide over the picture one after another and carry the next scene behind them
vec3 sheets(vec2 uv) {
  vec2 q = uAxis > .5 ? uv : uv.yx;
  float n = uAxis > .5 ? floor(3. + uAspect * 2.5) : 5.;
  float lane = floor(q.x * n);
  float within = fract(q.x * n);
  float order = uAxis > .5 ? abs(lane - floor(n * .5)) / n * 1.3 + h11(lane + 3.) * .22 : (n - 1. - lane) / n * .75;
  float p = clamp((uT * 1.62 - order * .62), 0., 1.);
  p = p * p * (3. - 2. * p);
  float sheet = .34;
  float lead = p * (1. + sheet * 1.02) ;
  float along = q.y;
  float cover = step(along, lead);
  float paper = cover * step(lead - sheet, along);
  float k = clamp((lead - along) / sheet, 0., 1.);
  vec2 slide = (uAxis > .5 ? vec2(0., 1.) : vec2(1., 0.)) * (1. - p) * .1;
  float shade = smoothstep(lead + .16, lead, along) * (1. - cover) * smoothstep(0., .02, p) * (1. - smoothstep(.95, 1., p));
  vec3 c = mix(A(uv) * (1. - .72 * shade) * (1. - .6 * smoothstep(.1, .8, uT)), B(uv + slide), cover);
  // the sheet itself: lit along its fold, darker where it curls away
  float curl = .55 + .45 * sin(k * 3.1416);
  float grain = .94 + .06 * vn2(uv * vec2(uAspect, 1.) * 260.);
  // in this light paper is a shape with a lit edge, not a white sheet
  vec3 page = mix(uAccentA, uLightA, .5) * curl * grain * (.05 + .2 * pow(k, 3.));
  page *= 1. - .3 * smoothstep(.97, 1., within) - .2 * smoothstep(.03, 0., within);
  c = mix(c, page, paper * (1. - smoothstep(.0, .12, k - .9)));
  // and the shadow it leaves on the new scene
  float after = cover * (1. - paper) * smoothstep(sheet + .3, sheet, lead - along);
  return c * (1. - .55 * after * (1. - smoothstep(.9, 1., p)));
}

// the colours of the room change through a cloud while the points fly (they are drawn on top)
vec3 dust(vec2 uv) {
  vec2 d = (uv - uCentre) * vec2(uAspect, 1.);
  float cloud = fbm2(d * 3.2 + vec2(uTime * .03, 0.)) * .7 + vn2(d * 22.) * .12;
  float open = smoothstep(cloud - .16, cloud + .16, uT * 1.75 - length(d) * .42 - .22);
  open = mix(open, 1., smoothstep(.86, 1., uT)) * smoothstep(0., .06, uT);
  float rim = open * (1. - open) * 4.;
  return mix(A(uv), B(uv), open) + mix(uAccentA, uAccentB, uT) * rim * .07;
}

void main() {
  vec3 c = uKind == 0 ? shut(vUv) : uKind == 1 ? silhouette(vUv) : uKind == 2 ? iris(vUv) : uKind == 3 ? sheets(vUv) : dust(vUv);
  gl_FragColor = vec4(max(c, 0.), 1.);
}`
export const KIND = { shut: 0, silhouette: 1, iris: 2, sheets: 3, particles: 4 } as const

export const DOWN = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst;
vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = s(vec2(0.)) * .125;
  c += (s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.))) * .125;
  c += (s(vec2(-2., 0.)) + s(vec2(2., 0.)) + s(vec2(0., -2.)) + s(vec2(0., 2.))) * .0625;
  c += (s(vec2(-2., -2.)) + s(vec2(2., -2.)) + s(vec2(-2., 2.)) + s(vec2(2., 2.))) * .03125;
  if (uFirst > .5) {
    float peak = max(c.r, max(c.g, c.b));
    // only what gives light itself is this bright: the lamps in the scenes stay under it on every surface
    c = min(c, vec3(7.)) * smoothstep(1.25, 2.2, peak);
  }
  gl_FragColor = vec4(max(c, 0.), 1.);
}`
export const UP = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uPower;
vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = s(vec2(0.)) * 4. + (s(vec2(-1., 0.)) + s(vec2(1., 0.)) + s(vec2(0., -1.)) + s(vec2(0., 1.))) * 2.
    + s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.));
  gl_FragColor = vec4(c / 16. * uPower, 1.);
}`

/** Bloom, a little colour spread at speed, vignette, the film curve, and grain as the very last. */
export const FINAL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc, tBloom;
uniform float uBloom, uExposure, uSpeed, uTime, uAspect, uFade;
${NOISE}
// ACES, the fit of reference and output transform by Stephen Hill (as in three.js)
vec3 fitted(vec3 v) { return (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); }
vec3 aces(vec3 c) {
  c = vec3(dot(vec3(.59719, .35458, .04823), c), dot(vec3(.07600, .90834, .01566), c), dot(vec3(.02840, .13383, .83777), c));
  c = fitted(c);
  return max(vec3(dot(vec3(1.60475, -.53108, -.07367), c), dot(vec3(-.10208, 1.10813, -.00605), c), dot(vec3(-.00327, -.07276, 1.07602), c)), 0.);
}
// The bare curve turns violet to pink and bleaches the accents. So most of the colour's own ratio is kept: the curve
// decides how light it gets, and highlights still lose their colour the way film does. Hues stay within 5 degrees.
vec3 tone(vec3 c) {
  c *= 1.42;
  float peak = max(max(c.r, max(c.g, c.b)), 1e-5);
  float grey = dot(c, vec3(.2126, .7152, .0722));
  return mix(aces(max(mix(vec3(grey), c, 1.1), 0.)), c / peak * aces(vec3(peak)).g, .6);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec2 d = vUv - .5;
  float spread = min(abs(uSpeed), 1.) * .006 * dot(d, d) * 4.;
  vec3 c = texture2D(tSrc, vUv).rgb;
  if (spread > .0003) {
    c.r = texture2D(tSrc, vUv - d * spread * 2.).r;
    c.b = texture2D(tSrc, vUv + d * spread * 2.).b;
  }
  c += texture2D(tBloom, vUv).rgb * uBloom;
  vec2 v = d * vec2(mix(1., uAspect, .35), 1.);
  c *= 1. - .52 * smoothstep(.28, .95, length(v));
  c = srgb(clamp(tone(max(c, 0.) * uExposure), 0., 1.));
  c += (h21(vUv * vec2(1931., 1087.) + fract(uTime) * 61.) - .5) * .028;
  gl_FragColor = vec4(c * uFade, 1.);
}`
