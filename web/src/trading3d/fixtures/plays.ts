import type { Candle, Check, Play } from '../core/types'

/** Made-up prices, only for the tests. What visitors see is measured: data/plays.json, from agents/ (docs/strategy-lab.md). */
const HOUR = 3600
const START = Date.UTC(2026, 2, 2) / 1000

/** A repeatable walk along a line of closes. */
function walk(marks: [number, number][], seed: number, wild: number): Candle[] {
  let s = seed
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 }
  const n = marks[marks.length - 1][0] + 1
  let open = marks[0][1]
  return Array.from({ length: n }, (_, i): Candle => {
    const k = Math.max(1, marks.findIndex(([x]) => x >= i))
    const [x0, y0] = marks[k - 1]
    const [x1, y1] = marks[k]
    const close = y0 + ((y1 - y0) * (i - x0)) / (x1 - x0) + r() * wild
    const candle: Candle = [START + i * 4 * HOUR, open, Math.max(open, close) + Math.abs(r()) * wild, Math.min(open, close) - Math.abs(r()) * wild, close].map((v) => Math.round(v * 10) / 10) as Candle
    open = candle[4]
    return candle
  })
}
const ema = (candles: Candle[], span: number) => {
  const k = 2 / (span + 1)
  let value = candles[0][4]
  return candles.map((c) => (value += (c[4] - value) * k))
}

function trend(outcome: 'win' | 'loss', marks: [number, number][], seed: number): Play {
  const candles = walk(marks, seed, 420)
  const fast = ema(candles, 6)
  const slow = ema(candles, 18)
  let signal = 22
  while (!(fast[signal] > slow[signal] && fast[signal - 1] <= slow[signal - 1])) signal++
  const entry = { i: signal + 1, price: candles[signal + 1][1] }
  const stop = Math.round(entry.price * 0.975)
  let i = entry.i
  while (i < candles.length - 1 && candles[i][3] > stop && !(i > entry.i + 3 && fast[i] < slow[i])) i++
  const hit = candles[i][3] <= stop
  const price = hit ? stop : candles[i][4]
  const checks: Check[] = [
    { text: 'De koers is gestopt met zakken', from: signal - 9, to: signal - 5, price: candles[signal - 7][3], ok: true, bot: 'tracker' },
    { text: 'Het snelle gemiddelde kruist het trage naar boven', from: signal - 1, to: signal, price: fast[signal], ok: true, bot: 'predictor' },
    { text: 'De candle is dicht, dus het signaal telt', from: signal, to: signal, price: candles[signal][4], ok: true, bot: 'commander' },
  ]
  return {
    key: 'ema_trend', name: 'EMA-trend', market: 'BTC/EUR', timeframe: '4h', outcome, candles,
    lines: [{ name: 'Gemiddelde van 6', values: fast }, { name: 'Gemiddelde van 18', values: slow }],
    signal, entry, stop, target: null, exit: { i, price, reason: hit ? 'stop' : 'signal' },
    net: price / entry.price - 1 - 0.0055, checks,
  }
}

function breakout(outcome: 'win' | 'loss', marks: [number, number][], seed: number): Play {
  const candles = walk(marks, seed, 26)
  const top = candles.map((_, i) => (i < 20 ? null : Math.max(...candles.slice(i - 20, i).map((c) => c[2]))))
  const floor = candles.map((_, i) => (i < 10 ? null : Math.min(...candles.slice(i - 10, i).map((c) => c[3]))))
  const signal = candles.findIndex((c, i) => top[i] !== null && c[4] > top[i])
  const entry = { i: signal + 1, price: candles[signal + 1][1] }
  const stop = floor[signal]!
  const target = Math.round(entry.price + (entry.price - stop) * 1.6)
  let i = entry.i
  while (i < candles.length - 1 && candles[i][3] > stop && candles[i][2] < target) i++
  const price = candles[i][3] <= stop ? stop : candles[i][2] >= target ? target : candles[i][4]
  const level = top[signal]!
  const checks: Check[] = [
    { text: 'De hoogste prijs van twintig candles staat vast', from: signal - 20, to: signal - 1, price: level, ok: true, bot: 'tracker' },
    { text: 'De candle sluit boven die prijs', from: signal, to: signal, price: candles[signal][4], ok: true, bot: 'predictor' },
    { text: 'De stop past onder het laatste dal', from: signal - 10, to: signal - 1, price: stop, ok: true, bot: 'reflector' },
  ]
  return {
    key: 'donchian', name: 'Donchian-uitbraak', market: 'ETH/EUR', timeframe: '4h', outcome, candles,
    lines: [{ name: 'Hoogste van 20', values: top }, { name: 'Laagste van 10', values: floor }],
    signal, entry, stop, target, exit: { i, price, reason: price === stop ? 'stop' : price === target ? 'target' : 'end' },
    net: price / entry.price - 1 - 0.0055, checks,
  }
}

export const PLAYS: Play[] = [
  trend('win', [[0, 61200], [18, 58200], [26, 58400], [40, 62600], [59, 64900]], 41),
  trend('loss', [[0, 61800], [18, 59400], [26, 59500], [33, 61300], [44, 58100], [57, 57700]], 77),
  breakout('win', [[0, 2010], [10, 2060], [22, 2030], [29, 2075], [33, 2150], [52, 2330]], 5),
  breakout('loss', [[0, 2110], [10, 2160], [22, 2130], [30, 2150], [33, 2220], [44, 2050], [55, 2040]], 9),
]
