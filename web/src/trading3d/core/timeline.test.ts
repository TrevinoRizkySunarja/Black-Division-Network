import { describe, expect, it } from 'vitest'
import { PLAYS } from '../fixtures/plays'
import { momentAt, saidAt, stepAt, timelineOf } from './timeline'

const play = PLAYS[0]
const line = timelineOf(play)

describe('the film of a play', () => {
  it('has a step for the market, every condition, the plan, the run and the end, without gaps', () => {
    expect(line.steps.map((s) => s.kind)).toEqual(['market', ...play.checks.map(() => 'check'), 'plan', 'run', 'end'])
    line.steps.forEach((s, i) => {
      expect(s.start).toBe(i ? line.steps[i - 1].end : 0)
      expect(s.rest).toBeGreaterThan(s.start)
      expect(s.rest).toBeLessThan(s.end)
    })
    expect(line.length).toBe(line.steps.at(-1)!.end)
  })

  it('shows nothing after the signal until the plan has been told', () => {
    const run = line.steps.find((s) => s.kind === 'run')!
    for (let t = 0; t <= run.start; t += 0.05) expect(momentAt(play, line, t).shown).toBeLessThanOrEqual(play.signal + 1 + 1e-9)
    expect(momentAt(play, line, line.length).shown).toBeCloseTo(play.candles.length)
  })

  it('ticks the conditions off one after another, each in its own step', () => {
    line.steps.forEach((s, i) => {
      if (s.kind !== 'check') return
      expect(saidAt(momentAt(play, line, s.start)).ticks.filter(Boolean)).toHaveLength(s.check)
      const m = momentAt(play, line, s.rest)
      expect(m.step).toBe(i)
      expect(saidAt(m).ticks.filter(Boolean)).toHaveLength(s.check + 1)
      expect(m.checks[s.check]).toEqual({ scan: 1, arrow: 1, tick: 1, active: 1 })
    })
  })

  it('tells the outcome only at the end', () => {
    const end = line.steps.at(-1)!
    expect(saidAt(momentAt(play, line, end.start)).outcome).toBe(false)
    expect(momentAt(play, line, end.rest).outcome).toBe(1)
    expect(momentAt(play, line, end.start).exit).toBe(1)
  })

  it('leaves out a stop or target that the rule does not have', () => {
    const bare = { ...play, stop: null, target: null }
    const m = momentAt(bare, timelineOf(bare), 999)
    expect([m.entry, m.stop, m.target]).toEqual([1, 0, 0])
  })

  it('gives the same moment for the same time, never jumps, and stays inside its ends', () => {
    expect(momentAt(play, line, 7.31)).toEqual(momentAt(play, line, 7.31))
    expect(momentAt(play, line, -5)).toEqual(momentAt(play, line, 0))
    expect(momentAt(play, line, 1e6)).toEqual(momentAt(play, line, line.length))
    let before = momentAt(play, line, 0)
    for (let t = 1 / 60; t < line.length; t += 1 / 60) {
      const now = momentAt(play, line, t)
      expect(now.shown).toBeGreaterThanOrEqual(before.shown - 1e-9)
      expect(now.shown - before.shown).toBeLessThan(2)
      before = now
    }
  })

  it('runs faster with a pace, with the same steps', () => {
    const fast = timelineOf(play, 2)
    expect(fast.length).toBeCloseTo(line.length / 2)
    expect(stepAt(fast, line.length / 4)).toBe(stepAt(line, line.length / 2))
  })
})

it('is never an empty stage: from the first moment most candles stand there', () => {
  for (const play of PLAYS) expect(momentAt(play, timelineOf(play), 0).shown).toBeGreaterThan(play.signal * 0.5)
})
