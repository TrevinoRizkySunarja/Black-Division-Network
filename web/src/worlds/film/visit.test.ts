import { beforeEach, describe, expect, it, vi } from 'vitest'
import { keepPlace, leaveAt, opened, placeLeft, placeOf, shouldOpen, thisStep } from './visit'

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

  it('remembers the scroll of a page per step in the history', () => {
    expect(placeOf()).toBe(0)
    keepPlace(thisStep(), 812.4)
    keepPlace('other|/diensten/ads', 90)
    expect(placeOf()).toBe(812)
    expect(placeOf('other|/diensten/ads')).toBe(90)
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
