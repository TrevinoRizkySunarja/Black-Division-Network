import { channels } from '../../worlds/film/curve'
import { CORE, DECKS, DECK_GAP, TOWER_HEIGHTS, clamp01, towerAngle, towerPosition, type DeptKey } from '../layout'

type Vec3 = [number, number, number]
export type Pose = { position: Vec3; target: Vec3; fov: number }

/** Composed for 16:9. CameraRig adapts them to narrower frames with fitPose. */
export const POSES: { overview: Pose; establishing: Pose; halo: Pose; core: Pose; dawn: Pose } = {
  overview: { position: [2.6, 9.6, 25.5], target: [0.5, 1.0, 1.2], fov: 34 },
  establishing: { position: [-7.5, 1.3, 23], target: [0.6, 2.2, 0], fov: 34 },
  halo: { position: [1.6, 7.2, 5.4], target: [-1.4, 5.2, -3.4], fov: 38 },
  core: { position: [-0.6, 1.3, 12.6], target: [0.2, 2.4, 0], fov: 38 },
  dawn: { position: [-16.5, 3.4, 15.5], target: [0.4, 1.8, 0], fov: 34 },
}

/** Close-up for the zoom: in front of the module, a little to the side, looking down on the open decks. */
export function towerPose(key: DeptKey): Pose {
  const openHeight = TOWER_HEIGHTS[key] + (DECKS - 1) * DECK_GAP
  const fov = 34
  const distance = (openHeight / 2 + 1.05) / Math.tan((fov / 2) * (Math.PI / 180))
  const pitch = 0.26
  const side = towerAngle(key) + 0.16
  const [x, ground, z] = towerPosition(key)
  const y = ground + openHeight / 2 - 0.05
  return {
    position: [
      x + Math.sin(side) * distance * Math.cos(pitch),
      y + Math.sin(pitch) * distance,
      z + Math.cos(side) * distance * Math.cos(pitch),
    ],
    target: [x, y, z],
    fov,
  }
}

/** The way into the base, per screen of the film: low over the water, along the slipway and the tent, into the gate. */
const IN = {
  wide: channels([
    // unit, eye x y z, target x y z, field of view
    [0, -9.4, 1.25, 28, 0.9, 2.7, 0, 34],
    [0.75, -6.0, 1.45, 19.6, 0.4, 2.4, 0, 35],
    [1.12, -0.95, 1.55, 9.8, 0.02, 2.0, -2, 40],
    [1.42, -0.1, 1.95, 1.6, 0, CORE[1], CORE[2], 46],
    [1.9, CORE[0], CORE[1], CORE[2] + 1.15, CORE[0], CORE[1], CORE[2], 52],
  ]),
  tall: channels([
    // from the right, so the rock with the lone figure stays out of the frame and only water lies under the words
    [0, 0.7, 2.1, 31, -0.8, 2.2, 0, 41],
    [0.75, -0.2, 2.0, 22, -0.4, 2.1, 0, 42],
    [1.12, -0.95, 1.65, 10.4, 0, 2.0, -2, 48],
    [1.42, -0.1, 1.98, 1.8, 0, CORE[1], CORE[2], 54],
    [1.9, CORE[0], CORE[1], CORE[2] + 1.15, CORE[0], CORE[1], CORE[2], 60],
  ]),
}
/** And out again at first light: the place of the first shot once more, slowly moving away over the water. */
const OUT = {
  wide: channels([
    [-0.7, -7.6, 1.3, 23.5, -1.6, 2.7, 0, 34],
    [0, -9.6, 1.5, 27.5, -2.0, 2.8, 0, 34],
    [3, -13, 2.6, 36, -2.4, 3.0, 0, 34],
  ]),
  tall: channels([
    [-0.7, 1.4, 2.0, 27, -0.6, 2.2, 0, 42],
    [0, 0.4, 2.2, 31, -1.2, 2.4, 0, 42],
    [3, -2.4, 3.2, 40, -1.6, 2.6, 0, 42],
  ]),
}

/** The camera of the film in the base: `at` is counted in screens from the start of the scene. */
export function filmPose(scene: 'city' | 'dawn', at: number, aspect: number): Pose {
  const { wide, tall } = scene === 'city' ? IN : OUT
  const a = wide(at)
  const b = tall(at)
  const narrow = clamp01((1.5 - aspect) / 1.04)
  const [px, py, pz, tx, ty, tz, fov] = a.map((v, i) => mix(v, b[i], narrow))
  // On a short phone the words begin higher. Look down a little there, so the base stays above the sentences.
  const short = scene === 'city' ? clamp01((aspect - 0.47) / 0.08) * clamp01((0.75 - aspect) / 0.12) * clamp01(1 - at / 0.75) : 0
  return { position: [px, py, pz], target: [tx, ty - 2.7 * short, tz], fov }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Blend two poses. The position moves around the vertical axis (angle, radius, height), so the camera walks
 * around the base instead of flying through it.
 */
export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a
  if (t >= 1) return b
  const ra = Math.hypot(a.position[0], a.position[2])
  const rb = Math.hypot(b.position[0], b.position[2])
  const aa = Math.atan2(a.position[0], a.position[2])
  let turn = Math.atan2(b.position[0], b.position[2]) - aa
  if (turn > Math.PI) turn -= Math.PI * 2
  if (turn < -Math.PI) turn += Math.PI * 2
  const angle = aa + turn * t
  const radius = mix(ra, rb, t)
  return {
    position: [Math.sin(angle) * radius, mix(a.position[1], b.position[1], t), Math.cos(angle) * radius],
    target: [
      mix(a.target[0], b.target[0], t),
      mix(a.target[1], b.target[1], t),
      mix(a.target[2], b.target[2], t),
    ],
    fov: mix(a.fov, b.fov, t),
  }
}

/** One damping step towards goal; the same path at 30 and 120 fps. */
export function dampPose(current: Pose, goal: Pose, lambda: number, dt: number): Pose {
  return lerpPose(current, goal, 1 - Math.exp(-lambda * dt))
}

export function poseDistance(a: Pose, b: Pose): number {
  let d = Math.abs(a.fov - b.fov) * 0.05
  for (let i = 0; i < 3; i++) d += Math.abs(a.position[i] - b.position[i]) + Math.abs(a.target[i] - b.target[i])
  return d
}

/**
 * Adapt a pose to the frame. Below 1.5:1 a view of the whole ring steps back, widens and looks down more, so the
 * ring fills a tall screen. A close-up (target on one module) is narrow already and only steps back a little.
 */
export function fitPose(pose: Pose, aspect: number): Pose {
  const narrow = clamp01((1.5 - aspect) / 1.04)
  if (narrow === 0) return pose
  const whole = 1 - clamp01((Math.hypot(pose.target[0], pose.target[2]) - 1) / 3)
  const back = 1 + narrow * mix(0.12, 0.52, whole)
  const [tx, ty, tz] = pose.target
  const dx = pose.position[0] - tx
  const dy = pose.position[1] - ty
  const dz = pose.position[2] - tz
  return {
    position: [
      tx + dx * back,
      // a low shot looks up at the base; stepping back must not sink it into the water
      dy > 0 ? ty + dy * back * (1 + narrow * whole * 0.4) : pose.position[1],
      tz + dz * back,
    ],
    // a little to the right on a tall screen, where the longest names stand
    target: [tx + narrow * whole * 1.3, ty, tz],
    fov: pose.fov + narrow * mix(5, 16, whole),
  }
}
