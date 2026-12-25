import * as THREE from 'three'
import { mix, ramp, smooth, clamp01 } from '../film/curve'
import type { Look } from './Compositor'

const TRAIL = 26
const at = new THREE.Vector3()
const m = new THREE.Matrix4()
const q = new THREE.Quaternion()
const size = new THREE.Vector3()

/** Five lights around the object, Tracker to Reflector, and the job that goes from hand to hand. */
export class TeamRing {
  readonly group = new THREE.Group()
  /** where each role stands, in world space, for the names in the page */
  readonly anchors = Array.from({ length: 5 }, () => new THREE.Vector3())
  private lamps: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[]
  private halos: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[]
  private job: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
  private path: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>
  private lamp: THREE.Color
  private radius = { x: 2.15, y: 2.15, tilt: 0 }

  constructor(look: Look) {
    this.lamp = look.light.clone().lerp(look.accent, 0.45)
    const ball = new THREE.SphereGeometry(0.085, 20, 14)
    const ring = new THREE.RingGeometry(0.17, 0.185, 40)
    this.lamps = this.anchors.map(() => new THREE.Mesh(ball, new THREE.MeshBasicMaterial()))
    this.halos = this.anchors.map(() => new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })))
    this.job = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: look.light.clone().multiplyScalar(3.2) }), TRAIL)
    this.job.frustumCulled = false
    this.path = new THREE.Mesh(new THREE.TorusGeometry(1, 0.0035, 6, 160), new THREE.MeshBasicMaterial({ color: this.lamp.clone().multiplyScalar(0.7), transparent: true }))
    this.group.add(...this.lamps, ...this.halos, this.job, this.path)
  }

  /** On a tall screen the ring stands up and gets narrow, so five names still fit. */
  shape(tall: boolean, scale = 1) {
    this.radius = tall ? { x: 0.98 * scale, y: 1.3 * scale, tilt: 1.12 } : { x: 2.2 * scale, y: 2.0 * scale, tilt: 0.14 }
  }

  private point(angle: number, out: THREE.Vector3) {
    const { x, y, tilt } = this.radius
    const fx = Math.sin(angle) * x
    const f = Math.cos(angle) * y
    return out.set(fx, f * Math.sin(tilt), f * Math.cos(tilt))
  }

  /** `job` 0..5: rests with a role, then travels on in the last part of its step. */
  update(team: number, job: number, time: number, camera: THREE.Camera, active: number) {
    this.group.visible = team > 0.001
    if (!this.group.visible) return
    // clockwise from the back left, so the five read from left to right through the front
    const angleOf = (step: number) => mix(-2.36, 2.36, step / 4)
    const step = Math.min(4, Math.floor(job))
    const place = Math.min(4, step + smooth(clamp01((job - step - 0.5) / 0.5)))
    this.lamps.forEach((lampMesh, i) => {
      const born = ramp(i * 0.12, i * 0.12 + 0.5, team)
      this.point(angleOf(i), at).multiplyScalar(mix(0.2, 1, born))
      lampMesh.position.copy(at)
      this.group.localToWorld(this.anchors[i].copy(at))
      const near = active >= 0 ? (active === i ? 1 : 0) : 1 - clamp01(Math.abs(place - i) * 1.6)
      const seen = place >= i - 0.05 ? 1 : 0.42
      lampMesh.material.color.copy(this.lamp).multiplyScalar((0.7 + 3.4 * near) * seen * born)
      lampMesh.scale.setScalar((0.62 + 0.75 * near) * born + 0.001)
      const halo = this.halos[i]
      halo.position.copy(at)
      halo.quaternion.copy(camera.quaternion)
      halo.scale.setScalar(1 + near * 0.55 + near * 0.12 * Math.sin(time * 3))
      halo.material.color.copy(this.lamp).multiplyScalar((0.35 + near * 1.5) * born)
    })
    for (let i = 0; i < TRAIL; i++) {
      const back = Math.max(0, place - (i * i * 0.0011 + i * 0.012))
      this.point(angleOf(back), at)
      at.y += Math.sin(back * Math.PI) ** 2 * 0.1
      size.setScalar(team * (1 - i / TRAIL) ** 1.4)
      this.job.setMatrixAt(i, m.compose(at, q, size))
    }
    this.job.instanceMatrix.needsUpdate = true
    this.path.scale.set(this.radius.x * team, this.radius.y * team, 1)
    this.path.rotation.x = Math.PI / 2 - this.radius.tilt
    this.path.material.opacity = 0.5 * team
  }

  dispose() {
    this.lamps[0].geometry.dispose()
    this.halos[0].geometry.dispose()
    for (const x of [...this.lamps, ...this.halos]) x.material.dispose()
    this.job.geometry.dispose()
    this.job.material.dispose()
    this.job.dispose()
    this.path.geometry.dispose()
    this.path.material.dispose()
  }
}
