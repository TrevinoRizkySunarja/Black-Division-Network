import { describe, expect, it } from 'vitest'
import { POSES, dampPose, fitPose, lerpPose, poseDistance, towerPose } from './camera/poses'
import { DEPARTMENTS, RING_RADIUS, towerPosition } from './layout'

describe('poses', () => {
  it('towerPose looks at its tower from outside the ring', () => {
    for (const { key } of DEPARTMENTS) {
      const pose = towerPose(key)
      const [tx, , tz] = towerPosition(key)
      expect(Math.hypot(pose.target[0] - tx, pose.target[2] - tz)).toBeLessThan(0.5)
      expect(Math.hypot(pose.position[0], pose.position[2])).toBeGreaterThan(RING_RADIUS + 2)
      // the camera is on the same side of the core as the tower
      expect(pose.position[0] * tx + pose.position[2] * tz).toBeGreaterThan(0)
    }
  })

  it('lerpPose at 0 and 1 returns the ends', () => {
    const a = POSES.overview
    const b = towerPose('operations')
    expect(lerpPose(a, b, 0)).toEqual(a)
    expect(lerpPose(a, b, 1)).toEqual(b)
  })

  it('lerpPose travels around the headquarters, not through it', () => {
    const a = POSES.overview
    for (const { key } of DEPARTMENTS) {
      const b = towerPose(key)
      for (let t = 0; t <= 1; t += 0.05) {
        const p = lerpPose(a, b, t)
        expect(Math.hypot(p.position[0], p.position[2])).toBeGreaterThan(RING_RADIUS + 2)
      }
    }
  })

  it('dampPose converges, and does not depend on the frame rate', () => {
    const goal = towerPose('sales')
    let fine = POSES.overview
    let coarse = POSES.overview
    for (let i = 0; i < 120; i++) fine = dampPose(fine, goal, 4, 1 / 120)
    for (let i = 0; i < 30; i++) coarse = dampPose(coarse, goal, 4, 1 / 30)
    expect(poseDistance(fine, coarse)).toBeLessThan(0.05)
    for (let i = 0; i < 300; i++) fine = dampPose(fine, goal, 4, 1 / 60)
    expect(poseDistance(fine, goal)).toBeLessThan(0.01)
  })

  it('fitPose leaves wide frames alone and steps back on portrait screens', () => {
    expect(fitPose(POSES.overview, 16 / 9)).toEqual(POSES.overview)
    const portrait = fitPose(POSES.overview, 390 / 844)
    const d = (p: typeof portrait) =>
      Math.hypot(...p.position.map((v, i) => v - p.target[i]))
    expect(d(portrait)).toBeGreaterThan(d(POSES.overview))
    expect(portrait.fov).toBeGreaterThan(POSES.overview.fov)
  })
  it('fitPose never lowers the camera, so low shots stay above the slab on a phone', () => {
    for (const pose of [...Object.values(POSES), ...DEPARTMENTS.map((d) => towerPose(d.key))]) {
      for (const aspect of [390 / 844, 0.75, 1, 1.3]) {
        expect(fitPose(pose, aspect).position[1]).toBeGreaterThanOrEqual(pose.position[1])
      }
    }
  })
})
