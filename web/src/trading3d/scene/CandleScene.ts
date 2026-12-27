import * as THREE from 'three'
import { Dust } from '../../worlds/engine/Backdrop'
import { Compositor } from '../../worlds/engine/Compositor'
import { LOOKS, studioLight } from '../../worlds/engine/look'
import { mix, smooth, clamp01 } from '../../worlds/film/curve'
import { TIERS, type Tier } from '../../worlds/film/quality'
import { GAP, arrowsAt, frameAt, layoutOf, quizWindow, reachOf, scoutsAt, type Frame, type Layout, type Point } from '../core/layout'
import { momentAt, type Moment, type Timeline } from '../core/timeline'
import type { Play } from '../core/types'
import { Candles } from './candles'
import { Drones } from './drones'
import { Floor, Fog, Night } from './room'
import { Arrows, Levels, Lines, Planes, Scan, Ticks } from './signs'

/** The part of the canvas that is free for the chart, in CSS pixels. Words stand on the rest. */
export type Room = { left: number; top: number; right: number; bottom: number }
export type View = {
  /** radians the visitor turned the stage */
  yaw: number
  pitch: number
  /** a candle that is pointed at */
  hover: number | null
  /** when it is the visitor's turn there are no scouts, arrows or ticks, and every candle is there */
  quiz: boolean
}
export type Spot = { x: number; y: number }

const FOV = 36
// the camera stands on the side of the newest candle: the past runs away into the fog
const YAW = 0.6
const PITCH = 0.11
const FLOOR_LAYER = 1
const v = new THREE.Vector3()
const look = new THREE.Vector3()
const side = new THREE.Vector3()

/**
 * The stage in three dimensions. It keeps no state of its own that depends on time: `draw(t)` makes the picture of any
 * moment, so the page can play, step back or take a film frame by frame.
 */
