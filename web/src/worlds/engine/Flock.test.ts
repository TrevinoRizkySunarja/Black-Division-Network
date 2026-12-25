import { describe, expect, it } from 'vitest'
import { roomFor } from './Flock'

describe('roomFor', () => {
  it('leaves the middle of the window to the loose parts', () => {
    expect(roomFor(0, 0.2, false)).toBe(1)
    expect(roomFor(0, 0.2, true)).toBe(1)
  })

  it('keeps them out of the menu, the title and the button', () => {
    expect(roomFor(0, 0.95, false)).toBe(0)
    expect(roomFor(-0.8, -0.6, false)).toBe(0)
    expect(roomFor(0.85, -0.6, false)).toBe(0)
    expect(roomFor(0, -0.6, true)).toBe(0)
  })

  it('clears the three texts only once the object is open', () => {
    for (const [x, y] of [[-0.6, 0.4], [0.5, 0.15], [-0.5, -0.3]]) expect(roomFor(x, y, false, 1)).toBe(0)
    expect(roomFor(-0.6, 0.4, false, 0)).toBe(1)
    expect(roomFor(0, 0.2, false, 1)).toBe(1)
  })
})
