import { describe, expect, it } from 'vitest'
import { afterJump, lightAt } from './light'

describe('how a world is found', () => {
  it('shows the edge first, then the beam, and colour only when the beam has the object', () => {
    const early = lightAt(-0.3)
    expect(early.beam).toBeGreaterThan(0.8)
    expect(early.wake).toBe(0)
    expect(early.rim).toBeGreaterThan(0.1)
    expect(lightAt(-0.12).wake).toBe(0)
    expect(lightAt(-0.12).sweep).toBeGreaterThan(0.85)
    const read = lightAt(0.3)
    expect(read).toMatchObject({ wake: 1, word: 1, rim: 1, sweep: 1 })
    expect(read.beam).toBeLessThan(0.25)
  })

  it('goes one way and stays between 0 and 1', () => {
    let last = lightAt(-1)
    for (let w = -1; w < 4; w += 0.01) {
      const now = lightAt(w)
      for (const v of Object.values(now)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) }
      expect(now.wake).toBeGreaterThanOrEqual(last.wake)
      expect(now.word).toBeGreaterThanOrEqual(last.word)
      last = now
    }
  })

  it('also finds the world after a jump, in time instead of scroll', () => {
    expect(lightAt(afterJump(0.34, 0.2)).wake).toBe(0)
    expect(lightAt(afterJump(0.34, 1)).wake).toBe(1)
    expect(afterJump(-0.7, 1)).toBe(-0.7)
  })
})
