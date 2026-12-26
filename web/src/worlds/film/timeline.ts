import { WORLDS, isWorldKey, type WorldKey } from '../worlds'
import { channels, clamp01, hill, ramp } from './curve'
import { wordAt } from './light'

/**
 * The whole film as a pure function of scroll. One unit is one screen of scrolling. Nothing here keeps state, so
 * scrolling back rewinds exactly. No three.js in this file: the page, the dock and the tests use it too.
 */
export type SceneId = 'city' | WorldKey | 'together' | 'dawn'
export type Beat = 'city' | 'portal' | 'arrival' | 'inside' | 'team' | 'exit' | 'together' | 'contact'
export type Vec3 = [number, number, number]
export type Camera = { position: Vec3; target: Vec3; fov: number }

export type ObjectState = {
  /** radians around the vertical axis, before the visitor's own turn */
  turn: number
  /** 0..1, the parts move outward */
  open: number
  scale: number
  /** 0..1, the giant word stands behind the object */
  word: number
  /** 0..1, the word has stepped back to make room for text */
  recede: number
  /** 0..1, the five lights are out */
  team: number
  /** 0..5, where the job is: 0..1 at the Tracker, 4..5 at the Reflector */
  job: number
}
/** One scene in one state. During a transition there are two. */
export type Layer = { scene: SceneId; at: number; camera: Camera; object: ObjectState }

/**
 * shut: the dark closes around the last light, and the next scene comes out of it.
 * silhouette: the object's own outline grows into a window on the next scene.
 * iris: a lens opens, with the next scene bent along its edge.
 * sheets: sheets slide over the picture one after another.
 * particles: the object falls apart into points that land as the next object.
 */
export type TransitionKind = 'shut' | 'silhouette' | 'iris' | 'sheets' | 'particles'
export type Transition = { kind: TransitionKind; axis: 'x' | 'y' }

const EXITS: Record<Exclude<SceneId, 'dawn'>, Transition> = {
  city: { kind: 'shut', axis: 'y' }, // down into the base, and the hatch closes
  chatbots: { kind: 'silhouette', axis: 'y' }, // the speech form
  software: { kind: 'particles', axis: 'y' }, // blocks come apart, scattered points are what the lens gathers
  growth: { kind: 'iris', axis: 'y' }, // the lens
  admin: { kind: 'sheets', axis: 'y' }, // paper
  ads: { kind: 'shut', axis: 'x' }, // the horn goes quiet
  faceless: { kind: 'silhouette', axis: 'y' }, // the head
  data: { kind: 'particles', axis: 'y' }, // the cloud of points
  books: { kind: 'sheets', axis: 'x' }, // pages turn
  trading: { kind: 'iris', axis: 'y' }, // the end of the canyon
  together: { kind: 'shut', axis: 'y' }, // out of the room, into the first light
}
export const transitionFor = (scene: Exclude<SceneId, 'dawn'>): Transition => EXITS[scene]

export type TextState = { city: number; arrival: number; inside: number; team: number; together: number }
export type SceneState = {
  unit: number
  beat: Beat
  layer: Layer
  next: Layer | null
  transition: (Transition & { t: number }) | null
  text: TextState
}

// ------------------------------------------------------------------ lengths, in screens

export const CITY_LENGTH = 1.9
export const WORLD_LENGTH = 3.3
export const TOGETHER_LENGTH = 2.9
/** The last part of every scene is its transition. */
export const EXIT = 0.7
export const FILM_LENGTH = CITY_LENGTH + WORLDS.length * WORLD_LENGTH + TOGETHER_LENGTH

const ORDER: SceneId[] = ['city', ...WORLDS.map((w) => w.key), 'together', 'dawn']
const lengthOf = (scene: SceneId) => (scene === 'city' ? CITY_LENGTH : scene === 'together' ? TOGETHER_LENGTH : scene === 'dawn' ? Infinity : WORLD_LENGTH)

/** Where a scene has the screen to itself. */
export function startOf(scene: SceneId): number {
  let from = 0
  for (const id of ORDER) {
    if (id === scene) return from
    from += lengthOf(id)
  }
  return from
}

/** The moment to land on when jumping to a scene: everything has arrived, the first text is there. */
const LANDING = 0.34
/** the last scene first shows its word, then its text */
const LANDING_TOGETHER = 0.86
export const progressOf = (scene: SceneId): number =>
  scene === 'city' ? 0 : scene === 'dawn' ? 1 : (startOf(scene) + (scene === 'together' ? LANDING_TOGETHER : LANDING)) / FILM_LENGTH

