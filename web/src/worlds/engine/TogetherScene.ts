import * as THREE from 'three'
import { mix, ramp } from '../film/curve'
import { frameWorld, isTall, viewAt } from '../film/frame'
import { sceneAtUnit, startOf, type Layer } from '../film/timeline'
import { WORLDS } from '../worlds'
import { Backdrop, Dust } from './Backdrop'
import { LOOKS, studioLight } from './look'
import { TeamRing } from './TeamRing'
import { Word3D } from './Word3D'
import type { FilmScene, Moment } from './WorldScene'

const TAU = Math.PI * 2
const v = new THREE.Vector3()

/** The emblem as a solid: the shield of public/emblem.svg, drawn again in units of 1. */
function emblem(shield: THREE.Material, eyes: THREE.Material) {
  const at = (x: number, y: number) => new THREE.Vector2((x - 100) / 86, (100 - y) / 86)
  const outer = new THREE.Shape([at(100, 14), at(176, 50), at(168, 134), at(100, 186), at(32, 134), at(24, 50)])
  outer.holes.push(new THREE.Path([at(100, 29), at(37, 59), at(44, 128), at(100, 170), at(156, 128), at(163, 59)]))
  const solid = (shape: THREE.Shape, depth: number) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 2 })
    return g.translate(0, 0, -depth / 2)
  }
  const group = new THREE.Group()
  group.add(new THREE.Mesh(solid(outer, 0.2), shield))
  for (const eye of [[at(50, 84), at(93, 97), at(91, 110), at(56, 101)], [at(150, 84), at(107, 97), at(109, 110), at(144, 101)]]) {
    group.add(new THREE.Mesh(solid(new THREE.Shape(eye), 0.12), eyes))
  }
  return group
}

/** One company: the emblem, the five roles around it, and the nine worlds as coloured lights further out. */
export class TogetherScene implements FilmScene {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 140)
  readonly complete = true
  readonly ring = new TeamRing(LOOKS.together)
  private spin = new THREE.Group()
  private backdrop = new Backdrop(LOOKS.together, 'stars', 0.3)
  private dust = new Dust(LOOKS.together)
  private word = new Word3D('SAMEN', LOOKS.together)
  private wordBox = new THREE.Group()
  private worlds: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[]
  private environment: THREE.WebGLRenderTarget
  private shield = new THREE.MeshPhysicalMaterial({ color: '#191a16', roughness: 0.26, metalness: 0.85, clearcoat: 0.6 })
  private eyes = new THREE.MeshBasicMaterial({ color: new THREE.Color('#A6CF6A').multiplyScalar(2.4) })
  private follow = new THREE.PointLight('#ECE9E1', 16, 14)
  private aspect = 0
  /** a tall screen has the headline above the ring */
  private low = 0

  constructor(gl: THREE.WebGLRenderer) {
    this.environment = studioLight(gl, LOOKS.together)
    this.scene.environment = this.environment.texture
    this.spin.add(emblem(this.shield, this.eyes))
    this.wordBox.add(this.word.group)
    const ball = new THREE.SphereGeometry(0.075, 20, 14)
    this.worlds = WORLDS.map((w) => new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: new THREE.Color(w.accent).multiplyScalar(2.2) })))
    this.scene.add(this.backdrop.mesh, this.wordBox, this.dust.points, this.spin, this.ring.group, this.follow, ...this.worlds)
  }

  update(layer: Layer, m: Moment) {
    const { object, at: w } = layer
    const tall = isTall(m.aspect)
    if (this.aspect !== m.aspect) {
      this.aspect = m.aspect
      const { width } = viewAt(frameWorld(sceneAtUnit(startOf('together') + 0.15).layer.camera, m.aspect), m.aspect, 2.5)
      this.word.layout(tall, tall ? width * 0.93 : Math.min(width * 0.8, 12))
      this.ring.shape(tall, tall ? 1.02 : 1)
      this.low = tall ? -0.62 : 0
      this.spin.position.y = this.ring.group.position.y = this.low
    }
    const shot = frameWorld(layer.camera, m.aspect)
    this.camera.aspect = m.aspect
    this.camera.fov = shot.fov
    this.camera.position.set(shot.position[0] + m.turn.leanX * 0.3, shot.position[1] + m.turn.leanY * 0.2, shot.position[2])
    this.camera.lookAt(v.set(...shot.target))
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()

    this.spin.scale.setScalar(mix(0.6, tall ? 0.55 : 0.72, ramp(-0.5, 0.3, w)))
    this.spin.rotation.set(m.turn.pitch - m.turn.leanY * 0.1, m.turn.yaw + m.turn.leanX * 0.3 + Math.sin(m.time * 0.3) * 0.2 - 0.1, 0)
    this.wordBox.rotation.y = Math.atan2(this.camera.position.x, this.camera.position.z) * 0.72
    this.wordBox.position.y = tall ? 0.8 : 0.5
    this.word.update({ show: object.word, recede: object.recede, speed: m.speed, time: m.time, lean: m.turn.leanX })
    this.word.group.position.z += -2.5
    this.ring.update(object.team, object.job, m.time, this.camera, m.role)

    const out = ramp(-0.6, 0.3, w)
    this.worlds.forEach((ball, i) => {
      const a = (i / this.worlds.length) * TAU + m.time * 0.05 + w * 0.35
      const r = mix(0.4, tall ? 1.75 : 3.5, out)
      ball.position.set(Math.sin(a) * r * (tall ? 0.82 : 1), Math.sin(a + 0.8) * 0.5 + (tall ? Math.cos(a) * 1.12 : 0.1) + this.low * 1.25, Math.cos(a) * r * 0.8 - 0.5)
      ball.scale.setScalar(out)
    })
    this.backdrop.mesh.position.copy(this.camera.position)
    const air = this.backdrop.mesh.material.uniforms
    air.uTime.value = m.time
    air.uPointer.value.set(m.turn.leanX, m.turn.leanY)
    air.uPower.value = 0.55
    this.dust.update(m.time, m.unit, m.pixelRatio, m.tier.particles)
    this.follow.position.set(m.turn.leanX * 3, m.turn.leanY * 2 + 1, 3.4)
  }

  dispose() {
    this.spin.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    this.worlds[0].geometry.dispose()
    this.worlds.forEach((b) => b.material.dispose())
    for (const part of [this.ring, this.backdrop, this.dust, this.word, this.environment, this.shield, this.eyes]) part.dispose()
  }
}
