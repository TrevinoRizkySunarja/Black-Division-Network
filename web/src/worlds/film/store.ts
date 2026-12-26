import type { WorldKey } from '../worlds'
import { sceneAtUnit, type Layer, type SceneState } from './timeline'
import { createTurn } from './turn'

const GLIDE = 7.5 // how closely the picture follows the scroll
const CUT = 1.15 // seconds
const PATIENCE = 0.9 // seconds a jump waits for the place it goes to
export const DIVE = 0.46 // seconds to the shot of the cover
const SURFACE = 0.72 // and back
const damp = (a: number, b: number, lambda: number, dt: number) => b + (a - b) * Math.exp(-lambda * dt)

/**
 * Where the film is right now. The page writes the scroll into it, the engine and the texts read from it, all in the
 * same frame. No React and no three.js.
 */
export function createFilm() {
  let goal = 0
  let unit = 0
  let speed = 0
  let time = 0
  let state = sceneAtUnit(0)
  let cut: { from: Layer; t: number; wait: number } | null = null
  let words = 1
  let quiet = false
  let enter: { key: WorldKey; t: number; way: 1 | -1; held?: boolean } | null = null
  const turn = createTurn()
  return {
    turn,
    /** the picture, once the 3D part has loaded; called once per frame with the time in seconds */
    render: null as ((seconds: number) => void) | null,
    /** x, y in CSS pixels for the five roles, written by the engine; `shown` while they mean something */
    anchors: { xy: new Float32Array(10), shown: false },
    /** false while the place of a jump is still being made; the jump waits for it, but never long */
    ready: true,
    /** true once the scene at this place has been drawn with everything in it */
    settled: false,
    /** height of the window in CSS pixels with a phone's own bars in view: that is how tall the top of a page is */
    fold: 0,
    /** the role the visitor picked in the last scene, or -1 */
    role: -1,
    get goal() { return goal },
    get unit() { return unit },
    /** -1..1 */
    get speed() { return speed },
    get time() { return time },
    get state(): SceneState { return state },
    get cut() { return cut },
    get enter() { return enter },
    /** 0..1: the texts step back while the camera goes into the object */
    get words() { return words },
    scrollTo(next: number) { goal = Math.max(0, next) },
    start(at: number) {
      goal = unit = Math.max(0, at)
      speed = 0
      state = sceneAtUnit(unit)
    },
    cutTo(next: number) {
      const front = state.transition && state.transition.t > 0.5 ? state.next! : state.layer
      cut = { from: front, t: 0, wait: PATIENCE }
      goal = unit = Math.max(0, next)
      speed = 0
      state = sceneAtUnit(unit)
    },
    /** The camera goes to the shot of the cover and stays there; the page's own picture takes over. */
    dive(key: WorldKey) { quiet = false; enter = { key, t: enter?.key === key ? enter.t : 0, way: 1 } },
    /** The copy of the page has the name of the world in its hands: the film's own texts may go. */
    hush() { quiet = true },
    /** The film opens on the shot of the cover of the page the visitor comes from. */
    under(key: WorldKey) { enter = { key, t: 1, way: -1, held: true }; words = 0 },
    /** And back out of it, to where the film was. */
    surface() { if (enter) enter = { key: enter.key, t: enter.t, way: -1 } },
    /** `passed`: the real time since the last frame. The way in and out keeps to the clock, however slow the computer is. */
    step(dt: number, passed = dt) {
      time += dt
      const before = unit
      unit = damp(unit, goal, GLIDE, dt)
      if (Math.abs(goal - unit) < 0.0004) unit = goal
      const now = Math.max(-1, Math.min(1, (unit - before) / Math.max(dt, 1e-4) / 5))
      speed = damp(speed, now, 9, dt)
      if (Math.abs(speed) < 0.0005) speed = 0
      if (unit !== before) state = sceneAtUnit(unit)
      if (cut) {
        cut.wait -= dt
        if (this.ready || cut.wait <= 0) cut.t += dt / CUT
        if (cut.t >= 1) cut = null
      }
      const away = enter?.way === 1
      if (!away || quiet) words = damp(words, away ? 0 : 1, away ? 16 : 7, passed)
      if (words > 0.996) words = 1
      if (enter && !enter.held) {
        enter.t = Math.min(1, enter.t + (enter.way * passed) / (enter.way > 0 ? DIVE : SURFACE))
        if (enter.t <= 0) enter = null
      }
      turn.step(dt)
    },
  }
}
export type Film = ReturnType<typeof createFilm>
