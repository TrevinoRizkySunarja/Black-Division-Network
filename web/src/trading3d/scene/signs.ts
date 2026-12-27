import * as THREE from 'three'
import { NOISE } from '../../worlds/engine/shaders'
import { clamp01, mix } from '../../worlds/film/curve'
import { BODY, GAP, HEIGHT, roundLevels, tickOf, type Arrow, type Layout, type Point } from '../core/layout'
import type { Moment, Step } from '../core/timeline'
import type { Play } from '../core/types'
import { bone, down, lines as LINE, tint, up } from './look'

const UP = new THREE.Vector3(0, 1, 0)
const a = new THREE.Vector3()
const b = new THREE.Vector3()
const dir = new THREE.Vector3()

/** The indicators as glowing tubes, drawn from left to right. */
export class Lines {
  readonly group = new THREE.Group()
  private head = { value: 0 }
  private meshes: THREE.Mesh<THREE.TubeGeometry, THREE.MeshBasicMaterial>[] = []

  constructor(play: Play, place: Layout) {
    play.lines.forEach((line, k) => {
      const y = place.lineY(k)
      // a line with a hole in it is more than one tube
      let run: THREE.Vector3[] = []
      const z = BODY / 2 + 0.07 + (k % 3) * 0.035
      const close = () => {
        if (run.length > 1) {
          const path = new THREE.CatmullRomCurve3(run, false, 'catmullrom', 0.35)
          const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, run.length * 5, k === 0 ? 0.032 : 0.026, 7), this.material(LINE[k % LINE.length]))
          mesh.frustumCulled = false
          this.meshes.push(mesh)
          this.group.add(mesh)
        }
        run = []
      }
      line.values.forEach((v, i) => { if (v === null) close(); else run.push(new THREE.Vector3(place.x(i), y(v), z)) })
      close()
    })
  }

  private material(color: THREE.Color) {
    const m = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.15) })
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uHead = this.head
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vX; varying float vFace;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvX = position.x; vFace = normal.z * .5 + .5 + normal.y * .35;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vX; varying float vFace; uniform float uHead;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vX > uHead) discard;
          diffuseColor.rgb *= mix(.35, 1., clamp(vFace, 0., 1.)) + smoothstep(${(GAP * 2.4).toFixed(2)}, 0., uHead - vX) * .7;`)
    }
    return m
  }

  update(drawn: number) { this.head.value = (drawn - 1) * GAP + 0.001 }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose() } }
}

/** An arrow that grows from its scout to one exact place. */
export class Arrows {
  readonly group = new THREE.Group()
  private shaft = new THREE.CylinderGeometry(0.036, 0.055, 1, 14).translate(0, 0.5, 0)
  private point = new THREE.ConeGeometry(0.15, 0.4, 28).translate(0, -0.2, 0)
  private ring = new THREE.TorusGeometry(0.2, 0.016, 8, 48)
  /** the light of the scout that is looking: a cone in the fog, from its lens to the candle */
  private cone = new THREE.ConeGeometry(0.5, 1, 40, 1, true).translate(0, -0.5, 0)
  private beam = new THREE.Mesh(this.cone, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uColor: { value: new THREE.Color() }, uPower: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying float vDown; varying vec3 vN, vV, vP; void main() { vDown = -position.y; vec4 p = modelViewMatrix * vec4(position, 1.); vP = position; vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying float vDown; varying vec3 vN, vV, vP; uniform vec3 uColor; uniform float uPower, uTime;
      ${NOISE}
      void main() { float soft = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float smoke = .45 + .9 * vn3(vP * vec3(5., 3., 5.) + vec3(0., uTime * .4, uTime * .2));
        gl_FragColor = vec4(uColor * soft * smoke * mix(.34, .05, vDown) * uPower * smoothstep(1., .82, vDown), 1.); }`,
  }))
  private items = new Map<string, { group: THREE.Group; shaft: THREE.Mesh; point: THREE.Mesh; ring: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>; material: THREE.MeshStandardMaterial }>()

  private item(role: keyof typeof tint) {
    let it = this.items.get(role)
    if (!it) {
      const material = new THREE.MeshStandardMaterial({ color: tint[role], emissive: tint[role], emissiveIntensity: 0.42, roughness: 0.35, metalness: 0 })
      const ringMaterial = new THREE.MeshBasicMaterial({ color: tint[role].clone().multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
      it = { group: new THREE.Group(), shaft: new THREE.Mesh(this.shaft, material), point: new THREE.Mesh(this.point, material), ring: new THREE.Mesh(this.ring, ringMaterial), material }
      it.group.add(it.shaft, it.point)
      this.group.add(it.group, it.ring)
      this.items.set(role, it)
    }
    return it
  }

  constructor() { this.beam.renderOrder = 7; this.group.add(this.beam) }

  update(arrows: Arrow[], spots: Map<string, Point>, time: number, camera: THREE.Camera, beam: number) {
    this.beam.visible = beam > 0.01
    const busy = arrows.find((x) => x.grow > 0)
    if (!busy) this.beam.visible = false
    else {
      a.set(...spots.get(busy.from)!)
      b.set(...busy.to)
      dir.subVectors(a, b)
      const far = dir.length()
      this.beam.position.copy(a)
      this.beam.quaternion.setFromUnitVectors(UP, dir.normalize())
      this.beam.scale.set(1.5, far + 0.35, 1.5)
      this.beam.material.uniforms.uColor.value.copy(tint[busy.from])
      this.beam.material.uniforms.uPower.value = beam
      this.beam.material.uniforms.uTime.value = time
    }
    for (const it of this.items.values()) it.group.visible = it.ring.visible = false
    for (const { from, to, grow } of arrows) {
      if (grow <= 0.01) continue
      const it = this.item(from)
      it.group.visible = true
      a.set(...spots.get(from)!)
      b.set(...to)
      dir.subVectors(b, a)
      const whole = dir.length()
      dir.normalize()
      // it starts just outside the scout and its point rests on the candle, with a small nod to draw the eye
      const start = Math.min(0.62, whole * 0.35)
      const nod = grow >= 1 ? Math.max(0, Math.sin(time * 4.2)) * 0.07 : 0
      const tip = mix(start + 0.3, whole - 0.03 - nod, grow)
      it.group.position.copy(a).addScaledVector(dir, start)
      it.group.quaternion.setFromUnitVectors(UP, dir)
      it.shaft.scale.set(1, Math.max(0.01, tip - start - 0.36), 1)
      it.point.position.y = tip - start
      it.ring.visible = grow > 0.9
      it.ring.position.copy(b)
      it.ring.quaternion.copy(camera.quaternion)
      const beat = (time * 0.7) % 1
      it.ring.scale.setScalar(0.5 + beat * 1.3)
      it.ring.material.opacity = (1 - beat) * 0.85
    }
  }

  dispose() {
    this.shaft.dispose(); this.point.dispose(); this.ring.dispose(); this.cone.dispose(); this.beam.material.dispose()
    for (const it of this.items.values()) { it.material.dispose(); it.ring.material.dispose() }
  }
}

const markShape = (points: [number, number][]) => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.12, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3 })
  g.translate(0, 0, -0.045)
  return g
}
const TICK: [number, number][] = [[-0.21, 0.02], [-0.13, 0.1], [-0.05, 0.02], [0.15, 0.24], [0.23, 0.165], [-0.045, -0.135]]
const CROSS: [number, number][] = [[-0.06, 0], [-0.19, 0.13], [-0.13, 0.19], [0, 0.06], [0.13, 0.19], [0.19, 0.13], [0.06, 0], [0.19, -0.13], [0.13, -0.19], [0, -0.06], [-0.13, -0.19], [-0.19, -0.13]]

