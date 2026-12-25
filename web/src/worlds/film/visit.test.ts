import { beforeEach, describe, expect, it, vi } from 'vitest'
import { leaveAt, opened, placeLeft, shouldOpen } from './visit'

const fresh = { still: false, hash: '', scrollY: 0 }

describe('a visit', () => {
  beforeEach(() => sessionStorage.clear())

  it('plays the opening once', () => {
    expect(shouldOpen(fresh)).toBe(true)
    opened()
    expect(shouldOpen(fresh)).toBe(false)
  })

  it('skips the opening under reduced motion, for a link to a section, and halfway down the page', () => {
    expect(shouldOpen({ ...fresh, still: true })).toBe(false)
    expect(shouldOpen({ ...fresh, hash: '#contact' })).toBe(false)
    expect(shouldOpen({ ...fresh, scrollY: 900 })).toBe(false)
  })

  it('remembers the place in the film', () => {
    expect(placeLeft()).toBeNull()
    leaveAt(12.3456)
    expect(placeLeft()).toBeCloseTo(12.346, 3)
  })

  it('works without storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    opened()
    leaveAt(3)
    expect(shouldOpen(fresh)).toBe(true)
    expect(placeLeft()).toBeNull()
  })
})
