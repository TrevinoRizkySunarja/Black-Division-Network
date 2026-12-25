import * as THREE from 'three'
import { mix, ramp } from '../film/curve'
import { frameWorld, isTall, viewAt } from '../film/frame'
import type { Tier } from '../film/quality'
import { WORLD_LENGTH, sceneAtUnit, startOf, type Layer } from '../film/timeline'
import { WORLDS, type WorldKey } from '../worlds'
import { Backdrop, Dust } from './Backdrop'
import { Flock } from './Flock'
import { createKit, type Kit, type MaterialName } from './kit'
import { loadHero } from './loader'
import { LOOKS, studioLight } from './look'
import { RECIPES, type Recipe } from './recipes'
import { standIn } from './standins'
import { TeamRing } from './TeamRing'
import { Word3D } from './Word3D'

/** What a scene may know about this moment, next to its own layer. */
export type Moment = {
  time: number
  unit: number
  speed: number
  aspect: number
  pixelRatio: number
  tier: Tier
  turn: { yaw: number; pitch: number; leanX: number; leanY: number }
  /** the role the visitor picked, or -1 */
  role: number
  /** 0..1, the dive into the object when a world is entered */
  enter: number
}
/** Every scene of the film, whatever it is made of. */
export type FilmScene = {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  update: (layer: Layer, moment: Moment) => void
  /** true once the object is there (a studio file has to arrive first) */
  readonly complete: boolean
  dispose: () => void
}

type Part = { node: THREE.Object3D; rest: THREE.Vector3; way: THREE.Vector3; spin: number }
const REST_Z = -2.5
const view = new THREE.Matrix4()
const v = new THREE.Vector3()

