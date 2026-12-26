import * as THREE from 'three'
import { mix, ramp } from '../film/curve'
import { COVERS, coverCamera, roomNow } from '../film/cover'
import { frameWorld, isTall } from '../film/frame'
import { afterJump, lightAt } from '../film/light'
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
import { WordStage, shiftView, type Window } from './WordStage'

/** What a scene may know about this moment, next to its own layer. */
export type Moment = {
  time: number
  unit: number
  speed: number
  aspect: number
  /** the window in CSS pixels */
  window: Window
  pixelRatio: number
  tier: Tier
  turn: { yaw: number; pitch: number; leanX: number; leanY: number }
  /** the role the visitor picked, or -1 */
  role: number
  /** 0..1, on the way to the shot of the cover when a world is entered; the rest goes dark */
  enter: number
  /** 0..1, a jump that is still going on; 1 when there is none */
  jump: number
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
/** the shot in which the word is read, and the closest one while it is there */
const READ = 0.32
const NEAR = 0.66
const COLD = new THREE.Color('#b9cbe0')
const view = new THREE.Matrix4()
const v = new THREE.Vector3()
const from = new THREE.Spherical()
const to = new THREE.Spherical()
const goal = new THREE.Vector3()
/** The shortest way round: a visitor may have turned the object several times. */
const turnTo = (a: number, b: number, t: number) => a + (THREE.MathUtils.euclideanModulo(b - a + Math.PI, Math.PI * 2) - Math.PI) * t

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
  private word: WordStage
  /** the parts that are the head, for the one cover where only the head is turned */
  private head: THREE.Object3D[] = []
  private warm: THREE.Color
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
  private shaped: boolean | null = null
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
    this.word = new WordStage(WORLDS.find((w) => w.key === world)!.word, look)
    this.ring = new TeamRing(look)
    this.flocks = this.recipe.flocks(this.kit)

    this.warm = look.light.clone().lerp(new THREE.Color('#ffffff'), 0.4)
    this.key = new THREE.SpotLight(this.warm.clone(), 250, 30, 0.36, 0.8)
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
    this.scene.add(this.backdrop.mesh, this.word.box, this.dust.points, this.spin, this.ring.group,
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
    if (COVERS[this.world].pose.bust) this.head = ['hero', 'open_1', 'open_2', 'open_3'].flatMap((name) => object.getObjectByName(name) ?? [])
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

  private fitWindow(window: Window, aspect: number, tall: boolean) {
    const shot = (w: number) => frameWorld(sceneAtUnit(startOf(this.world) + w).layer.camera, aspect)
    this.word.fit(window, shot(READ), shot(NEAR), this.recipe.top * (tall ? 1.12 : 1.34))
    if (this.shaped === tall) return
    this.shaped = tall
    this.ring.shape(tall)
  }

  update(layer: Layer, m: Moment) {
    const { object, at: w } = layer
    const { enter } = m
    const tall = isTall(m.aspect)
    this.fitWindow(m.window, m.aspect, tall)
    if (this.refraction !== m.tier.refraction) {
      this.refraction = m.tier.refraction
      this.kit.refract(this.refraction)
    }
    // on or off is decided once; later a lighter tier only fades the shadow, which needs no new shaders
    if (!this.started) this.key.castShadow = m.tier.shadows
    this.started = true
    this.key.shadow.intensity = m.tier.shadows ? 1 : 0
    // everything that is not the object goes out first
    const alone = 1 - ramp(0, 0.65, enter)

    const shot = frameWorld(layer.camera, m.aspect)
    const { camera } = this
    camera.aspect = m.aspect
    camera.fov = shot.fov
    camera.position.set(...shot.position)
    v.set(...shot.target)
    // the camera itself gives in a little to the pointer
    camera.position.x += m.turn.leanX * 0.3 * (1 - enter)
    camera.position.y += m.turn.leanY * 0.18 * (1 - enter)
    // while the word is read the object stands lower, so the letters are free
    let across = 0
    let down = this.word.room * (1 - object.recede)
    if (enter > 0) {
      // the shot of the cover, along an arc around the object
      const cover = coverCamera(this.world, m.window.width, m.window.fold, m.window.height, roomNow())
      from.setFromVector3(camera.position.sub(v))
      to.setFromVector3(camera.position.set(...cover.position).sub(goal.set(...cover.target)))
      v.lerp(goal, enter)
      from.set(from.radius * (to.radius / from.radius) ** enter, mix(from.phi, to.phi, enter), turnTo(from.theta, to.theta, enter))
      camera.position.setFromSpherical(from).add(v)
      camera.fov = (Math.atan(mix(Math.tan((shot.fov * Math.PI) / 360), Math.tan((cover.fov * Math.PI) / 360), enter)) * 360) / Math.PI
      across = cover.shift[0] * enter
      down = mix(down, cover.shift[1], enter)
    }
    camera.lookAt(v)
    shiftView(camera, across, down)
    camera.updateMatrixWorld()
    const away = camera.position.distanceTo(v)
    this.fog.near = away + 0.4
    this.fog.far = away + 6.4

    const small = tall ? mix(1.12, 0.62, object.team) : mix(1.34, 1.02, Math.max(object.team, object.open * 0.7))
    const { pose } = COVERS[this.world]
    this.spin.scale.setScalar(mix(object.scale * small, pose.scale, enter))
    this.spin.scale.y *= mix(1, pose.tall, enter)
    this.spin.position.set(...pose.move).multiplyScalar(enter)
    this.spin.position.y += Math.sin(m.time * 0.7) * 0.03 * (1 - enter)
    const turned = object.turn + (this.recipe.face ?? 0) * (1 - object.team) + m.turn.yaw + m.turn.leanX * 0.22
    this.spin.rotation.set((m.turn.pitch - m.turn.leanY * 0.1 + m.speed * 0.12) * (1 - enter), turnTo(turned, pose.turn, enter), -m.speed * 0.05 * (1 - enter))
    const open = mix(Math.max(object.open, this.recipe.air ?? 0), pose.open, enter)
    for (const { node, rest, way, spin } of this.parts) {
      node.position.copy(rest).addScaledVector(way, open * this.recipe.spread * (tall ? 0.62 : 1))
      node.rotation.y = object.open * spin * 0.2 * (1 - enter)
    }
    for (const node of this.head) node.rotation.y = (node.name === 'hero' ? 0 : node.rotation.y) + (pose.bust ?? 0) * enter

    // how much of this world has been found
    const light = lightAt(afterJump(w, m.jump))
    const { wake } = light
    this.word.update({ show: Math.min(object.word, light.word), recede: Math.max(object.recede, ramp(0, 0.5, enter)), speed: m.speed, time: m.time, lean: m.turn.leanX }, camera, m.turn.leanX)

    this.ring.update(object.team * alone, object.job, m.time, camera, m.role)
    const state = { w, time: m.time, speed: m.speed, open: object.open, team: object.team, tall, enter, quiet: this.word.quiet, view: view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse) }
    for (const flock of this.flocks) flock.update(state, flock.mesh.count > 60 || m.tier.particles === 1 ? m.tier.particles : 1)

    // the beam looks at a point in front of the word on its way to the object
    const aim = mix(-4.2, 0, light.sweep)
    this.key.target.position.set(aim, mix(0.9, 0, light.sweep), 0)
    this.key.position.set(3.4 + m.turn.leanX * 1.2, 6, 5)
    this.key.color.copy(COLD).lerp(this.warm, wake)
    this.key.intensity = mix(260, 215, wake) * Math.max(light.beam, wake)
    this.rim.intensity = 62 * light.rim
    this.follow.position.set(m.turn.leanX * 3.2, m.turn.leanY * 2.2 + 0.4, 3.1)
    this.follow.intensity = 6 * wake
    this.scene.environmentIntensity = mix(0.045, 0.72, wake)

    this.backdrop.mesh.position.copy(camera.position)
    const air = this.backdrop.mesh.material.uniforms
    air.uTime.value = m.time
    air.uPointer.value.set(m.turn.leanX, m.turn.leanY)
    air.uPower.value = mix(1, 0.66, Math.max(object.open, object.team, enter))
    air.uWake.value = wake
    air.uRise.value = tall ? 0.1 : 0
    v.copy(this.key.target.position).sub(camera.position)
    const ahead = Math.max(0.18, -v.z / v.length()) * v.length()
    air.uBeam.value.set((v.x / ahead) * 2.1, (v.y / ahead) * 2.1, light.beam * alone)
    this.dust.update(m.time, m.unit, m.pixelRatio, m.tier.particles, mix(0.3, 1, wake) * alone)

    this.kit.shine((1.9 + object.open * 0.9 + Math.sin(m.time * 1.7) * 0.16) * (this.recipe.lamp ?? 1) * mix(0.03, 1, wake), wake)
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
