import * as THREE from 'three'

/** Layers of the detail texture: rg = slope of the surface, b = height, a = how rough. Drawn here, nothing is downloaded. */
export const DETAIL = { rock: 0, concrete: 1, steel: 2, cloth: 3, water: 4, caustic: 5 } as const
const LAYERS = 6
const SIZE = 512

const DRAW = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uLayer;
#define TAU 6.28318530718
vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float h1(vec2 p) { return h2(p).x; }
/** value noise that repeats after n cells */
float vn(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define H(o) h1(mod(i + o, n))
  return mix(mix(H(vec2(0, 0)), H(vec2(1, 0)), f.x), mix(H(vec2(0, 1)), H(vec2(1, 1)), f.x), f.y);
}
float fb(vec2 uv, float n, int oct) {
  float a = .5, s = 0., t = 0.;
  for (int i = 0; i < oct; i++) { s += a * vn(uv * n + float(i) * 11., n); t += a; a *= .52; n *= 2.; }
  return s / t;
}
/** cells: x = distance to the nearest point, y = distance to the border between two */
vec2 cells(vec2 uv, float n) {
  vec2 p = uv * n, i = floor(p), f = fract(p);
  float a = 9., b = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y); vec2 d = g + h2(mod(i + g, n)) - f;
    float q = dot(d, d);
    if (q < a) { b = a; a = q; } else b = min(b, q);
  }
  return vec2(sqrt(a), sqrt(b) - sqrt(a));
}
float wave(vec2 uv, vec2 k, float ph, float sharp) { return pow(.5 + .5 * sin(TAU * dot(uv, k) + ph), sharp); }

/** x = height, y = roughness, both 0..1 */
vec2 surface(vec2 uv) {
  if (uLayer < .5) { // basalt: broken planes, pores, cracks
    vec2 w = uv + (vec2(fb(uv, 4., 4), fb(uv + .37, 4., 4)) - .5) * .12;
    float big = fb(w, 5., 5), r = 1. - abs(fb(w + .2, 7., 5) * 2. - 1.);
    float pores = smoothstep(.0, .32, cells(uv, 46.).x);
    float crack = smoothstep(.0, .07, cells(w, 6.).y);
    float h = big * .5 + r * .28 + fb(uv, 40., 3) * .16;
    h = h * mix(.55, 1., crack) * mix(.86, 1., pores);
    return vec2(h, .55 + .45 * fb(w, 9., 4) - .2 * (1. - crack));
  }
  if (uLayer < 1.5) { // cast concrete: fine grain, air holes, faint boards, water stains
    float grain = fb(uv, 90., 3) * .22 + fb(uv, 8., 4) * .4;
    vec2 c = cells(uv, 22.);
    float hole = smoothstep(.05, .13, c.x + .12 * step(.45, h1(floor(uv * 22.))));
    float board = smoothstep(.0, .012, abs(fract(uv.y * 4.) - .5) * .25);
    float stain = fb(uv * vec2(1., 1.), 6., 5);
    return vec2(grain * .8 + hole * .11 + board * .05, .45 + .55 * stain);
  }
  if (uLayer < 2.5) { // painted steel: orange peel, scratches, chips along the wear
    float peel = fb(uv, 120., 2) * .1;
    float worn = fb(uv, 5., 5);
    float chip = smoothstep(.60, .66, worn + (fb(uv, 40., 3) - .5) * .35);
    float scratch = 0.;
    for (int i = 0; i < 5; i++) {
      float n = 14. + float(i) * 9.;
      vec2 q = vec2(uv.x * n + float(i) * 3.1, uv.y * 2. + float(i) * .7);
      float row = floor(mod(q.x, n));
      float on = step(.8, h1(vec2(row, float(i) * 7.)));
      scratch = max(scratch, on * smoothstep(.035, .0, abs(fract(q.x) - .5 + .1 * sin(TAU * uv.y * (1. + float(i))))) * smoothstep(.3, .7, vn(vec2(uv.y * 8., row), 8.)));
    }
    return vec2(.7 + peel - chip * .07 - scratch * .06, clamp(.35 + .5 * fb(uv + .5, 7., 4) - scratch * .3 + chip * .35, 0., 1.));
  }
  if (uLayer < 3.5) { // cloth: warp and weft, soft folds
    float a = .5 + .5 * sin(TAU * uv.x * 96.), b = .5 + .5 * sin(TAU * uv.y * 96.);
    float over = step(.5, fract(floor(uv.x * 96.) * .5 + floor(uv.y * 96.) * .5));
    return vec2(mix(a, b, over) * .16 + fb(uv, 4., 4) * .75, .6 + .4 * fb(uv, 8., 3));
  }
  if (uLayer < 4.5) { // water: long swell with sharp small ripples across it
    vec2 w = uv + (vec2(fb(uv, 3., 3), fb(uv + .5, 3., 3)) - .5) * .1;
    float h = wave(w, vec2(2., 3.), 0., 1.4) * .26 + wave(w, vec2(-3., 5.), 1.3, 1.5) * .2 + wave(w, vec2(7., 4.), 2.1, 1.7) * .12
      + wave(w, vec2(-9., 11.), .4, 1.8) * .08 + fb(w, 9., 4) * .3 + (1. - abs(fb(w, 14., 4) * 2. - 1.)) * .14;
    return vec2(h, .5);
  }
  // light bent by waves: bright threads where the surface focuses it
  vec2 p = uv * TAU - 250., i = p;
  float c = 1.;
  for (int n = 0; n < 5; n++) {
    float t = 1.7 * (1. - 3.5 / float(n + 1));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + t) / .005), p.y / (cos(i.y + t) / .005)));
  }
  c = 1.17 - pow(c / 5., 1.4);
  return vec2(clamp(pow(abs(c), 8.), 0., 1.), .5);
}
void main() {
  float e = 1. / ${SIZE}.;
  vec2 s = surface(vUv);
  float x = surface(fract(vUv + vec2(e, 0.))).x, y = surface(fract(vUv + vec2(0., e))).x;
  gl_FragColor = vec4(clamp((vec2(s.x) - vec2(x, y)) * 9. * .5 + .5, 0., 1.), s);
}`

export const createDetail = () =>
  new THREE.WebGLArrayRenderTarget(SIZE, SIZE, LAYERS, {
    depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4,
  })

export function drawDetail(gl: THREE.WebGLRenderer, target: THREE.WebGLArrayRenderTarget) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uLayer: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: DRAW,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(quad)
  const camera = new THREE.OrthographicCamera()
  const before = gl.getRenderTarget()
  for (let layer = 0; layer < LAYERS; layer++) {
    material.uniforms.uLayer.value = layer
    gl.setRenderTarget(target, layer)
    gl.render(scene, camera)
  }
  gl.setRenderTarget(before)
  quad.geometry.dispose()
  material.dispose()
}
