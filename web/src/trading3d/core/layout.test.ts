import { describe, expect, it } from 'vitest'
import { loadPlays } from './plays'
import { PLAYS } from '../fixtures/plays'
import { HEIGHT, arrowsAt, frameAt, layoutOf, nearest, pointOf, quizWindow, reachOf, roundLevels, scoutsAt, spread, tickOf } from './layout'
import { momentAt, timelineOf } from './timeline'

const measured = await loadPlays()
const ALL = [...PLAYS, ...measured]

describe.each(ALL.map((p) => [`${p.market} ${p.key} ${p.outcome}`, p] as const))('the stage of %s', (_name, play) => {
  const place = layoutOf(play)
  const line = timelineOf(play)

  it('keeps the scout at work and every tick inside the picture', () => {
    for (const step of line.steps.filter((s) => s.kind === 'check')) {
      const m = momentAt(play, line, step.rest)
      const frame = frameAt(play, place, line, step.rest, true)
      const { low, high } = reachOf(play, place, step, frame)
      const at = scoutsAt(play, place, line, m, frame).find((s) => s.role === play.checks[step.check].bot)!.at
      expect(at[1]).toBeGreaterThan(low)
      expect(at[1]).toBeLessThan(high)
      for (let i = 0; i <= step.check; i++) expect(tickOf(play, place, i)[1]).toBeLessThan(high)
    }
  })

  it('puts every price between the floor and the top', () => {
    play.candles.forEach((c) => {
      expect(place.y(c[3])).toBeGreaterThanOrEqual(-1e-9)
      expect(place.y(c[2])).toBeLessThanOrEqual(HEIGHT + 1e-9)
      expect(place.y(c[2])).toBeGreaterThanOrEqual(place.y(c[3]))
    })
    expect(place.floor).toBeLessThan(0)
  })

  it.each([true, false])('keeps the subject in the window (wide: %s)', (wide) => {
    line.steps.forEach((s) => {
      const f = frameAt(play, place, line, s.rest, wide)
      expect(f.b).toBeGreaterThan(f.a)
      const must = s.kind === 'check' ? play.checks[s.check].to : s.kind === 'plan' ? play.entry.i : s.kind === 'end' ? play.exit.i : null
      if (must !== null) { expect(must).toBeGreaterThan(f.a); expect(must).toBeLessThan(f.b) }
      if (s.kind === 'check') {
        const y = place.y(play.checks[s.check].price)
        expect(y).toBeGreaterThanOrEqual(f.y0 - 1e-9)
        expect(y).toBeLessThanOrEqual(f.y1 + 1e-9)
      }
    })
  })

  it('points exactly at the candle and the price of the condition, with one arrow at a time', () => {
    line.steps.forEach((s) => {
      const arrows = arrowsAt(play, place, line, momentAt(play, line, s.rest)).filter((a) => a.grow > 0.02)
      expect(arrows).toHaveLength(s.kind === 'market' || s.kind === 'run' ? 0 : 1)
      if (s.kind !== 'check') return
      const c = play.checks[s.check]
      expect(arrows[0]).toMatchObject({ from: c.bot, grow: 1 })
      expect(arrows[0].to.slice(0, 2)).toEqual([place.x(c.to), place.y(c.price)])
      expect(pointOf(play, place, s.check)).toEqual(arrows[0].to)
    })
  })

  it('lets the scouts fly without a jump, also when time runs back', () => {
    const at = (t: number) => {
      const m = momentAt(play, line, t)
      return scoutsAt(play, place, line, m, frameAt(play, place, line, t, true))
    }
    let before = at(0)
    for (let t = 1 / 60; t <= line.length; t += 1 / 60) {
      const now = at(t)
      now.forEach((s, i) => expect(Math.hypot(...s.at.map((v, k) => v - before[i].at[k])), `${s.role} at ${t.toFixed(2)}`).toBeLessThan(1.1))
      before = now
    }
    expect(at(4.2)).toEqual(at(4.2))
  })

  it('sends the scout of the condition to its candle', () => {
    line.steps.filter((s) => s.kind === 'check').forEach((s) => {
      const m = momentAt(play, line, s.rest)
      const c = play.checks[s.check]
      const scout = scoutsAt(play, place, line, m, frameAt(play, place, line, s.rest, true)).find((x) => x.role === c.bot)!
      expect(scout.busy).toBe(1)
      expect(Math.abs(scout.at[0] - place.x(c.to))).toBeLessThan(1.5)
    })
  })

  it('piles ticks on the same candle', () => {
    const all = play.checks.map((_, i) => tickOf(play, place, i))
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(0.35)))
  })
})

it('gives a line that is not a price its own small chart below', () => {
  const play = { ...PLAYS[0], lines: [{ name: 'RSI', values: PLAYS[0].candles.map((_, i) => 30 + (i % 40)) }] }
  const place = layoutOf(play)
  expect(place.below).toEqual([true])
  expect(place.lineY(0)(30)).toBeLessThan(0)
  expect(place.lineY(0)(69)).toBeLessThan(0)
  expect(place.y(30)).toBeCloseTo(place.lineY(0)(30))
  expect(place.floor).toBeLessThan(place.lineY(0)(30))
})

it('keeps labels apart and on the picture', () => {
  expect(spread([100, 104, 300], 24, 10, 400)).toEqual([100, 124, 300])
  expect(spread([390, 395], 24, 10, 400)).toEqual([376, 400])
  expect(spread([0], 24, 10, 400)).toEqual([10])
})

it('finds the candle under a finger, but not from far away', () => {
  expect(nearest([10, 20, 30], 3, 22, 14)).toBe(1)
  expect(nearest([10, 20, 30], 2, 32, 14)).toBe(1)
  expect(nearest([10, 20, 30], 3, 90, 14)).toBeNull()
})

it('marks round prices', () => {
  expect(roundLevels(58100, 64900)).toEqual([60000, 62000, 64000])
  expect(roundLevels(2003, 2331)).toEqual([2100, 2200, 2300])
  expect(roundLevels(0.21, 0.29).length).toBeGreaterThanOrEqual(2)
})

describe('the candles to choose from', () => {
  it.each(ALL.map((p) => [`${p.key} ${p.outcome}`, p] as const))('%s holds the right one, not at the edge', (_, p) => {
    const { a, b } = quizWindow(p)
    expect(a).toBeGreaterThanOrEqual(0)
    expect(b).toBeLessThanOrEqual(p.candles.length)
    expect(p.signal - a).toBeGreaterThanOrEqual(3)
    expect(b - p.signal).toBeGreaterThan(2)
    expect(b - a).toBeLessThanOrEqual(36)
  })
  it('does not give the answer away by its place', () => {
    expect(new Set(ALL.map((p) => p.signal - quizWindow(p).a)).size).toBeGreaterThan(5)
  })
})
