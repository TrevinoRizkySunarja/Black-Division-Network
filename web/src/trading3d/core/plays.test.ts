import { describe, expect, it } from 'vitest'
import file from '../data/plays.json'
import { PLAYS } from '../fixtures/plays'
import { dateOf, marketOf, percentOf, priceOf } from './format'
import { asPlay, choices, isLong, loadPlays } from './plays'

describe('the plays', () => {
  it('accepts every example of the fixture, with an outcome that fits its numbers', () => {
    for (const p of PLAYS) {
      expect(asPlay(p), p.key + p.outcome).not.toBeNull()
      expect(p.net > 0, p.key + p.outcome).toBe(p.outcome === 'win')
      expect(isLong(p)).toBe(true)
    }
  })

  it('refuses a play that would look into the future or misses a part', () => {
    const p = PLAYS[0]
    expect(asPlay({ ...p, entry: { ...p.entry, i: p.signal } })).toBeNull()
    expect(asPlay({ ...p, checks: [{ ...p.checks[0], to: p.signal + 1 }] })).toBeNull()
    expect(asPlay({ ...p, checks: [] })).toBeNull()
    expect(asPlay({ ...p, candles: [...p.candles.slice(1), [1, 2, 1, 3, 2]] })).toBeNull()
    expect(asPlay(null)).toBeNull()
  })

  it('pairs the good and the bad example of a rule', () => {
    const list = choices(PLAYS)
    expect(list.map((c) => c.key)).toEqual(['ema_trend', 'donchian'])
    list.forEach((c) => { expect(c.win?.outcome).toBe('win'); expect(c.loss?.outcome).toBe('loss') })
  })

  it('has a good and a bad example of every rule in the measured file, and loses none of them', async () => {
    const plays = await loadPlays()
    expect(plays).toHaveLength(file.plays.length)
    const list = choices(plays)
    expect(list.map((c) => c.key)).toEqual(expect.arrayContaining(['ema_trend', 'donchian', 'rsi_pullback', 'bollinger', 'macd', 'inside_bar', 'engulfing_trend', 'opening_range']))
    list.forEach((c) => { expect(c.win, c.key).toBeDefined(); expect(c.loss, c.key).toBeDefined() })
    // what is called a win made money after costs, and the other way around
    plays.forEach((p) => expect(p.net > 0, `${p.key} ${p.outcome}`).toBe(p.outcome === 'win'))
  })
})

describe('numbers in words', () => {
  it('writes prices, results and dates the Dutch way', () => {
    expect(priceOf(61234.5, 'BTC/EUR')).toBe('€\u00a061.235')
    expect(priceOf(231.4, 'AAPLx/USD')).toBe('$\u00a0231,40')
    expect(percentOf(0.0123)).toBe('+1,2%')
    expect(percentOf(-0.0123)).toBe('−1,2%')
    expect(percentOf(-0.0001)).toBe('0,0%')
    expect(dateOf(Date.UTC(2026, 2, 2) / 1000)).toBe('2 mrt 2026')
  })
  it('calls a share token by its name', () => {
    expect(marketOf('AAPLx/USD')).toContain('aandelen-token, geen aandeel')
    expect(marketOf('BTC/EUR')).toBe('BTC/EUR')
  })
})
