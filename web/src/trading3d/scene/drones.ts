import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { ROLES, type Role } from '../../worlds/worlds'
import type { Scout } from '../core/layout'
import { tint } from './look'

const goal = new THREE.Vector3()
const from = new THREE.Vector3()
const turn = new THREE.Quaternion()
const face = new THREE.Matrix4()
const UP = new THREE.Vector3(0, 1, 0)

type Drone = {
  group: THREE.Group
  /** parts that turn by themselves: mesh, axis, turns per second */
  spin: [THREE.Object3D, 'x' | 'y' | 'z', number][]
  eye: THREE.MeshBasicMaterial
  soft: THREE.MeshBasicMaterial
}

/**
 * Five small scouts, each with a shape and a lamp of its own. Tracker: four rotors and one big lens, the one that looks.
 * Predictor: a ball in two turning rings. Commander: a flat hexagon with a wide visor. Maker: a block with two arms.
 * Reflector: a mirror ball with a dish.
 */
export class Drones {
  readonly group = new THREE.Group()
  private drones = new Map<Role, Drone>()
  private trash: { dispose: () => void }[] = []

  constructor(env: THREE.Texture) {
    const keep = <T extends { dispose: () => void }>(x: T) => { this.trash.push(x); return x }
    const shell = keep(new THREE.MeshPhysicalMaterial({ color: '#1b1f1e', roughness: 0.34, metalness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.2, envMap: env, envMapIntensity: 1.5 }))
    const pale = keep(new THREE.MeshPhysicalMaterial({ color: '#c9ccc6', roughness: 0.3, metalness: 0.35, clearcoat: 0.7, envMap: env, envMapIntensity: 0.9 }))
    const mirror = keep(new THREE.MeshStandardMaterial({ color: '#dfe6e4', roughness: 0.06, metalness: 1, envMap: env, envMapIntensity: 1.7 }))
    const part = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(keep(geometry), material)
      mesh.position.set(x, y, z)
      parent.add(mesh)
      return mesh
    }

    const ball = new THREE.SphereGeometry(0.2, 28, 20)
    const duct = new THREE.TorusGeometry(0.13, 0.02, 10, 28)
    const blade = new THREE.CircleGeometry(0.12, 24)
    const lens = new THREE.SphereGeometry(0.075, 20, 14)

    for (const { key } of ROLES) {
      const group = new THREE.Group()
      const eye = keep(new THREE.MeshBasicMaterial({ color: tint[key] }))
      const soft = keep(new THREE.MeshBasicMaterial({ color: tint[key], transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))
      const spin: Drone['spin'] = []
      const rotor = (x: number, y: number, z: number, size = 1) => {
        const ring = part(group, duct, shell, x, y, z)
        ring.rotation.x = Math.PI / 2
        ring.scale.setScalar(size)
        const disc = part(ring, blade, soft)
        disc.scale.setScalar(0.98)
      }
      if (key === 'tracker') {
        part(group, ball, shell).scale.set(1, 0.78, 1.1)
        part(group, new THREE.TorusGeometry(0.105, 0.026, 12, 32), pale, 0, 0, 0.19)
        part(group, lens, eye, 0, 0, 0.185)
        for (const [x, z] of [[-0.3, 0.17], [0.3, 0.17], [-0.3, -0.2], [0.3, -0.2]]) {
          rotor(x, 0.06, z)
          const arm = part(group, new THREE.CylinderGeometry(0.016, 0.022, 0.24, 8), shell, x * 0.6, 0.03, z * 0.55)
          arm.rotation.z = Math.PI / 2
          arm.rotation.y = -Math.atan2(z, x)
        }
      }
      if (key === 'predictor') {
        part(group, ball, shell).scale.setScalar(0.8)
        part(group, lens, eye, 0, 0, 0.115).scale.setScalar(1.05)
        const outer = part(group, new THREE.TorusGeometry(0.33, 0.014, 10, 64), pale)
        const inner = part(outer, new THREE.TorusGeometry(0.255, 0.012, 10, 56), eye)
        outer.rotation.x = 1.1
        spin.push([outer, 'y', 0.16], [inner, 'x', 0.27])
      }
      if (key === 'commander') {
        const hex = part(group, new THREE.CylinderGeometry(0.34, 0.27, 0.13, 6), shell)
        hex.rotation.y = Math.PI / 6
        const cap = part(group, new THREE.CylinderGeometry(0.16, 0.24, 0.07, 6), pale, 0, 0.095, 0)
        cap.rotation.y = Math.PI / 6
        part(group, new RoundedBoxGeometry(0.28, 0.035, 0.05, 2, 0.016), eye, 0, 0.01, 0.275)
        for (const x of [-0.42, 0.42]) rotor(x, 0, -0.02, 0.85)
      }
      if (key === 'maker') {
        part(group, new RoundedBoxGeometry(0.34, 0.27, 0.3, 3, 0.07), pale)
        part(group, new RoundedBoxGeometry(0.24, 0.13, 0.05, 2, 0.02), shell, 0, 0.02, 0.145)
        for (const x of [-0.055, 0.055]) part(group, lens, eye, x, 0.02, 0.165).scale.setScalar(0.42)
        rotor(0, 0.2, 0, 1.35)
        for (const s of [-1, 1]) {
          const arm = part(group, new THREE.CylinderGeometry(0.016, 0.016, 0.26, 8), shell, s * 0.23, -0.1, 0.1)
          arm.rotation.set(0.9, 0, s * 0.35)
          part(group, new THREE.SphereGeometry(0.028, 12, 8), eye, s * 0.27, -0.18, 0.21)
        }
      }
      if (key === 'reflector') {
        part(group, ball, mirror)
        part(group, new THREE.TorusGeometry(0.215, 0.022, 10, 48), shell).rotation.x = Math.PI / 2
        part(group, lens, eye, 0, 0, 0.17).scale.setScalar(0.72)
        const dish = part(group, new THREE.SphereGeometry(0.2, 28, 10, 0, Math.PI * 2, 0, 0.9), pale, 0, 0.42, -0.02)
        dish.scale.set(1, -0.55, 1)
        part(group, new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), shell, 0, 0.27, -0.02)
        spin.push([dish, 'y', 0.4])
      }
      group.scale.setScalar(1.3)
      this.group.add(group)
      this.drones.set(key, { group, spin, eye, soft })
    }
  }

  /** `look` is what a busy scout turns to; the others look at the visitor. */
  update(scouts: Scout[], look: THREE.Vector3 | null, camera: THREE.Vector3, time: number) {
    for (const s of scouts) {
      const d = this.drones.get(s.role)!
      from.set(...s.at)
      d.group.position.copy(from)
      goal.copy(camera)
      if (look && s.busy > 0) goal.lerp(look, s.busy * 0.85)
      face.lookAt(goal, from, UP)
      d.group.quaternion.setFromRotationMatrix(face)
      // it leans into its flight, like everything that flies on rotors
      d.group.quaternion.multiply(turn.setFromEuler(new THREE.Euler(s.speed * 0.35, 0, -s.heading * s.speed * 0.6)))
      for (const [mesh, axis, turns] of d.spin) mesh.rotation[axis] = time * turns * Math.PI * 2
      // a scout at work shines, one that waits only glows
      const blink = 0.92 + 0.08 * Math.sin(time * 2 + s.at[0])
      d.eye.color.copy(tint[s.role]).multiplyScalar((1.15 + 2.6 * s.busy) * blink)
      d.soft.opacity = 0.1 + 0.16 * s.busy + 0.1 * s.speed
    }
  }

  dispose() { this.trash.forEach((x) => x.dispose()) }
}