export class CandleScene {
  readonly canvas: HTMLCanvasElement
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private stage = new THREE.Group()
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 400)
  private compositor: Compositor
  private mirror = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace })
  private env: THREE.WebGLRenderTarget
  private night = new Night()
  private floor = new Floor()
  private fog = new Fog()
  private dust = new Dust(LOOKS.trading, 220)
  private drones: Drones
  private arrows = new Arrows()
  private parts: { candles: Candles; lines: Lines; ticks: Ticks; planes: Planes; scan: Scan; levels: Levels } | null = null
  private tier: Tier = TIERS[1]
  private size = { w: 1, h: 1, ratio: 1 }
  private room: Room = { left: 0, top: 0, right: 0, bottom: 0 }
  private spots = new Map<string, Point>()
  play!: Play
  place!: Layout
  line!: Timeline
  moment!: Moment
  frame!: Frame
  /** where every candle is on the canvas now, for a finger that points at one */
  readonly xs = new Float32Array(200)

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    this.gl.debug.checkShaderErrors = import.meta.env.DEV
    this.gl.toneMapping = THREE.NoToneMapping
    this.gl.info.autoReset = false
    this.compositor = new Compositor(this.gl)
    this.env = studioLight(this.gl, LOOKS.trading)
    this.drones = new Drones(this.env.texture)
    this.scene.fog = new THREE.Fog(new THREE.Color(0.0022, 0.0034, 0.003), 10, 60)
    const moon = new THREE.DirectionalLight('#cfe0ea', 1.5)
    moon.position.set(5, 9, 6)
    const warm = new THREE.DirectionalLight('#3DDC97', 0.8)
    warm.position.set(-7, 2, -5)
    this.scene.add(moon, warm, new THREE.HemisphereLight('#26332f', '#060807', 0.7))
    this.stage.add(this.drones.group, this.arrows.group)
    this.scene.add(this.night.mesh, this.floor.mesh, this.stage, this.fog.group, this.dust.points)
    this.floor.mesh.layers.set(FLOOR_LAYER)
    this.fog.group.children.forEach((x) => x.layers.set(FLOOR_LAYER))
    this.dust.points.layers.set(FLOOR_LAYER)
    this.floor.uniforms.tStage.value = this.mirror.texture
  }

  show(play: Play, line: Timeline) {
    this.clear()
    this.play = play
    this.line = line
    this.place = layoutOf(play)
    const { place } = this
    const parts = {
      candles: new Candles(play, place, this.env.texture), lines: new Lines(play, place), ticks: new Ticks(play, place),
      planes: new Planes(play, place), scan: new Scan(play, place), levels: new Levels(place),
    }
    this.parts = parts
    for (const p of Object.values(parts)) this.stage.add(p.group)
  }

  get prices(): number[] { return this.parts?.levels.prices ?? [] }

  setTier(tier: Tier) { this.tier = tier; this.fit() }
  resize(w: number, h: number, room: Room, ratio: number) {
    this.size = { w: Math.max(1, w), h: Math.max(1, h), ratio }
    this.room = room
    this.fit()
  }

  private fit() {
    const { w, h, ratio } = this.size
    const scale = Math.min(ratio, this.tier.pixelRatio)
    this.gl.setPixelRatio(scale)
    this.gl.setSize(w, h, false)
    const W = Math.floor(w * scale)
    const H = Math.floor(h * scale)
    this.compositor.fit(W, H, this.tier)
    const share = this.tier.bloom <= 3 ? 0.34 : 0.5
    this.mirror.setSize(Math.max(2, Math.floor(W * share)), Math.max(2, Math.floor(H * share)))
    this.night.uniforms.uSize.value.set(W, H)
    this.floor.uniforms.uSize.value.set(W, H)
    this.camera.aspect = w / h
    // the picture moves to the free part of the canvas, the night stays everywhere
    const { left, top, right, bottom } = this.room
    this.camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h)
    this.night.uniforms.uCentre.value.set((left + (w - left - right) / 2) / w, 1 - (top + (h - top - bottom) * 0.52) / h)
  }

  /** The camera of a moment. Its distance follows from what has to be seen, so it fits in every window. */
  private aim(view: View, wide: boolean, air: number) {
    const { play, place, line, camera, moment } = this
    const { w, h } = this.size
    const free = { w: Math.max(80, w - this.room.left - this.room.right), h: Math.max(80, h - this.room.top - this.room.bottom) }
    const f = view.quiz ? { a: quizWindow(play).a - 1, b: quizWindow(play).b, y0: 0, y1: this.place.y(place.high) } : frameAt(play, place, line, moment.t, wide)
    const slow = air * 0.12
    const step = line.steps[moment.step]
    const k = (moment.t - step.start) / (step.end - step.start)
    // every step looks from a slightly different side; the visitor's own turn comes on top
    const lean = (i: number) => [0, 0.1, -0.1, 0.06, -0.06][((i % 5) + 5) % 5]
    const own = view.quiz ? -0.25 : mix(lean(moment.step - 1), lean(moment.step), smooth(clamp01(k / 0.4))) + Math.sin(slow) * 0.025
    const yaw = YAW * (wide ? 1 : 0.62) + own + view.yaw
    const pitch = Math.min(1.1, Math.max(0.03, PITCH + Math.sin(slow * 1.3) * 0.012 + view.pitch))
    const tan = Math.tan((FOV / 2) * (Math.PI / 180))
    const before = reachOf(play, place, line.steps[Math.max(0, moment.step - 1)], f)
    const now = reachOf(play, place, step, f)
    const come = smooth(clamp01(k / 0.3))
    const low = view.quiz ? f.y0 : mix(before.low, now.low, come)
    // the water always lies just under what is in the window
    const water = low - 0.45
    const y0 = low - 0.75
    const y1 = view.quiz ? f.y1 + 0.5 : mix(before.high, now.high, come)
    const x0 = f.a * GAP - 0.2
    const x1 = f.b * GAP + 0.2
    // when nothing lies low at the near end, the picture may come closer there
    const lift = view.quiz ? 0 : mix(before.under ? 0 : 0.3, now.under ? 0 : 0.3, come) * (y1 - y0)
    look.set((x0 + x1) / 2, (y0 + y1) / 2, 0)
    // The far side is smaller than the near side, so the middle of the window is not the middle of the picture. A few
    // rounds of measuring put the four corners exactly in the free part of the canvas.
    let distance = Math.max((y1 - y0) / 2 / tan, (x1 - x0) / 2 / (tan * camera.aspect)) * 1.4
    const share = { x: free.w / w, y: free.h / h }
    side.set(Math.cos(yaw), 0, -Math.sin(yaw))
    const stand = () => {
      camera.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * distance, look.y + Math.sin(pitch) * distance, look.z + Math.cos(yaw) * Math.cos(pitch) * distance)
      camera.lookAt(look)
      camera.updateMatrixWorld()
    }
    const lens = camera.view!
    const [offX, offY] = [lens.offsetX, lens.offsetY]
    lens.offsetX = lens.offsetY = 0
    camera.updateProjectionMatrix()
    for (let round = 0; round < 5; round++) {
      stand()
      let [l, r, b, t] = [9, -9, 9, -9]
      for (const [x, y] of [[x0, y0], [x0, y1], [x1, y0 + lift], [x1, y1]]) {
        v.set(x, y, 0).project(camera)
        l = Math.min(l, v.x); r = Math.max(r, v.x); b = Math.min(b, v.y); t = Math.max(t, v.y)
      }
      look.addScaledVector(side, ((l + r) / 2) * distance * tan * camera.aspect)
      look.y += ((b + t) / 2) * distance * tan
      distance *= Math.max((r - l) / 2 / share.x, (t - b) / 2 / share.y)
    }
    lens.offsetX = offX
    lens.offsetY = offY
    camera.updateProjectionMatrix()
    stand()
    if (camera.position.y < water + 0.6) camera.position.y = water + 0.6
    camera.lookAt(look)
    camera.updateMatrixWorld()
    const fog = this.scene.fog as THREE.Fog
    fog.near = distance * 1.02
    fog.far = distance * 2.5 + 8
    this.floor.uniforms.uNear.value = distance * 0.9
    this.floor.uniforms.uFar.value = distance * 2.7 + 10
    v.set(look.x - Math.sin(yaw) * 300, water, look.z - Math.cos(yaw) * 300).project(camera)
    this.night.uniforms.uHorizon.value = v.y * 0.5 + 0.5
    this.night.uniforms.uTurn.value = yaw
    this.floor.mesh.position.y = water
    return { frame: f, distance, water }
  }

  /** `air` is the time of the water, the fog and the hovering; it goes on when the film is on pause. */
  draw(t: number, view: View, air = t) {
    const { parts, gl, scene, camera, place, play, line } = this
    if (!parts) return
    const m = (this.moment = momentAt(play, line, t))
    const wide = this.size.w - this.room.left - this.room.right > (this.size.h - this.room.top - this.room.bottom) * 0.95
    const { frame, distance, water } = this.aim(view, wide, air)
    this.frame = frame
    const step = line.steps[m.step]
    const scouts = scoutsAt(play, place, line, m, frame, air)
    for (const s of scouts) this.spots.set(s.role, s.at)
    const arrows = arrowsAt(play, place, line, m)
    const active = arrows.find((a) => a.grow > 0.01)

    const check = step.kind === 'check' ? play.checks[step.check] : null
    const scan = check ? m.checks[step.check] : null
    const calm = scan ? 1 - scan.active * 0.5 : 1
    parts.candles.update(view.quiz ? place.n : m.shown, (i) => {
      if (i === view.hover) return 1.9
      if (view.quiz) return 0.62
      if (check && scan && i >= check.from && i <= check.to) {
        const passed = clamp01(scan.scan * (check.to - check.from + 1) - (i - check.from))
        return mix(0.7 * calm, 1.25, passed)
      }
      if (m.exit > 0) return i > play.exit.i ? 0.22 : i >= play.entry.i ? 0.95 : 0.4
      return 0.7 * calm
    })
    parts.lines.update(view.quiz ? place.n : m.drawn)
    parts.ticks.group.visible = parts.scan.group.visible = parts.planes.group.visible = this.arrows.group.visible = this.drones.group.visible = !view.quiz
    if (!view.quiz) {
      parts.ticks.update(m, camera)
      parts.scan.update(m, step)
      parts.planes.update(m)
      this.arrows.update(arrows, this.spots, air, camera, scan ? Math.max(scan.scan * (1 - scan.tick), scan.active * scan.tick * 0.35) : 0)
      const busy = active ? v.set(...active.to) : step.kind === 'run' ? v.set(place.x(Math.min(play.exit.i, m.shown - 1)), place.y(play.entry.price), 0) : null
      this.drones.update(scouts, busy, camera.position, air)
    }
    const verdict = (play.outcome === 'win' ? 1 : -1) * (view.quiz ? 0 : m.outcome)
    this.night.mood(verdict)
    const glow = this.night.uniforms.uGlow.value
    this.floor.uniforms.uGlow.value.copy(glow)
    this.night.uniforms.uTime.value = this.floor.uniforms.uTime.value = air
    this.fog.update(air, water, look.x, distance, glow)
    this.dust.points.position.copy(look)
    this.dust.points.scale.setScalar(Math.max(1.4, distance * 0.11))
    this.dust.update(air, 0, Math.min(this.size.ratio, this.tier.pixelRatio) * 2.2, this.tier.particles, 0.6)

    gl.info.reset()
    gl.autoClear = true
    // first the stage upside down, seen through the water
    this.stage.scale.y = -1
    this.stage.position.y = 2 * water
    this.stage.updateMatrixWorld()
    parts.candles.eye.value.set(camera.position.x, 2 * water - camera.position.y, camera.position.z)
    camera.layers.set(0)
    this.night.mesh.visible = false
    gl.setClearColor(0x000000, 1)
    gl.setRenderTarget(this.mirror)
    gl.render(scene, camera)
    // then as it is
    this.stage.scale.y = 1
    this.stage.position.y = 0
    this.stage.updateMatrixWorld()
    parts.candles.eye.value.copy(camera.position)
    camera.layers.enable(FLOOR_LAYER)
    this.night.mesh.visible = true
    gl.setRenderTarget(this.compositor.a)
    gl.render(scene, camera)
    this.compositor.present(this.compositor.a, { time: air, speed: 0, exposure: 1.12, bloom: 0.62, fade: 1 })

    for (let i = 0; i < Math.min(place.n, this.xs.length); i++) this.xs[i] = i < (view.quiz ? place.n : m.shown) ? this.where([place.x(i), look.y, 0]).x : -1e6
  }

  /** From the stage to the canvas, in CSS pixels. */
  where([x, y, z]: Point): Spot {
    v.set(x, y, z).project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * this.size.w, y: (0.5 - v.y * 0.5) * this.size.h }
  }
  spotOf(role: string): Spot | null { const at = this.spots.get(role); return at ? this.where(at) : null }
  /** Where the word of a plane goes: on its edge, as far to the right as the window shows. */
  planeSpot(key: 'entry' | 'stop' | 'target'): Spot | null {
    const at = this.parts?.planes.anchor(key, (this.frame.b - 1) * GAP)
    return at ? this.where(at) : null
  }

  /** A round price, on the right edge of what is in the window. */
  levelSpot(price: number): Spot { return this.where([this.frame.b * GAP, this.place.y(price), -0.75]) }
  /** Just above a candle. */
  topOf(i: number): Spot { return this.where([this.place.x(i), this.place.y(this.play.candles[i][2]) + 0.1, 0]) }

  /** What the picture costs, for the frame meter in dev. */
  get cost() { return { calls: this.gl.info.render.calls, triangles: this.gl.info.render.triangles } }

  /** Compile while nothing moves yet. */
  async warm() {
    this.compositor.warm()
    await this.gl.compileAsync(this.scene, this.camera).catch(() => undefined)
  }

  /** Waits until the graphics card is really done: only for measuring and for taking frames. */
  finish() { const g = this.gl.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)) }

  private clear() {
    if (!this.parts) return
    for (const p of Object.values(this.parts)) { this.stage.remove(p.group); p.dispose() }
    this.parts = null
  }

  dispose() {
    this.clear()
    for (const x of [this.night, this.floor, this.fog, this.dust, this.drones, this.arrows, this.compositor, this.mirror, this.env]) x.dispose()
    this.gl.dispose()
    // give the context back at once: a browser only has a few
    this.gl.forceContextLoss()
  }
}
