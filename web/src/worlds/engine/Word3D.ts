import * as THREE from 'three'
import { mix, ramp } from '../film/curve'
import { GLYPHS } from '../film/glyphs'
import { layoutWord, type Letter } from '../film/word'
import type { Look } from './Compositor'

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

/** Dark letters in a dark room. One lamp stands on their left: it lights the faces near it and every edge that turns to it. */
const letterMaterial = (look: Look) => new THREE.ShaderMaterial({
  // named blending keeps one shader for the solid and the fading word
  blending: THREE.CustomBlending,
  uniforms: {
    uAccent: { value: look.accent }, uLight: { value: look.light.clone().lerp(look.accent, 0.35) },
    uLamp: { value: new THREE.Vector3() }, uPower: { value: 1 }, uOpacity: { value: 1 },
  },
  vertexShader: `varying vec3 vP; varying vec3 vN; varying float vFace; varying float vUp;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vP = w.xyz; vN = mat3(modelMatrix) * (normal / vec3(dot(modelMatrix[0].xyz, modelMatrix[0].xyz), dot(modelMatrix[1].xyz, modelMatrix[1].xyz), dot(modelMatrix[2].xyz, modelMatrix[2].xyz)));
      vFace = normal.z; vUp = position.y;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `uniform vec3 uAccent, uLight, uLamp; uniform float uPower, uOpacity;
    varying vec3 vP; varying vec3 vN; varying float vFace; varying float vUp;
    void main() {
      vec3 n = normalize(vN);
      vec3 to = uLamp - vP; float d = length(to);
      float fall = 1. / (1. + d * d * .085);
      float lit = max(dot(n, to / d), 0.);
      float face = smoothstep(.6, .97, vFace);
      vec3 front = uAccent * (.007 + .008 * vUp + .2 * fall * fall * lit * (.3 + .9 * vUp));
      vec3 edge = mix(uAccent, uLight, .45) * (.09 + 2.6 * fall * lit + .22 * max(n.y, 0.));
      gl_FragColor = vec4(mix(edge, front, face) * uPower, uOpacity);
    }`,
})

/** The giant word behind the object, letter by letter. */
export class Word3D {
  readonly group = new THREE.Group()
  readonly material: THREE.ShaderMaterial
  height = 1
  private letters: { mesh: THREE.Mesh; at: Letter }[] = []
  private word: string
  private key = ''
  private width = 1

  constructor(word: string, look: Look) {
    this.word = word
    this.material = letterMaterial(look)
  }

  layout(tall: boolean, width: number) {
    const key = `${tall}|${width.toFixed(2)}`
    if (key === this.key) return
    this.key = key
    this.width = width
    this.group.clear()
    const { letters, height } = layoutWord(this.word, tall, width)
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
    const n = this.letters.length
    for (const { mesh, at } of this.letters) {
      // letters rise one after another, from the middle outwards; going back they sink the same way
      const wait = (Math.abs(at.order - (n - 1) / 2) / n) * 0.9
      const up = ramp(wait * 0.55, wait * 0.55 + 0.55, show)
      const sway = Math.sin(time * 0.6 + at.order * 0.7) * 0.012
      mesh.position.set(
        at.x,
        at.y - (1 - up) * at.scaleY * 1.25 + sway - speed * (0.16 + 0.05 * (at.order % 3)) * at.scaleY,
        -(1 - up) * 1.5,
      )
      mesh.rotation.x = (1 - up) * -1.1 + speed * 0.16
      mesh.scale.set(at.scaleX, at.scaleY * (1 + Math.abs(speed) * 0.05), at.scaleX)
      mesh.visible = up > 0.002
    }
    const back = ramp(0, 1, recede)
    this.group.position.z = mix(0, -5.5, back)
    const u = this.material.uniforms
    u.uLamp.value.set(this.width * (-0.24 + lean * 0.34) + Math.sin(time * 0.25) * 0.3, this.height * 0.45 + 0.5, 0.2)
    u.uPower.value = mix(1, 0.45, back)
    u.uOpacity.value = 1 - ramp(0.5, 1, back)
    this.material.transparent = back > 0.02
  }

  dispose() { this.material.dispose() }
}
