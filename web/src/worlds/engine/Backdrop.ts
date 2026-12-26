import * as THREE from 'three'
import type { Look } from './Compositor'
import { NOISE } from './shaders'

/** What the air of a world is drawn with. One small function each; q is the plane behind the object. */
const PATTERNS = {
  // rings of sound that leave the speech form
  ripples: `float r = length(q); float wave = sin(r * 26. - uTime * 1.1) * .5 + .5;
    p = pow(wave, 14.) * exp(-r * 1.1) * smoothstep(.12, .4, r) * .55;`,
  // drawing paper in perspective, above and below
  grid: `float h = abs(d.y) + .02; vec2 g = vec2(d.x, d.z) / h * 1.6; g.y += uTime * .12;
    vec2 e = abs(fract(g) - .5); vec2 w = fwidth(g) * 1.1; vec2 l = smoothstep(.5 - w, vec2(.5), e);
    p = max(l.x, l.y) * smoothstep(.02, .3, abs(d.y)) * exp(-length(g) * .11) * .6;`,
  // everything points at the lens
  rays: `float a = atan(q.y, q.x); float n = vn2(vec2(a * 9., 2. + uTime * .05)) * vn2(vec2(a * 31., uTime * .11));
    p = pow(n, 1.6) * smoothstep(.1, 1.3, length(q)) * exp(-length(q) * .55) * 1.5;`,
  // large folded planes
  folds: `float f = q.y * 1.4 + sin(q.x * .9 + uTime * .05) * .35; float k = fract(f); p = k * k * .3 * exp(-abs(q.x) * .25);`,
  // a beam from the horn
  beam: `vec2 s = q - vec2(-.15, .02); float a = atan(s.y, s.x); float cone = smoothstep(.62, .0, abs(a - .18)) * step(0., s.x + .2);
    p = cone * exp(-length(s) * .5) * (.75 + .25 * vn2(vec2(a * 14., length(s) * 2. - uTime * .4))) * .85;`,
  // the ring light, large and out of focus
  halo: `float r = length(q - vec2(0., .06)); p = exp(-pow((r - .74) * 6.5, 2.)) * 1.05 + exp(-pow((r - .74) * 24., 2.)) * .8;`,
  // height lines of the landscape
  contours: `float f = fbm2(q * 1.7 + vec2(uTime * .02, 0.)) * 9.; float w = fwidth(f); float l = abs(fract(f) - .5);
    p = smoothstep(.5 - w * 1.2, .5, l) * exp(-length(q) * .35) * .42;`,
  // lamps out of focus
  bokeh: `for (int i = 0; i < 9; i++) { float s = float(i); vec2 c = vec2(h11(s + 1.7) * 3.6 - 1.8, h11(s + 5.1) * 2. - .9);
    c.y += sin(uTime * .1 + s) * .05; float r = .07 + .13 * h11(s + 9.3);
    float e = length(q - c); p += (smoothstep(r, r - .02, e) * .1 + smoothstep(.02, 0., abs(e - r + .01)) * .1) * (.4 + .6 * h11(s + 2.2)); }`,
  // price levels
  levels: `float y = q.y * 7.; float w = fwidth(y); p = smoothstep(.5 - w, .5, abs(fract(y) - .5)) * exp(-abs(q.x) * .7) * .32;
    p += exp(-pow(q.x * 5., 2.)) * .22;`,
  // faint stars
  stars: `vec2 g = q * 26.; vec2 id = floor(g); float s = h21(id); vec2 o = vec2(h21(id + 3.1), h21(id + 7.7)) * .7 + .15;
    p = step(.93, s) * smoothstep(.09, .0, length(fract(g) - o)) * (.5 + .5 * sin(uTime * (.5 + s) + s * 40.));`,
} as const
export type Pattern = keyof typeof PATTERNS

/** The room of a world: a coloured dark with the light behind the object. Follows the camera, so it has no edge. */
export class Backdrop {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>

