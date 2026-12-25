import { describe, expect, it } from 'vitest'
import { createTurn } from './turn'

const settle = (t: ReturnType<typeof createTurn>, seconds: number, fps = 60) => { for (let i = 0; i < seconds * fps; i++) t.step(1 / fps) }

describe('turning the object', () => {
  it('follows the finger while it is held', () => {
    const t = createTurn()
    t.grab(100, 100)
    t.move(200, 100, 1000)
    t.step(1 / 60)
    expect(t.yaw).toBeGreaterThan(0.2)
    expect(t.held).toBe(true)
  })

  it('keeps turning a little after a flick, then comes back to rest', () => {
    const t = createTurn()
    t.grab(0, 0)
    for (let x = 0; x <= 120; x += 20) { t.move(x, 0, 1000); t.step(1 / 60) }
    const let_go = t.yaw
    t.release()
    t.step(1 / 60); t.step(1 / 60)
    expect(t.yaw).toBeGreaterThan(let_go)
    settle(t, 6)
    expect(Math.abs(t.yaw)).toBeLessThan(0.02)
    expect(t.resting).toBe(true)
  })

  it('returns the short way after more than half a turn', () => {
    const t = createTurn()
    t.grab(0, 0)
    t.move(1400, 0, 1000)
    settle(t, 0.5)
    t.release()
    const before = t.yaw
    settle(t, 8)
    // rests on a whole turn: same picture, no long way back
    expect(Math.abs(t.yaw % (2 * Math.PI))).toBeLessThan(0.02)
    expect(before).toBeGreaterThan(Math.PI)
  })

  it('gives the same path at 30 and at 120 frames a second', () => {
    const run = (fps: number) => {
      const t = createTurn()
      t.grab(0, 0); t.move(90, 30, 1000); settle(t, 0.4, fps); t.release(); settle(t, 0.5, fps)
      return t.yaw
    }
    expect(Math.abs(run(30) - run(120))).toBeLessThan(0.04)
  })

  it('leans towards the pointer with a delay, never further than its limit', () => {
    const t = createTurn()
    t.point(1, -1)
    t.step(1 / 60)
    expect(Math.abs(t.leanX)).toBeLessThan(0.1)
    settle(t, 3)
    expect(t.leanX).toBeGreaterThan(0.95)
    expect(t.leanX).toBeLessThanOrEqual(1)
    expect(t.leanY).toBeLessThan(-0.95)
  })
})
