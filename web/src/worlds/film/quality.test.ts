import { describe, expect, it } from 'vitest'
import { TIERS, createGovernor, firstTier } from './quality'

const feed = (g: ReturnType<typeof createGovernor>, ms: number, frames: number) => {
  let changed = 0
  for (let i = 0; i < frames; i++) if (g.frame(ms)) changed++
  return changed
}

describe('quality', () => {
  it('has tiers that get lighter from high to low', () => {
    for (let i = 1; i < TIERS.length; i++) {
      expect(TIERS[i].pixelRatio).toBeGreaterThanOrEqual(TIERS[i - 1].pixelRatio)
      expect(TIERS[i].particles).toBeGreaterThan(TIERS[i - 1].particles)
    }
  })

  it('starts a phone in the middle and a desktop higher, never at the top on a small memory', () => {
    expect(firstTier({ coarse: true, cores: 8, memory: 8 })).toBe(1)
    expect(firstTier({ coarse: true, cores: 4, memory: 2 })).toBe(0)
    expect(firstTier({ coarse: false, cores: 12, memory: 8 })).toBe(3)
    expect(firstTier({ coarse: false, cores: 4, memory: 4 })).toBe(2)
  })

  it('goes down when frames are slow, one step at a time, and not on a single hiccup', () => {
    const g = createGovernor(3)
    feed(g, 16.7, 30)
    feed(g, 90, 1)
    feed(g, 16.7, 60)
    expect(g.tier).toBe(3)
    expect(feed(g, 30, 60)).toBe(1)
    expect(g.tier).toBe(2)
  })

  it('never goes below the lowest, and climbs one step at most', () => {
    const g = createGovernor(1)
    feed(g, 60, 2000)
    expect(g.tier).toBe(0)
    const fast = createGovernor(2)
    feed(fast, 8, 5000)
    expect(fast.tier).toBe(3)
  })

  it('does not climb to a tier that needs other shaders: making those would stop the film', () => {
    const phone = createGovernor(1)
    feed(phone, 8, 5000)
    expect(phone.tier).toBe(1)
  })

  it('does not swing: a tier that proved too heavy is not tried again', () => {
    const g = createGovernor(2)
    feed(g, 30, 60)
    expect(g.tier).toBe(1)
    feed(g, 10, 5000)
    expect(g.tier).toBe(1)
  })

  it('gives up when even the lightest tier cannot be watched, so the page can show stills', () => {
    const g = createGovernor(0)
    feed(g, 40, 2000)
    expect(g.hopeless).toBe(false)
    feed(g, 140, 200)
    expect(g.hopeless).toBe(true)
  })

  it('counts long frames that keep coming as slow, not as a pause', () => {
    const g = createGovernor(1)
    feed(g, 500, 40)
    expect(g.tier).toBe(0)
    expect(g.hopeless).toBe(true)
  })

  it('ignores the pause of a hidden tab', () => {
    const g = createGovernor(3)
    for (let i = 0; i < 200; i++) { g.frame(1000); feed(g, 12, 3) }
    expect(g.tier).toBe(3)
  })
})