  constructor(look: Look, pattern: Pattern, strength = 1) {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(60, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, depthTest: false,
        uniforms: {
          uDeep: { value: look.deep }, uAccent: { value: look.accent }, uLight: { value: look.light },
          uTime: { value: 0 }, uPower: { value: 1 }, uPointer: { value: new THREE.Vector2() }, uStrength: { value: strength },
          uRise: { value: 0 }, uFloor: { value: -0.62 }, uWake: { value: 1 }, uBeam: { value: new THREE.Vector3() },
        },
        vertexShader: `varying vec3 vDir;
          void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `varying vec3 vDir;
          uniform vec3 uDeep, uAccent, uLight; uniform float uTime, uPower, uStrength, uRise, uFloor, uWake; uniform vec2 uPointer; uniform vec3 uBeam;
          ${NOISE}
          void main() {
            vec3 d = normalize(vDir);
            vec2 q = d.xy / max(.18, -d.z) * 2.1;
            float ahead = smoothstep(.3, -.35, d.z);
            float haze = fbm2(q * 1.3 + vec2(uTime * .012, uTime * -.008));
            // near black, with one soft light behind the object that leans a little towards the pointer
            vec2 c = q - vec2(uPointer.x * .1, uRise + .04 + uPointer.y * .06);
            float glow = exp(-dot(c, c) * 2.4) * ahead;
            float wide = exp(-dot(c * vec2(.55, 1.), c * vec2(.55, 1.)) * 1.1) * ahead;
            vec3 col = uDeep * (.003 + .075 * wide * wide * (.2 + haze)) * mix(.3, 1., uWake);
            col += uAccent * (glow * glow * .015 + glow * .001) * uPower * uWake * uStrength * (.3 + 1.1 * haze);
            // the lamp on the left that also lights the letters
            vec2 side = (q - vec2(-1.75 + uPointer.x * .7, .85)) * vec2(.8, 1.);
            col += uAccent * .008 * exp(-dot(side, side) * 1.4) * ahead * uPower * uWake * (.2 + 1.2 * haze);
            float p = 0.;
            ${PATTERNS[pattern]}
            col += mix(uAccent, uLight, .35) * p * ahead * .024 * uPower * uWake;
            // the searching beam: a cone in the fog, from high on the right to where it looks (uBeam.xy)
            if (uBeam.z > .001) {
              vec2 from = vec2(2.1, 2.3); vec2 way = normalize(uBeam.xy - from); vec2 r = q - from;
              float along = dot(r, way); float off = abs(r.x * way.y - r.y * way.x);
              float cone = exp(-pow(off / (.05 + .15 * max(along, 0.)), 2.) * 1.2) * smoothstep(.0, .9, along) * exp(-along * .34);
              float fog = .25 + 1.5 * fbm2(q * 2.6 + vec2(uTime * .05, -uTime * .03));
              col += mix(vec3(.62, .74, .9), uLight, .45) * cone * fog * ahead * .13 * uBeam.z;
            }
            // a wet floor: the light comes back in it, broken up and stretched
            float under = uFloor - q.y;
            if (under > 0.) {
              float far = 1. / (under + .1);
              float wet = fbm2(vec2(q.x * far * 1.1, far * 3.4) + 3.);
              float streak = fbm2(vec2(q.x * 5., far * 9. + uTime * .05));
              float x = q.x + (wet - .5) * .5;
              float back = exp(-x * x * 1.25) * exp(-under * 1.35) * smoothstep(0., .07, under);
              col *= mix(1., .35, smoothstep(0., .25, under));
              col += uAccent * back * (.008 + .13 * wet * streak) * uPower * uWake * ahead;
              col += uLight * back * pow(streak, 3.) * .09 * uPower * uWake * ahead;
            }
            col *= 1. - .88 * smoothstep(.6, 1.9, length(q * vec2(.6, 1.)));
            gl_FragColor = vec4(col, 1.);
          }`,
      }),
    )
    this.mesh.renderOrder = -10
    this.mesh.frustumCulled = false
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** Fine dust in the light. It streams past when the visitor scrolls fast. */
export class Dust {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private count: number

  constructor(look: Look, count = 260) {
    this.count = count
    const at = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    let s = 17
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    for (let i = 0; i < count; i++) {
      at.set([(r() - 0.5) * 13, (r() - 0.5) * 9, -5 + r() * 11], i * 3)
      seed[i] = r()
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    this.points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uShift: { value: 0 }, uSize: { value: 1 }, uPower: { value: 1 }, uColor: { value: look.light.clone().lerp(look.accent, 0.4) } },
      vertexShader: `attribute float aSeed; uniform float uTime, uShift, uSize; varying float vA;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uShift * (.5 + aSeed) + uTime * .03 * (aSeed - .3) + 4.5, 9.) - 4.5;
          p.x += sin(uTime * .12 + aSeed * 40.) * .3;
          vec4 v = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * v;
          gl_PointSize = uSize * (.6 + 2.2 * aSeed * aSeed) * 9. / max(1., -v.z);
          vA = smoothstep(.8, 2.6, -v.z) * (.12 + .5 * aSeed * aSeed);
        }`,
      fragmentShader: `uniform vec3 uColor; uniform float uPower; varying float vA;
        void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uColor * vA * uPower * .7 * smoothstep(.5, .05, d), 1.); }`,
    }))
    this.points.frustumCulled = false
  }

  update(time: number, unit: number, pixelRatio: number, share: number, power = 1) {
    const u = this.points.material.uniforms
    u.uTime.value = time
    u.uShift.value = unit * 2.4
    u.uSize.value = pixelRatio
    u.uPower.value = power
    this.points.geometry.setDrawRange(0, Math.round(this.count * share))
  }

  dispose() { this.points.geometry.dispose(); this.points.material.dispose() }
}
