import { describe, expect, it } from 'vitest'
import {
  CORE, CORE_HEIGHT, DECKS, DECK_GAP, DEPARTMENTS, MODULES, RING_RADIUS, TOOLS, TOWER_HEIGHTS, WATER_LEVEL,
  deckLift, deckTops, toolPosition, towerPosition,
} from './layout'

describe('layout', () => {
  it('nine modules stand on dry ground around the main deck, clear of each other and of the gate', () => {
    expect(DEPARTMENTS).toHaveLength(9)
    const points = DEPARTMENTS.map((d) => towerPosition(d.key))
    points.forEach(([x, y, z], i) => {
      expect(y).toBeGreaterThan(WATER_LEVEL)
      expect(Math.hypot(x, z)).toBeLessThanOrEqual(RING_RADIUS)
      expect(Math.hypot(x - CORE[0], z - CORE[2])).toBeGreaterThan(3)
      points.slice(i + 1).forEach((q) => expect(Math.hypot(x - q[0], z - q[2])).toBeGreaterThan(2.1))
    })
  })

  it('every module has its own height, and decks that lie in order below it', () => {
    expect(new Set(Object.values(TOWER_HEIGHTS)).size).toBeGreaterThanOrEqual(7)
    for (const { key } of DEPARTMENTS) {
      const tops = deckTops(key)
      expect(MODULES[key].cuts).toHaveLength(DECKS)
      expect(tops).toHaveLength(DECKS)
      expect(tops[DECKS - 1]).toBe(TOWER_HEIGHTS[key])
      tops.forEach((y, i) => { if (i) expect(y).toBeGreaterThan(tops[i - 1] + 0.2) })
    }
  })

  it('keeps the departments and tools in the agreed order', () => {
    expect(DEPARTMENTS.map((d) => d.key)).toEqual([
      'chatbots', 'software', 'growth', 'admin', 'ads', 'faceless', 'data', 'books', 'trading',
    ])
    expect(TOOLS.map((t) => t.key)).toEqual(['inbox', 'crm', 'calendar', 'chat', 'payments', 'books', 'files', 'calls'])
  })

  it('toolPosition puts 8 distinct receivers in the mast, above the command post and every module', () => {
    const points = TOOLS.map((t) => toolPosition(t.key))
    expect(new Set(points.map((p) => p.map((n) => n.toFixed(3)).join())).size).toBe(8)
    const highest = Math.max(CORE_HEIGHT, ...DEPARTMENTS.map(({ key }) => towerPosition(key)[1] + TOWER_HEIGHTS[key]))
    for (const p of points) expect(p[1]).toBeGreaterThan(highest)
  })

  it('deckLift is closed at 0, fully open at 1 and never lets a deck pass the one above it', () => {
    for (let deck = 0; deck < DECKS; deck++) {
      expect(deckLift(0, deck)).toBe(0)
      expect(deckLift(1, deck)).toBeCloseTo(deck * DECK_GAP, 6)
    }
    for (let t = 0; t <= 1; t += 0.05) {
      for (let deck = 1; deck < DECKS; deck++) {
        expect(deckLift(t, deck)).toBeGreaterThanOrEqual(deckLift(t, deck - 1) - 1e-9)
      }
    }
  })
})
