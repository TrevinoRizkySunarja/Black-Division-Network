import { toMs } from './labMeta'
import type { Candle, LabTrade } from './types'

/** Never more candles on screen than this: the chart scrolls smoothly on a cheap phone. */
export const WINDOW = 120
export const STEP = 9 // width of one candle, gap included
const BODY = 6
const PAD = 22 // room above and below for the trade marks and their numbers

/** The part of the list to draw: page 0 is the last 120, page 1 the 120 before that. */
export function windowOf<T>(all: T[], page: number): T[] {
  const end = Math.max(all.length - page * WINDOW, 0)
  return all.slice(Math.max(end - WINDOW, 0), end)
}

type Mark = { n: number; kind: 'in' | 'out'; x: number; y: number }
export type Geometry = {
  width: number
  /** All rising and all falling candles in one path each: four shapes instead of hundreds. */
  up: { wicks: string; bodies: string }
  down: { wicks: string; bodies: string }
  marks: Mark[]
  /** Line from entry to exit of a trade, when both are in view. */
  links: { n: number; x1: number; y1: number; x2: number; y2: number }[]
  /** Trades with an entry or exit in view, numbered as in the chart. */
  trades: (LabTrade & { n: number })[]
  ticks: { price: number; y: number }[]
  dates: { x: number; time: number }[]
}

const f = (n: number) => n.toFixed(1)

export function geometry(input: Candle[], trades: LabTrade[], height: number): Geometry | null {
  const candles = input.filter(([, ...prices]) => prices.every(Number.isFinite))
  if (candles.length === 0) return null
  const low = Math.min(...candles.map((k) => k[3]))
  const high = Math.max(...candles.map((k) => k[2]))
  const span = high - low || 1
  const y = (price: number) => PAD + ((high - price) / span) * (height - PAD * 2)
  const x = (i: number) => i * STEP + STEP / 2
  const up = { wicks: '', bodies: '' }
  const down = { wicks: '', bodies: '' }
  candles.forEach(([, open, h, l, close], i) => {
    const side = close >= open ? up : down
    const top = y(Math.max(open, close))
    const bottom = Math.max(y(Math.min(open, close)), top + 1) // a flat candle still shows as a dash
    // The wick stops at the body, so an open (rising) body stays empty.
    side.wicks += `M${f(x(i))} ${f(y(h))}V${f(top)}M${f(x(i))} ${f(bottom)}V${f(y(l))}`
    side.bodies += `M${f(x(i) - BODY / 2)} ${f(top)}h${BODY}V${f(bottom)}h${-BODY}Z`
  })

  const times = candles.map((k) => toMs(k[0]))
  const first = times[0]
  const width = times.length > 1 ? times[1] - times[0] : 0
  /** The candle a time falls in, or null when it is outside the window. */
  const index = (time: number | string) => {
    const t = toMs(time)
    if (!(t >= first) || t >= times[times.length - 1] + Math.max(width, 1)) return null
    let i = times.length - 1
    while (times[i] > t) i--
    return i
  }
  const seen: Geometry['trades'] = []
  const marks: Mark[] = []
  const links: Geometry['links'] = []
  for (const trade of trades) {
    const a = index(trade.in_ts)
    const b = index(trade.out_ts)
    if (a === null && b === null) continue
    const n = seen.length + 1
    seen.push({ ...trade, n })
    const from = { x: x(a ?? 0), y: y(trade.in_price) }
    const to = { x: x(b ?? 0), y: y(trade.out_price) }
    if (a !== null) marks.push({ n, kind: 'in', ...from })
    if (b !== null) marks.push({ n, kind: 'out', ...to })
    if (a !== null && b !== null) links.push({ n, x1: from.x, y1: from.y, x2: to.x, y2: to.y })
  }
  return {
    width: candles.length * STEP,
    up,
    down,
    marks,
    links,
    trades: seen,
    ticks: [high, (high + low) / 2, low].map((price) => ({ price, y: y(price) })),
    dates: candles.flatMap((_, i) => (i % 20 === 10 ? [{ x: x(i), time: times[i] }] : [])),
  }
}

/** Both equity lines on one scale, as polyline points in a box of `w` by `h`. Null with fewer than two points. */
export function equityLines(points: [number | string, number, number][], w: number, h: number) {
  const rows = points.filter(([, a, b]) => Number.isFinite(a) && Number.isFinite(b))
  if (rows.length < 2) return null
  const all = rows.flatMap(([, a, b]) => [a, b])
  const low = Math.min(1, ...all)
  const span = Math.max(1, ...all) - low || 1
  const y = (v: number) => 2 + (1 - (v - low) / span) * (h - 4)
  const line = (pick: 1 | 2) => rows.map((r, i) => `${((i / (rows.length - 1)) * w).toFixed(2)},${y(r[pick]).toFixed(2)}`).join(' ')
  return { strategy: line(1), benchmark: line(2), start: y(1) }
}
