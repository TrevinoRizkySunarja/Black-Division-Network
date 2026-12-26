import * as THREE from 'three'
import { ramp } from '../film/curve'
import { random } from './kit'

/** What loose parts may react to. */
export type FlockState = {
  /** screens since the world began; negative while it is still coming in */
  w: number
  time: number
  /** -1..1, how fast the visitor scrolls */
  speed: number
  open: number
  team: number
  tall: boolean
  /** 0..1, how far the visitor has gone into the object: everything loose steps aside */
  enter: number
  /** where a word is being read, in -1..1 on screen, and how much it wants the place to itself (0..1) */
  quiet: { left: number; right: number; bottom: number; top: number; power: number }
  /** projection times view: where a part ends up on screen */
  view: THREE.Matrix4
}
export type Seed = { a: number; b: number; c: number; d: number; i: number; n: number }
/** Puts one part in place for this moment. A scale of 0 hides it. */
export type Place = (part: THREE.Object3D, seed: Seed, state: FlockState) => void

const part = new THREE.Object3D()
const on = new THREE.Vector3()

/** Where the three texts stand once the object is open, on a wide window: left, right, bottom, top. */
const TEXTS = [[-0.84, -0.3, 0.2, 0.66], [0.3, 0.76, -0.12, 0.4], [-0.76, -0.24, -0.56, -0.12]]
const between = (v: number, low: number, high: number) => ramp(low - 0.09, low, v) * ramp(high + 0.09, high, v)

/** 0 where a loose part would cross the menu, the texts or the buttons; 1 in the free part of the window. */
export function roomFor(x: number, y: number, tall: boolean, open = 0): number {
  const room = roomAround(x, y, tall)
  if (tall || open <= 0 || room <= 0) return room
  const covered = Math.max(...TEXTS.map(([l, r, b, t]) => between(x, l, r) * between(y, b, t)))
  return room * (1 - covered * ramp(0, 0.4, open))
}
function roomAround(x: number, y: number, tall: boolean): number {
  const menu = 1 - ramp(0.68, 0.84, y)
  if (tall) return menu * ramp(-0.34, -0.12, y)
  const foot = ramp(-0.12, -0.4, y)
  return menu * (1 - foot * ramp(-0.08, -0.3, x)) * (1 - foot * ramp(0.5, 0.66, x)) * ramp(-0.82, -0.62, y)
}

/** Many copies of one shape in one draw call, each placed by a pure function of the moment. */
export class Flock {
  readonly mesh: THREE.InstancedMesh
  private seeds: Seed[]
  private place: Place
  private shy: boolean

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, place: Place, seed = 5, shy = false) {
    const r = random(seed * 7919)
    this.place = place
    this.shy = shy
    this.seeds = Array.from({ length: count }, (_, i) => ({ a: r(), b: r(), c: r(), d: r(), i, n: count }))
    this.mesh = new THREE.InstancedMesh(geometry, material, count)
    this.mesh.frustumCulled = false
  }

  update(state: FlockState, share: number) {
    const count = Math.max(1, Math.round(this.seeds.length * share))
    this.mesh.count = count
    for (let i = 0; i < count; i++) {
      part.position.set(0, 0, 0)
      part.rotation.set(0, 0, 0)
      part.scale.setScalar(1)
      this.place(part, this.seeds[i], state)
      if (this.shy) {
        on.copy(part.position).applyMatrix4(state.view)
        const { quiet } = state
        const onWord = quiet.power * between(on.x, quiet.left, quiet.right) * between(on.y, quiet.bottom, quiet.top)
        // close to the camera things are large and out of focus for the eye: the object comes first
        const close = ramp(0.5, 1.6, part.position.z)
        part.scale.multiplyScalar(roomFor(on.x, on.y, state.tall, state.open) * (1 - onWord) * (1 - 0.8 * close))
      }
      if (state.enter > 0) part.scale.multiplyScalar(1 - ramp(0, 0.6, state.enter))
      part.updateMatrix()
      this.mesh.setMatrixAt(i, part.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }

  dispose() { this.mesh.dispose() }
}