/** The check mark above a candle once its condition is met. */
export class Ticks {
  readonly group = new THREE.Group()
  private yes = markShape(TICK)
  private no = markShape(CROSS)
  private good = new THREE.MeshStandardMaterial({ color: up, emissive: up, emissiveIntensity: 0.5, roughness: 0.25 })
  private bad = new THREE.MeshStandardMaterial({ color: down, emissive: down, emissiveIntensity: 0.5, roughness: 0.3 })
  private meshes: THREE.Mesh[]

  constructor(play: Play, place: Layout) {
    this.meshes = play.checks.map((c, i) => {
      const mesh = new THREE.Mesh(c.ok ? this.yes : this.no, c.ok ? this.good : this.bad)
      mesh.position.set(...tickOf(play, place, i))
      this.group.add(mesh)
      return mesh
    })
  }

  update(moment: Moment, camera: THREE.Camera) {
    // once the plan is told they have done their work here; the list on the page keeps them
    const leave = clamp01(moment.entry * 3)
    this.meshes.forEach((mesh, i) => {
      const tick = moment.checks[i].tick * (1 - leave)
      mesh.visible = tick > 0.01
      // it lands with a small spin and a little too big
      mesh.scale.setScalar(1.05 * (1 - (1 - tick) ** 3 * Math.cos(tick * 5)) + 0.001)
      mesh.quaternion.copy(camera.quaternion)
      mesh.rotateY(-0.42 + (1 - tick) * 2.6)
    })
  }