export class WorldScene implements FilmScene {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 140)
  readonly kit: Kit
  readonly ring: TeamRing
  /** the object, turned: the outline and the flying points are taken from here */
  readonly pivot = new THREE.Group()
  /** goes up when the object is replaced, so points sampled from it are taken again */
  version = 0
  private recipe: Recipe
  private spin = new THREE.Group()
  complete = false
  private model: THREE.Group | null = null
  private parts: Part[] = []
  private flocks: Flock[]
  private word: Word3D
  private wordBox = new THREE.Group()
  private backdrop: Backdrop
  private dust: Dust
  private environment: THREE.WebGLRenderTarget
  private key: THREE.SpotLight
  private rim: THREE.PointLight
  private follow: THREE.PointLight
  private refraction: boolean | null = null
  private started = false
  private abort = new AbortController()
  private fog: THREE.Fog
  private wordFit = { width: 1, tall: false, aspect: 0 }
  private world: WorldKey

  constructor(gl: THREE.WebGLRenderer, world: WorldKey, onObject: () => void) {
    this.world = world
    const look = LOOKS[world]
    this.recipe = RECIPES[world]
    this.kit = createKit(look, this.recipe.body, this.recipe.lamp, this.recipe.tint, this.recipe.paper)
    // whatever stands behind the object sinks into the dark
    this.scene.fog = this.fog = new THREE.Fog(look.deep.clone().multiplyScalar(0.12), 8, 18)
    this.environment = studioLight(gl, look)
    this.scene.environment = this.environment.texture

    this.backdrop = new Backdrop(look, this.recipe.pattern, this.recipe.glow)
    this.dust = new Dust(look)
    this.word = new Word3D(WORLDS.find((w) => w.key === world)!.word, look)
    this.wordBox.add(this.word.group)
    this.ring = new TeamRing(look)
    this.flocks = this.recipe.flocks(this.kit)

    this.key = new THREE.SpotLight(look.light.clone().lerp(new THREE.Color('#ffffff'), 0.5), 250, 30, 0.42, 0.7)
    this.key.position.set(3.4, 6, 5)
    this.key.shadow.mapSize.set(1024, 1024)
    this.key.shadow.camera.near = 3
    this.key.shadow.camera.far = 14
    this.key.shadow.bias = -0.0004
    this.key.shadow.normalBias = 0.02
    this.rim = new THREE.PointLight(look.accent, 60, 14)
    this.rim.position.set(-2.6, 1.6, -2.4)
    this.follow = new THREE.PointLight(look.light, 9, 12)

    this.spin.add(this.pivot)
    this.scene.add(this.backdrop.mesh, this.wordBox, this.dust.points, this.spin, this.ring.group,
      this.key, this.key.target, this.rim, this.follow, ...this.flocks.map((f) => f.mesh))

    void loadHero(world, this.abort.signal).then((object) => {
      if (this.abort.signal.aborted) return
      // no file: the object is built here, so a world is never empty
      if (object) this.dress(object)
      this.model = object ?? standIn(world, this.kit)
      this.adopt(this.model)
      this.complete = true
      onObject()
    })
  }

  /** The studio names its materials; the engine's own go on, so nine artists' files share one light. */
  private dress(object: THREE.Group) {
    object.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const old = node.material as THREE.MeshStandardMaterial
      const name = (['body', 'accent', 'light', 'glass'] as MaterialName[]).find((n) => old.name.startsWith(n))
      if (!name) return
      node.material = this.kit[name]
      if (name !== 'glass' && old.side === THREE.DoubleSide) this.kit[name].side = THREE.DoubleSide
      old.dispose()
    })
    const looseOf = (m: THREE.Material) => {
      const name = (Object.keys(this.kit.loose) as MaterialName[]).find((n) => this.kit[n] === m)
      return name ? this.kit.loose[name] : m
    }
    // three small parts to scatter, next to what the recipe already has
    const small = [1, 2, 3].flatMap((n) => {
      const node = object.getObjectByName(`float_${n}`)
      if (!node) return []
      const found: THREE.Mesh[] = []
      node.traverse((o) => { if (o instanceof THREE.Mesh) found.push(o) })
      node.updateWorldMatrix(true, true)
      const inverse = node.matrixWorld.clone().invert()
      const flocks = found.map((mesh) => {
        const geometry = mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld))
        return new Flock(geometry, looseOf(mesh.material as THREE.Material), 7, this.recipe.floats, 20 + n, true)
      })
      node.removeFromParent()
      return flocks
    })
    this.flocks.push(...small)
    this.scene.add(...small.map((f) => f.mesh))
  }

  private adopt(object: THREE.Group) {
    this.version++
    this.pivot.add(object)
    object.updateWorldMatrix(true, true)
    this.parts = [1, 2, 3, 4].flatMap((n): Part[] => {
      const node = object.getObjectByName(`open_${n}`)
      if (!node) return []
      const rest = node.position.clone()
      const way = rest.clone()
      // parts that lie on top of each other fan out along the depth
      if (way.length() < 0.08) way.set((n - 2.5) * 0.25, (n % 2 ? 1 : -1) * 0.2, (n - 2.5) * 0.5)
      const own = this.recipe.ways?.[n - 1]
      return [{ node, rest, way: own ? new THREE.Vector3(...own) : way.normalize(), spin: n % 2 ? 1 : -1 }]
    })
    object.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const glows = node.material === this.kit.light || node.material === this.kit.glass
      node.castShadow = !glows
      node.receiveShadow = !glows
    })
  }

  /** The word fills the width of the frame at the moment it is read. */
  private fitWord(aspect: number) {
    if (this.wordFit.aspect === aspect) return
    const tall = isTall(aspect)
    const { camera } = sceneAtUnit(startOf(this.world) + 0.3).layer
    const { width } = viewAt(frameWorld(camera, aspect), aspect, -REST_Z)
    // very wide windows: the letters stop growing before they leave the top and bottom
    this.wordFit = { width: tall ? width * 0.93 : Math.min(width * 0.97, 13.4), tall, aspect }
    this.word.layout(tall, this.wordFit.width)
    this.ring.shape(tall)
  }

  update(layer: Layer, m: Moment) {
    const { object, at: w } = layer
    const tall = isTall(m.aspect)
    this.fitWord(m.aspect)
    if (this.refraction !== m.tier.refraction) {
      this.refraction = m.tier.refraction
      this.kit.refract(this.refraction)
    }
    // on or off is decided once; later a lighter tier only fades the shadow, which needs no new shaders
    if (!this.started) this.key.castShadow = m.tier.shadows
    this.started = true
    this.key.shadow.intensity = m.tier.shadows ? 1 : 0

    const shot = frameWorld(layer.camera, m.aspect)
    const { camera } = this
    camera.aspect = m.aspect
    camera.fov = shot.fov
    camera.position.set(...shot.position)
    v.set(...shot.target)
    // the camera itself gives in a little to the pointer
    camera.position.x += m.turn.leanX * 0.3
    camera.position.y += m.turn.leanY * 0.18
    camera.position.lerp(v, m.enter * 0.72)
    camera.lookAt(v)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const away = camera.position.distanceTo(v)
    this.fog.near = away + 0.6
    this.fog.far = away + 7.5

    const small = tall ? mix(1.12, 0.62, object.team) : mix(1.34, 1.02, Math.max(object.team, object.open * 0.7))
    this.spin.scale.setScalar(object.scale * small)
    this.spin.position.y = Math.sin(m.time * 0.7) * 0.035
    this.spin.rotation.set(m.turn.pitch - m.turn.leanY * 0.1 + m.speed * 0.12, object.turn + (this.recipe.face ?? 0) * (1 - object.team) + m.turn.yaw + m.turn.leanX * 0.22, -m.speed * 0.05)
    for (const { node, rest, way, spin } of this.parts) {
      node.position.copy(rest).addScaledVector(way, Math.max(object.open, this.recipe.air ?? 0) * this.recipe.spread * (tall ? 0.62 : 1))
      node.rotation.y = object.open * spin * 0.2
    }

    this.wordBox.rotation.y = Math.atan2(camera.position.x, camera.position.z) * 0.72
    this.word.group.position.x = -m.turn.leanX * 0.12
    this.wordBox.position.set(0, tall ? 0.62 : 0.34, 0)
    this.word.update({ show: object.word, recede: object.recede, speed: m.speed, time: m.time, lean: m.turn.leanX })
    this.word.group.position.z += REST_Z

    this.ring.update(object.team, object.job, m.time, camera, m.role)
    const state = { w, time: m.time, speed: m.speed, open: object.open, team: object.team, tall, view: view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse) }
    for (const flock of this.flocks) flock.update(state, flock.mesh.count > 60 || m.tier.particles === 1 ? m.tier.particles : 1)

    this.backdrop.mesh.position.copy(camera.position)
    const air = this.backdrop.mesh.material.uniforms
    air.uTime.value = m.time
    air.uPointer.value.set(m.turn.leanX, m.turn.leanY)
    air.uPower.value = mix(0.35, 1, ramp(-0.7, 0.05, w)) * mix(1, 0.72, Math.max(object.open, object.team)) + m.enter * 1.5
    air.uRise.value = tall ? 0.1 : 0
    this.dust.update(m.time, m.unit, m.pixelRatio, m.tier.particles)

    this.follow.position.set(m.turn.leanX * 3.2, m.turn.leanY * 2.2 + 0.4, 3.1)
    this.key.position.set(3.4 + m.turn.leanX * 1.2, 6, 5)
    this.kit.shine((2.3 + object.open * 1.2 + Math.sin(m.time * 1.7) * 0.22) * (this.recipe.lamp ?? 1) + m.enter * 6)
  }

  /** Middle of the light the exit starts from, on screen, 0..1. */
  heart(out: THREE.Vector2): THREE.Vector2 {
    this.spin.updateWorldMatrix(true, false)
    v.set(...this.recipe.heart).applyMatrix4(this.spin.matrixWorld).project(this.camera)
    return out.set(Math.min(0.85, Math.max(0.15, v.x * 0.5 + 0.5)), Math.min(0.85, Math.max(0.15, v.y * 0.5 + 0.5)))
  }

  /** Everything except the object, off or on: for the outline in the mask. */
  aloneWhile(draw: () => void) {
    // lights stay: taking them away would make every material compile again
    const hidden = this.scene.children.filter((c) => c !== this.spin && c.visible && !(c instanceof THREE.Light))
    hidden.forEach((c) => { c.visible = false })
    draw()
    hidden.forEach((c) => { c.visible = true })
  }

  static readonly length = WORLD_LENGTH

  dispose() {
    this.abort.abort()
    if (this.model) free(this.model)
    this.flocks.forEach((f) => { f.mesh.geometry.dispose(); (f.mesh.material as THREE.Material).dispose(); f.dispose() })
    this.word.dispose()
    this.ring.dispose()
    this.backdrop.dispose()
    this.dust.dispose()
    this.environment.dispose()
    this.key.dispose()
    this.kit.dispose()
  }
}

function free(root: THREE.Object3D) {
  root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
}
