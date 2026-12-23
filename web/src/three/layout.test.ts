import { describe, expect, it } from 'vitest'
import {
  DECKS,
  DECK_GAP,
  DEPARTMENTS,
  RING_RADIUS,
  TOOLS,
  TOWER_HEIGHTS,
  deckLift,
  toolPosition,
  towerPosition,
} from './layout'

describe('layout', () => {
  it('towerPosition places 8 towers on a ring of RING_RADIUS, evenly spaced', () => {
    expect(DEPARTMENTS).toHaveLength(8)
    const points = DEPARTMENTS.map((d) => towerPosition(d.key))
    for (const [x, y, z] of points) {
      expect(y).toBe(0)
      expect(Math.hypot(x, z)).toBeCloseTo(RING_RADIUS, 6)
    }
    const chord = 2 * RING_RADIUS * Math.sin(Math.PI / 8)
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]
      expect(Math.hypot(p[0] - q[0], p[2] - q[2])).toBeCloseTo(chord, 6)
    })
  })

  it('keeps the departments and tools in the agreed order', () => {
    expect(DEPARTMENTS.map((d) => d.key)).toEqual([
      'sales', 'deals', 'marketing', 'customer', 'operations', 'backoffice', 'intelligence', 'trading',
    ])
    expect(TOOLS.map((t) => t.key)).toEqual(['inbox', 'crm', 'calendar', 'chat', 'payments', 'books', 'files', 'calls'])
  })

  it('toolPosition puts 8 distinct nodes above every tower', () => {
    const points = TOOLS.map((t) => toolPosition(t.key))
    expect(new Set(points.map((p) => p.map((n) => n.toFixed(3)).join())).size).toBe(8)
    const tallest = Math.max(...Object.values(TOWER_HEIGHTS))
    for (const p of points) expect(p[1]).toBeGreaterThan(tallest)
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