// ------------------------------------------------------------------ cameras

const place = (yaw: number, pitch: number, dist: number, y: number, fov: number): Camera => {
  const a = (yaw * Math.PI) / 180
  const b = (pitch * Math.PI) / 180
  return {
    position: [Math.sin(a) * Math.cos(b) * dist, y + Math.sin(b) * dist, Math.cos(a) * Math.cos(b) * dist],
    target: [0, y, 0],
    fov,
  }
}

/** [local unit, yaw, pitch, distance, target height, field of view] around the headquarters. */
const CITY = channels([
  [0.0, 30, 3.5, 23.5, 4.3, 34],
  [0.75, 14, 5.5, 19.5, 4.4, 34],
  [1.25, 3, 1.0, 11.0, 4.2, 38],
  [CITY_LENGTH, 0, 0.0, 1.6, 4.1, 52],
])
const DAWN = channels([
  [-EXIT, -52, 9, 21, 4.2, 34],
  [0, -66, 6, 26, 4.0, 34],
  [3, -96, 13, 30, 3.4, 34],
])
const TOGETHER = channels([
  [-EXIT, -26, 4, 15, 0, 34],
  [0.1, -8, 10, 9.6, 0, 34],
  [TOGETHER_LENGTH - EXIT, 12, 22, 9.0, 0, 34],
  [TOGETHER_LENGTH, 8, 6, 3.2, 0, 40],
])
/** The same choreography in every world, so nine worlds read as one film; SHOTS turns and tilts it per world. */
const WORLD = channels([
  [-EXIT, 24, 7, 12.5, 0, 34],
  [0.06, 9, 3, 7.7, 0, 34],
  [0.78, -5, 1, 7.0, 0, 34],
  [1.2, -17, 6, 6.3, 0, 34],
  [1.72, -21, 7, 6.1, 0, 34],
  [2.1, 4, 21, 8.6, 0, 34],
  [WORLD_LENGTH - EXIT, 13, 17, 8.3, 0, 34],
  [WORLD_LENGTH, 0, 2, 3.0, 0, 42],
])
/** side: which way the camera moves. pitch: extra height. near: closer or further than the base shot. */
const SHOTS: Record<WorldKey, { side: 1 | -1; pitch: number; near: number; from: number; to: number }> = {
  chatbots: { side: 1, pitch: 0, near: 1, from: -0.9, to: 0.5 },
  software: { side: -1, pitch: 5, near: 1, from: 1.1, to: -0.55 },
  growth: { side: 1, pitch: 2, near: 0.96, from: -1.2, to: 0.7 },
  admin: { side: -1, pitch: 7, near: 1.02, from: 0.8, to: -0.4 },
  ads: { side: 1, pitch: -3, near: 1, from: -1.3, to: 0.6 },
  faceless: { side: -1, pitch: 1, near: 0.94, from: 0.9, to: -0.7 },
  data: { side: 1, pitch: 10, near: 1.06, from: -0.7, to: 0.8 },
  books: { side: -1, pitch: 6, near: 1, from: 0.9, to: -0.45 },
  trading: { side: 1, pitch: 1, near: 1.02, from: -0.6, to: 0.4 },
}
const TURN = channels([[-EXIT, 0], [0.4, 0.45], [1.6, 0.62], [2.5, 0.9], [WORLD_LENGTH, 1]])

const still: ObjectState = { turn: 0, open: 0, scale: 1, word: 0, recede: 0, team: 0, job: 0 }

