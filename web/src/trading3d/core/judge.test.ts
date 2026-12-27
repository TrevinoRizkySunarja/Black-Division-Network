import { expect, it } from 'vitest'
import { PLAYS } from '../fixtures/plays'
import { judge } from './judge'

it.each(PLAYS.map((p) => [`${p.key} ${p.outcome}`, p] as const))('checks a candle that the visitor points at: %s', (_n, play) => {
  expect(judge(play, play.signal)).toMatchObject({ kind: 'right', missing: [] })
  expect(judge(play, play.entry.i).kind).toBe('entry')
  const early = judge(play, play.signal - 1)
  expect(early.kind).toBe('early')
  // it only calls a condition open when that was so on the candle of the visitor
  early.missing.forEach((i) => expect(play.checks[i].to).toBeGreaterThan(play.signal - 1))
  expect(early.missing.length).toBeGreaterThan(0)
  expect(judge(play, 0).missing).toEqual(play.checks.map((_, i) => i))
  const late = judge(play, play.signal + 4)
  expect(late.kind).toBe('late')
  expect(late.text).toContain('4 candles eerder')
  expect(judge(play, play.candles.length - 1).text).toMatch(/instapprijs|in plaats van/)
})