  dispose() { this.yes.dispose(); this.no.dispose(); this.good.dispose(); this.bad.dispose() }
}

/** Entry, stop and target: thin sheets of light at their price, from the entry on. */
export class Planes {
  readonly group = new THREE.Group()
  private sheet = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0)
  private rod = new THREE.CylinderGeometry(0.016, 0.016, 1, 8).rotateZ(Math.PI / 2).translate(0.5, 0, 0)
  private items: { key: 'entry' | 'stop' | 'target'; group: THREE.Group; sheet: THREE.MeshBasicMaterial; rod: THREE.MeshBasicMaterial; wall?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; level: number }[] = []
  private from: number
  private width: number

  constructor(play: Play, place: Layout) {
    this.from = place.x(play.entry.i) - GAP * 0.5
    this.width = Math.max(6, place.x(place.n - 1) - this.from + GAP)
    const level = (p: number) => Math.min(HEIGHT * 1.05, Math.max(-0.4, place.y(p)))
    const entry = level(play.entry.price)
    const add = (key: 'entry' | 'stop' | 'target', price: number | null, color: THREE.Color) => {
      if (price === null) return
      const y = level(price)
      const group = new THREE.Group()
      const sheet = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      const rod = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.5) })
      const flat = new THREE.Mesh(this.sheet, sheet)
      flat.rotation.x = -Math.PI / 2
      flat.scale.set(this.width, 1.7, 1)
      const front = new THREE.Mesh(this.rod, rod)
      const back = new THREE.Mesh(this.rod, rod)
      front.scale.x = back.scale.x = this.width
      front.position.z = 0.85
      back.position.z = -0.85
      back.scale.y = back.scale.z = 0.6
      group.add(flat, front, back)
      group.position.set(this.from, y, 0)
      let wall: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | undefined
      if (key !== 'entry') {
        // the space between entry and this level: what you can lose, or win
        wall = new THREE.Mesh(this.sheet, new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uColor: { value: color }, uPower: { value: 0 }, uFlip: { value: y < entry ? 1 : 0 } },
          vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uPower, uFlip;
            void main() { float near = mix(vUv.y, 1. - vUv.y, uFlip); gl_FragColor = vec4(uColor * (.018 + .1 * near * near) * uPower * smoothstep(1., .7, vUv.x), 1.); }`,
        }))
        wall.position.set(0, (entry - y) / 2, -0.9)
        wall.scale.set(this.width, Math.abs(entry - y), 1)
        group.add(wall)
      }
      this.group.add(group)
      this.items.push({ key, group, sheet, rod, wall, level: y })
    }
    add('entry', play.entry.price, bone)
    add('stop', play.stop, down)
    add('target', play.target, up)
  }

  /** Where the word of a plane belongs: on its front edge, `along` of the way. */
  anchor(key: 'entry' | 'stop' | 'target', x: number): Point | null {
    const it = this.items.find((i) => i.key === key)
    return it ? [Math.min(Math.max(x, this.from + 0.6), this.from + this.width), it.level, 0.85] : null
  }

  update(m: Moment) {
    for (const it of this.items) {
      const k = m[it.key]
      it.group.visible = k > 0.005
      it.group.scale.x = Math.max(0.001, k)
      it.sheet.opacity = 0.075 * k * (1 + (1 - k) * 3)
      if (it.wall) it.wall.material.uniforms.uPower.value = k * (1 - m.outcome * 0.4)
    }
  }

  dispose() {
    this.sheet.dispose(); this.rod.dispose()
    for (const it of this.items) { it.sheet.dispose(); it.rod.dispose(); it.wall?.material.dispose() }
  }
}

/** What a scout does while it looks: a sheet of light runs over the candles, and leaves their range marked. */
export class Scan {
  readonly group = new THREE.Group()
  private box = new THREE.PlaneGeometry(1, 1)
  private bar = new THREE.CylinderGeometry(0.014, 0.014, 1, 8).rotateZ(Math.PI / 2)
  private light = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uColor: { value: new THREE.Color() }, uPower: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uPower;
      void main() { vec2 e = smoothstep(vec2(0.), vec2(.06, .03), vUv) * smoothstep(vec2(1.), vec2(.94, .97), vUv); float rim = 1. - e.x * e.y;
        gl_FragColor = vec4(uColor * uPower * (.16 + rim * .9), 1.); }`,
  })
  private barLight = new THREE.MeshBasicMaterial({ transparent: true })
  private sheet = new THREE.Mesh(this.box, this.light)
  private level = new THREE.Mesh(this.bar, this.barLight)
  private under = new THREE.Mesh(this.bar, this.barLight)
  private play: Play
  private place: Layout

  constructor(play: Play, place: Layout) {
    this.play = play
    this.place = place
    this.sheet.rotation.y = Math.PI / 2
    this.sheet.renderOrder = 6
    this.group.add(this.sheet, this.level, this.under)
  }

  update(m: Moment, step: Step) {
    const at = step.kind === 'check' ? step.check : -1
    this.group.visible = at >= 0
    if (at < 0) return
    const { play, place } = this
    const c = play.checks[at]
    const { scan, active } = m.checks[at]
    const color = tint[c.bot]
    const seen = play.candles.slice(c.from, c.to + 1)
    const low = Math.min(...seen.map((x) => place.y(x[3])), place.y(c.price)) - 0.3
    const high = Math.max(...seen.map((x) => place.y(x[2])), place.y(c.price)) + 0.3
    const x0 = place.x(c.from) - GAP * 0.55
    const x1 = place.x(c.to) + GAP * 0.55
    const x = mix(x0, x1, scan)
    this.sheet.visible = scan > 0.01 && scan < 0.995
    this.sheet.position.set(x, (low + high) / 2, 0.05)
    this.sheet.scale.set(1.1, high - low, 1)
    this.light.uniforms.uColor.value.copy(color)
    this.light.uniforms.uPower.value = Math.sin(Math.PI * scan) ** 0.5
    this.barLight.color.copy(color).multiplyScalar(1.35)
    this.barLight.opacity = active
    // more than one candle: the range underneath, and the price they share
    const wide = c.to > c.from
    this.under.visible = scan > 0.01
    this.under.position.set((x0 + x) / 2, low, 0.1)
    this.under.scale.set(Math.max(0.01, x - x0), 1, 1)
    this.level.visible = wide && scan > 0.01
    this.level.position.set((x0 + x) / 2, place.y(c.price), BODY / 2 + 0.05)
    this.level.scale.set(Math.max(0.01, x - x0), 1, 1)
  }

  dispose() { this.box.dispose(); this.bar.dispose(); this.light.dispose(); this.barLight.dispose() }
}

/** Faint rods of light at round prices behind the candles, so a height means something. */
export class Levels {
  readonly group = new THREE.Group()
  readonly prices: number[]
  private bar = new THREE.CylinderGeometry(0.007, 0.007, 1, 5).rotateZ(Math.PI / 2)
  private material = new THREE.MeshBasicMaterial({ color: bone.clone().multiplyScalar(0.05) })

  constructor(place: Layout) {
    this.prices = roundLevels(place.low, place.high)
    const width = place.x(place.n + 7)
    for (const p of this.prices) {
      const mesh = new THREE.Mesh(this.bar, this.material)
      mesh.scale.x = width
      mesh.position.set(width / 2 - GAP * 5, place.y(p), -0.75)
      this.group.add(mesh)
    }
  }

  dispose() { this.bar.dispose(); this.material.dispose() }
}
