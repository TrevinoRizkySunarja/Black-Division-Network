import { DECKS, DECK_GAP, RING_RADIUS, TOWER_HEIGHTS, clamp01, towerAngle, type DeptKey } from '../layout'

type Vec3 = [number, number, number]
export type Pose = { position: Vec3; target: Vec3; fov: number }

/** Composed for 16:9. CameraRig adapts them to narrower frames with fitPose. */
export const POSES: { overview: Pose; establishing: Pose; halo: Pose; core: Pose; dawn: Pose } = {
  overview: { position: [4.4, 11.6, 21.4], target: [0, 2.1, 0], fov: 34 },
  establishing: { position: [-7.5, 1.5, 19.5], target: [0, 3.9, 0], fov: 34 },
  halo: { position: [4.6, 9.6, 8.2], target: [0, 6.9, 0], fov: 38 },
  core: { position: [0.9, 1.7, 12.4], target: [0, 4.0, 0], fov: 38 },
  dawn: { position: [-15.5, 5.2, 12.5], target: [0, 3.0, 0], fov: 34 },
}

/** Close-up for the zoom: outside the ring, a little to the side, looking slightly down on the open decks. */
export function towerPose(key: DeptKey): Pose {
  const angle = towerAngle(key)
  const openHeight = TOWER_HEIGHTS[key] + (DECKS - 1) * DECK_GAP
  const fov = 34
  const distance = (openHeight / 2 + 1.05) / Math.tan((fov / 2) * (Math.PI / 180))
  const pitch = 0.2
  const side = angle + 0.16
  const y = openHeight / 2 - 0.05
  const tx = Math.sin(angle) * RING_RADIUS
  const tz = Math.cos(angle) * RING_RADIUS
  return {
    position: [
      tx + Math.sin(side) * distance * Math.cos(pitch),
      y + Math.sin(pitch) * distance,
      tz + Math.cos(side) * distance * Math.cos(pitch),
    ],
    target: [tx, y, tz],
    fov,
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Blend two poses. The position moves around the vertical axis (angle, radius, height), so the camera walks
 * around the headquarters instead of flying through the core.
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
 * ring fills a tall screen. A close-up (target out on the ring) is narrow already and only steps back a little.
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
      // a low shot looks up at the towers; stepping back must not sink it into the slab
      dy > 0 ? ty + dy * back * (1 + narrow * whole * 0.4) : pose.position[1],
      tz + dz * back,
    ],
    target: pose.target,
    fov: pose.fov + narrow * mix(5, 16, whole),
  }
}