function layerAt(scene: SceneId, w: number): Layer {
  if (scene === 'city') {
    const [yaw, pitch, dist, y, fov] = CITY(w)
    return { scene, at: w, camera: place(yaw, pitch, dist, y, fov), object: still }
  }
  if (scene === 'dawn') {
    const [yaw, pitch, dist, y, fov] = DAWN(w)
    return { scene, at: w, camera: place(yaw, pitch, dist, y, fov), object: still }
  }
  if (scene === 'together') {
    const [yaw, pitch, dist, y, fov] = TOGETHER(w)
    const exit = TOGETHER_LENGTH - EXIT
    return {
      scene, at: w, camera: place(yaw, pitch, dist, y, fov),
      object: {
        ...still, turn: w * 0.25, word: wordAt(w), recede: ramp(0.4, 0.64, w), team: ramp(0.3, 0.8, w),
        job: 5 * clamp01((w - 0.72) / (exit - 0.77)),
      },
    }
  }
  const [yaw, pitch, dist, y, fov] = WORLD(w)
  const shot = SHOTS[scene]
  const calm = 1 - ramp(WORLD_LENGTH - EXIT, WORLD_LENGTH, w)
  return {
    scene, at: w,
    camera: place(yaw * shot.side, pitch + shot.pitch * calm, dist * shot.near, y, fov),
    object: {
      turn: shot.from + (shot.to - shot.from) * TURN(w)[0],
      open: hill(0.72, 1.12, 1.66, 1.98, w),
      scale: 1,
      word: wordAt(w),
      recede: ramp(0.66, 1.05, w),
      team: hill(1.74, 2.08, WORLD_LENGTH - EXIT - 0.02, WORLD_LENGTH - EXIT + 0.3, w),
      job: 5 * clamp01((w - 1.98) / (WORLD_LENGTH - EXIT - 2.0)),
    },
  }
}

const beatAt = (scene: SceneId, w: number): Beat => {
  if (scene === 'city') return w < CITY_LENGTH - EXIT - 0.3 ? 'city' : 'portal'
  if (scene === 'dawn') return 'contact'
  if (scene === 'together') return w < TOGETHER_LENGTH - EXIT ? 'together' : 'exit'
  return w < 0.76 ? 'arrival' : w < 1.78 ? 'inside' : w < WORLD_LENGTH - EXIT ? 'team' : 'exit'
}

const NO_TEXT: TextState = { city: 0, arrival: 0, inside: 0, team: 0, together: 0 }
function textAt(scene: SceneId, w: number): TextState {
  if (scene === 'city') return { ...NO_TEXT, city: 1 - ramp(0.5, 0.82, w) }
  if (scene === 'dawn') return NO_TEXT
  const exit = lengthOf(scene) - EXIT
  // the text takes over from the big word in the same place: while one goes out the other comes up
  if (scene === 'together') return { ...NO_TEXT, together: hill(0.47, 0.64, exit, exit + 0.16, w) }
  return {
    ...NO_TEXT,
    arrival: hill(0.0, 0.2, 0.62, 0.78, w),
    inside: hill(0.9, 1.1, 1.58, 1.72, w),
    team: hill(1.86, 2.04, exit - 0.06, exit + 0.08, w),
  }
}

/** The film at `unit` screens from the top. */
export function sceneAtUnit(unit: number): SceneState {
  const u = Number.isNaN(unit) ? 0 : Math.max(0, unit)
  let i = 0
  let from = 0
  while (i < ORDER.length - 1 && u >= from + lengthOf(ORDER[i]) - 1e-9) from += lengthOf(ORDER[i++])
  const scene = ORDER[i]
  const w = u - from
  const left = lengthOf(scene) - w
  const leaving = left < EXIT
  return {
    unit: u,
    beat: beatAt(scene, w),
    layer: layerAt(scene, w),
    next: leaving ? layerAt(ORDER[i + 1], -left) : null,
    transition: leaving ? { ...EXITS[scene as Exclude<SceneId, 'dawn'>], t: clamp01(1 - left / EXIT) } : null,
    text: textAt(scene, w),
  }
}

/** The film at `progress` 0..1. */
export const sceneAt = (progress: number): SceneState => sceneAtUnit(clamp01(Number.isNaN(progress) ? 0 : progress) * FILM_LENGTH)

// ------------------------------------------------------------------ finding the way

/** Which world fills most of the screen: -1 in the city, 0..8 in the worlds, 9 after them. */
export function dockIndex(progress: number): number {
  const state = sceneAt(progress)
  const scene = state.transition && state.transition.t > 0.55 ? state.next!.scene : state.layer.scene
  if (scene === 'city') return -1
  return isWorldKey(scene) ? WORLDS.findIndex((w) => w.key === scene) : WORLDS.length
}

const STOPS = ORDER.filter((id) => id !== 'dawn').map(progressOf)
/** Where the arrow keys go. Halfway through a scene, back means its own beginning. */
export function jumpTargets(progress: number): { previous: number | null; next: number | null } {
  const near = 0.12 / FILM_LENGTH
  return {
    previous: STOPS.findLast((p) => p < progress - near) ?? null,
    next: STOPS.find((p) => p > progress + near) ?? null,
  }
}
