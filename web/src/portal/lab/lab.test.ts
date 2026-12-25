import { expect, it } from 'vitest'
import { indexAt, step, ticks } from './axis'
import { lab, row } from './fixtures'
import { between, change, sorted, toMs } from './lab'

it('reads a time as seconds, milliseconds or text', () => {
  const at = Date.parse('2026-12-24T00:00:00Z')
  expect([at / 1000, at, '2026-12-24T00:00:00Z'].map(toMs)).toEqual([at, at, at])
})

it('puts the strongest evidence first, and equal verdicts in the order of their careful side', () => {
  const better = row({ id: 'b', interval: [-0.001, 0.002] })
  expect(sorted([...lab.results, better], { key: 'verdict', down: true }).map((r) => r.id)).toEqual([
    'momentum:BTC-EUR:4h:long', 'donchian:ETH-EUR:4h:long', 'b', 'ema_trend:BTC-EUR:1d:long', 'rsi:ETH-EUR:1h:long_short',
  ])
})

it('puts missing numbers last, whichever way it sorts', () => {
  for (const down of [true, false]) expect(sorted(lab.results, { key: 'mean_trade', down }).at(-1)?.name).toBe('RSI-dip')
})

it('writes numbers the Dutch way and never makes up a missing one', () => {
  expect(change(0.031)).toBe('+3,1%')
  expect(change(null)).toBe('–')
  expect(between([-0.004, 0.006])).toBe('-0,40% tot +0,60%')
})

it('makes round ticks and finds the candle of a moment', () => {
  expect(ticks(71_200, 74_900, 4)).toEqual([72_000, 73_000, 74_000])
  expect(ticks(5, 5, 4)).toEqual([5])
  expect([0, 10, 15, 99].map((t) => indexAt([10, 20, 30], t))).toEqual([0, 0, 0, 2])
  expect([step('ArrowRight', 4, 5), step('PageUp', 4, 5), step('Home', 4, 5), step('a', 4, 5)]).toEqual([5, 5, 0, null])
})

it('never puts a handful of lucky trades above a test with enough of them', () => {
  const row = (id: string, trades: number, low: number) => ({ ...lab.results[0], id, verdict: 'none' as const, trades, interval: [low, low + 0.05] as [number, number] })
  const rows = [row('lucky', 7, 0.022), row('enough', 41, -0.004), row('many', 90, -0.002), row('some', 26, -0.006)]
  expect(sorted(rows, { key: 'verdict', down: true }).map((r) => r.id)).toEqual(['many', 'enough', 'some', 'lucky'])
})
