import { describe, expect, it } from 'vitest'
import { POSES, dampPose, filmPose, fitPose, lerpPose, poseDistance, towerPose } from './camera/poses'
import { CORE, DECKS, DECK_GAP, DEPARTMENTS, RING_RADIUS, TOWER_HEIGHTS, WATER_LEVEL, towerPosition } from './layout'

describe('poses', () => {
  it('towerPose looks at its module from outside the base', () => {
    for (const { key } of DEPARTMENTS) {
      const pose = towerPose(key)
      const [tx, , tz] = towerPosition(key)
      expect(Math.hypot(pose.target[0] - tx, pose.target[2] - tz)).toBeLessThan(0.5)
      expect(Math.hypot(pose.position[0], pose.position[2])).toBeGreaterThan(RING_RADIUS + 2)
      // the camera is on the same side of the base as the module
      expect(pose.position[0] * tx + pose.position[2] * tz).toBeGreaterThan(0)
    }
  })

  it('no other module stands between the camera and the open one', () => {
    for (const { key } of DEPARTMENTS) {
      const { position: [x, y, z] } = towerPose(key)
      const [tx, ground, tz] = towerPosition(key)
      const height = TOWER_HEIGHTS[key] + (DECKS - 1) * DECK_GAP
      for (const other of DEPARTMENTS) {
        if (other.key === key) continue
        const [ox, oy, oz] = towerPosition(other.key)
        const flat = Math.hypot(tx - x, tz - z)
        const t = ((ox - x) * (tx - x) + (oz - z) * (tz - z)) / (flat * flat)
        if (t <= 0 || t >= 1) continue
        const aside = Math.abs((ox - x) * (tz - z) - (oz - z) * (tx - x)) / flat
        const above = y + (ground + height * 0.35 - y) * t - oy - TOWER_HEIGHTS[other.key]
        expect(aside > 0.9 || above > 0, `${other.key} in front of ${key}`).toBe(true)
      }
    }
  })

  it('the film stays above the water, clear of the modules, and ends in front of the gate', () => {
    for (const aspect of [1850 / 915, 1.6, 1, 390 / 844]) {
      let before = filmPose('city', 0, aspect)
      for (let at = 0; at <= 1.9; at += 0.02) {
        const pose = filmPose('city', at, aspect)
        expect(pose.position[1]).toBeGreaterThan(WATER_LEVEL + 0.8)
        for (const { key } of DEPARTMENTS) {
          const [x, , z] = towerPosition(key)
          expect(Math.hypot(pose.position[0] - x, pose.position[2] - z)).toBeGreaterThan(1.9)
        }
        expect(Math.hypot(...pose.position.map((v, i) => v - before.position[i]))).toBeLessThan(1.2)
        before = pose
      }
      const end = filmPose('city', 1.9, aspect)
      expect(end.position[2] - CORE[2]).toBeGreaterThan(0.8)
      expect(Math.hypot(...end.position.map((v, i) => v - CORE[i]))).toBeLessThan(1.5)
    }
  })

  it('lerpPose at 0 and 1 returns the ends', () => {
    const a = POSES.overview
    const b = towerPose('software')
    expect(lerpPose(a, b, 0)).toEqual(a)
    expect(lerpPose(a, b, 1)).toEqual(b)
  })

  it('lerpPose travels around the base, not through it', () => {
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
    const goal = towerPose('growth')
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
  it('fitPose never lowers the camera, so low shots stay above the water on a phone', () => {
    for (const pose of [...Object.values(POSES), ...DEPARTMENTS.map((d) => towerPose(d.key))]) {
      for (const aspect of [390 / 844, 0.75, 1, 1.3]) {
        expect(fitPose(pose, aspect).position[1]).toBeGreaterThanOrEqual(pose.position[1])
      }
    }
  })
})
