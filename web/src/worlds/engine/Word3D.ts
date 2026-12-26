import * as THREE from 'three'
import { mix, ramp } from '../film/curve'
import { GLYPHS } from '../film/glyphs'
import { layoutWord, type Letter, type WordFit } from '../film/word'
import type { Look } from './Compositor'
import { NOISE } from './shaders'

const cache = new Map<string, THREE.ExtrudeGeometry>()

/** A capital as a solid: one unit high, standing on the baseline, its left edge at 0. Shared by all worlds. */
function letterGeometry(set: 'wide' | 'tall', char: string): THREE.ExtrudeGeometry {
  const key = set + char
  const known = cache.get(key)
  if (known) return known
  const path = new THREE.ShapePath()
  for (const [, command, args] of GLYPHS[set][char][1].matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = args.trim().split(' ').map((v) => Number(v) / 1000)
    if (command === 'M') path.moveTo(n[0], n[1])
    else if (command === 'L') path.lineTo(n[0], n[1])
    else if (command === 'Q') path.quadraticCurveTo(n[0], n[1], n[2], n[3])
    else if (command === 'C') path.bezierCurveTo(n[0], n[1], n[2], n[3], n[4], n[5])
  }
  const geometry = new THREE.ExtrudeGeometry(path.toShapes(), {
    depth: 0.14, curveSegments: 7, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.01, bevelSegments: 2,
  })
  geometry.translate(0, 0, -0.158)
  cache.set(key, geometry)
  return geometry
}

export type WordState = { show: number; recede: number; speed: number; time: number; /** -1..1, the pointer: it carries the lamp */ lean: number }

/** How light the letters are, whatever their colour: enough for at least 3:1 against the dark behind them. */
const LUMINANCE = 0.31
const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b

/** Letters in the dark. The searching beam runs over them from left to right, and what it has passed stays lit. */
const letterMaterial = (look: Look) => {
  const face = look.accent.clone().lerp(look.light, 0.16)
  face.multiplyScalar(LUMINANCE / luminance(face))
  return new THREE.ShaderMaterial({
    // named blending keeps one shader for the solid and the fading word
    blending: THREE.CustomBlending,
    uniforms: {
      uFace: { value: face }, uLight: { value: look.light.clone().lerp(look.accent, 0.35) },
      uLamp: { value: new THREE.Vector3() }, uPower: { value: 1 }, uOpacity: { value: 1 }, uSweep: { value: 2 }, uWidth: { value: 1 },
    },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying float vFace; varying float vUp;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vP = w.xyz; vN = mat3(modelMatrix) * (normal / vec3(dot(modelMatrix[0].xyz, modelMatrix[0].xyz), dot(modelMatrix[1].xyz, modelMatrix[1].xyz), dot(modelMatrix[2].xyz, modelMatrix[2].xyz)));
        vFace = normal.z; vUp = position.y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform vec3 uFace, uLight, uLamp; uniform float uPower, uOpacity, uSweep, uWidth;
      varying vec3 vP; varying vec3 vN; varying float vFace; varying float vUp;
      ${NOISE}
      void main() {
        vec3 n = normalize(vN);
        vec3 to = uLamp - vP; float d = length(to) / uWidth * 6.;
        float fall = 1. / (1. + d * d * .05);
        float lit = max(dot(n, normalize(to)), 0.);
        float face = smoothstep(.6, .97, vFace);
        float x = vP.x / uWidth + .5;
        float seen = smoothstep(uSweep, uSweep - .14, x);
        float beam = exp(-pow((x - uSweep + .07) / .09, 2.));
        // metal with a little wear, so a large flat letter is still a thing
        float worn = .86 + .28 * vn2(vP.xy * 9.) * vn2(vP.xy * vec2(31., 5.));
        // the light comes from above; at their feet the letters sink into the dark
        vec3 front = uFace * worn * (.4 + .6 * smoothstep(-.1, .9, vUp)) * (.74 + .5 * fall * lit);
        vec3 edge = mix(uFace, uLight, .4) * (.26 + .62 * fall * lit + .3 * max(n.y, 0.));
        vec3 c = mix(edge, front, face) * (seen + .9 * beam) + uLight * beam * .1;
        gl_FragColor = vec4(c * uPower, uOpacity);
      }`,
  })
}

/** The word behind the object. Size and place come from film/word.ts. */
export class Word3D {
  readonly group = new THREE.Group()
  readonly material: THREE.ShaderMaterial
  height = 1
  private letters: { mesh: THREE.Mesh; at: Letter }[] = []
  private key = ''
  private width = 1

  constructor(look: Look) { this.material = letterMaterial(look) }

  /** `width` in the units of the scene */
  layout({ lines, tall }: Pick<WordFit, 'lines' | 'tall'>, width: number) {
    const key = `${tall}|${lines.join('/')}|${width.toFixed(3)}`
    if (key === this.key) return
    this.key = key
    this.width = width
    this.group.clear()
    const { letters, height } = layoutWord(lines, tall, width)
    this.height = height
    this.letters = letters.map((at) => {
      const mesh = new THREE.Mesh(letterGeometry(tall ? 'tall' : 'wide', at.char), this.material)
      this.group.add(mesh)
      return { mesh, at }
    })
  }

  update({ show, recede, speed, time, lean }: WordState) {
    this.group.visible = show > 0.001 && recede < 0.999
    if (!this.group.visible) return
    // from just before the first letter to well past the last
    const sweep = mix(-0.1, 1.3, show)
    for (const { mesh, at } of this.letters) {
      // every letter settles while the beam is on it
      const x = at.x / this.width + 0.5
      const up = ramp(x - 0.12, x + 0.2, sweep)
      mesh.position.set(at.x, at.y + (1 - up) * at.scaleY * 0.1 - speed * 0.05 * at.scaleY, -(1 - up) * 0.5)
      mesh.rotation.x = (1 - up) * -0.35 + speed * 0.06
      mesh.scale.set(at.scaleX, at.scaleY, at.scaleX)
      mesh.visible = up > 0.002
    }
    const back = ramp(0, 1, recede)
    this.group.position.z = mix(0, -3.5, back)
    const u = this.material.uniforms
    u.uSweep.value = sweep
    u.uWidth.value = this.width
    u.uLamp.value.set(this.width * (lean * 0.42 + Math.sin(time * 0.22) * 0.2), this.height * 0.5 + 0.7, 1.1 - 2.5)
    // it does not leave, it goes out
    u.uPower.value = 1 - ramp(0, 0.8, recede)
    u.uOpacity.value = 1 - ramp(0.35, 1, recede)
    this.material.transparent = recede > 0.01
  }

  dispose() { this.material.dispose() }
}
