import { describe, expect, it } from 'vitest'
import { WORLDS } from '../worlds'
import { BEATS, STILL_LENGTH, beatAt, beatOf, dockOf } from './stills'

describe('the film as standing shots', () => {
  it('has one shot for the city, two per world, one for the team and one for the morning', () => {
    expect(BEATS).toHaveLength(3 + 2 * WORLDS.length)
    expect(new Set(BEATS.map((b) => b.id)).size).toBe(BEATS.length)
    expect(BEATS[0].scene).toBe('city')
    expect(BEATS.at(-1)!.scene).toBe('dawn')
    expect(STILL_LENGTH).toBe(BEATS.length - 1)
  })

  it('changes shot halfway between two, the same way back', () => {
    expect(beatAt(0)).toBe(0)
    expect(beatAt(0.49)).toBe(0)
    expect(beatAt(0.51)).toBe(1)
    expect(beatAt(-0.3)).toBe(0)
    expect(beatAt(999)).toBe(BEATS.length - 1)
  })

  it('finds the first shot of a scene, and the light in the dock', () => {
    WORLDS.forEach((w, i) => {
      expect(BEATS[beatOf(w.key)]).toMatchObject({ scene: w.key, part: 'arrival' })
      expect(dockOf(beatOf(w.key))).toBe(i)
      expect(dockOf(beatOf(w.key) + 1)).toBe(i)
    })
    expect(dockOf(0)).toBe(-1)
    expect(dockOf(beatOf('together'))).toBe(WORLDS.length)
  })
})
