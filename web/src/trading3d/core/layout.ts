import { mix, smooth, clamp01 } from '../../worlds/film/curve'
import type { Role } from '../../worlds/worlds'
import { ROLES } from '../../worlds/worlds'
import type { Moment, Step, Timeline } from './timeline'
import type { Play } from './types'

/** Where everything stands on the stage, in its own units. x runs with time, y with price, z towards the visitor. */
export const GAP = 0.42
export const BODY = 0.3
export const HEIGHT = 7
/** a second, small chart under the prices, for lines that are not a price (RSI, MACD) */
const SUB = 1.5
const SUB_GAP = 0.7

export type Point = [number, number, number]
export type Layout = {
  n: number
  x: (i: number) => number
  y: (price: number) => number
  /** the same for one line, which may live in the small chart below */
  lineY: (line: number) => (value: number) => number
  /** true when the line has its own small chart */
  below: boolean[]
  floor: number
  low: number
  high: number
}

const filled = (values: (number | null)[]) => values.filter((v) => v !== null)

export function layoutOf(play: Play): Layout {
  const lows = Math.min(...play.candles.map((c) => c[3]))
  const highs = Math.max(...play.candles.map((c) => c[2]))
  const span = highs - lows || 1
  const below = play.lines.map((l) => {
    const v = filled(l.values)
    return v.length > 0 && (Math.max(...v) < lows - span || Math.min(...v) > highs + span)
  })
  const scale = [lows, highs, ...play.lines.flatMap((l, i) => (below[i] ? [] : filled(l.values)))]
  if (play.stop !== null) scale.push(play.stop)
  // a target far away would press all candles flat; then the plane lies at the top of the stage
  if (play.target !== null) scale.push(Math.min(Math.max(play.target, lows - span * 0.5), highs + span * 0.5))
  const low = Math.min(...scale)
  const high = Math.max(...scale)
  const y = (price: number) => ((price - low) / (high - low || 1)) * HEIGHT
  const others = play.lines.flatMap((l, i) => (below[i] ? filled(l.values) : []))
  const subLow = Math.min(...others)
  const subHigh = Math.max(...others)
  const subY = (v: number) => -SUB_GAP - SUB + ((v - subLow) / (subHigh - subLow || 1)) * SUB
  const hasSub = others.length > 0
  // the point of a check can be the value of an indicator
  const either = (v: number) => (hasSub && (v < low - span * 0.6 || v > high + span * 0.6) ? subY(Math.min(Math.max(v, subLow), subHigh)) : y(v))
  return {
    n: play.candles.length, low, high, below, x: (i) => i * GAP, y: either,
    lineY: (line) => (below[line] ? subY : y),
    floor: hasSub ? -SUB_GAP - SUB - 0.8 : -1,
  }
}

/* ------------------------------------------------------------------ what the camera looks at */

/** A window on the stage: candles `a` to `b`, heights `y0` to `y1`. */
export type Frame = { a: number; b: number; y0: number; y1: number }

const COUNT = { wide: { market: 26, check: 17, plan: 20, run: 0, end: 0 }, tall: { market: 24, check: 15, plan: 16, run: 20, end: 24 } }

function rest(play: Play, place: Layout, step: Step, wide: boolean): Frame {
  const after = step.kind === 'run' || step.kind === 'end'
  // a wide window has room for the whole trade, with a little of what came before it
  const whole = wide && after ? place.n - Math.max(-1, play.signal - 16) : 0
  const count = whole || COUNT[wide ? 'wide' : 'tall'][step.kind]
  const check = play.checks[step.check]
  const known = play.signal
  let middle = known / 2
  if (step.kind === 'check') {
    // the end of the range is where the arrow points, so that is always in the window
    const range = check.to - check.from
    middle = range > count * 0.7 ? check.to - count * 0.3 : (check.from + check.to) / 2
  }
  if (step.kind === 'plan') middle = play.entry.i + count * 0.08
  if (step.kind === 'run') middle = wide ? place.n - count / 2 : play.exit.i - count * 0.12
  if (step.kind === 'end') middle = wide ? place.n - count / 2 : Math.max((play.entry.i + play.exit.i) / 2, play.exit.i - count / 2 + 3)
  if (!wide && step.kind === 'market') middle = known - count / 2 + 2
  const half = count / 2
  const last = step.kind === 'market' || step.kind === 'check' ? known + (wide ? 3 : 2.5) : step.kind === 'plan' ? known + count * 0.45 : place.n
  let a = middle - half
  let b = middle + half
  if (b > last) { a -= b - last; b = last }
  if (a < -1) { b = Math.min(last, b - 1 - a); a = -1 }
  const until = after ? place.n - 1 : known
  const seen = play.candles.slice(Math.max(0, Math.floor(a)), Math.min(until, Math.ceil(b)) + 1)
  const ys = seen.flatMap((c) => [place.y(c[3]), place.y(c[2])])
  if (check) ys.push(place.y(check.price))
  if (step.kind !== 'market' && step.kind !== 'check') for (const p of [play.entry.price, play.stop, play.target]) if (p !== null) ys.push(Math.min(HEIGHT * 1.05, Math.max(0, place.y(p))))
  // when there is a small chart below, it stays in the picture
  if (place.below.some(Boolean) && !after) ys.push(-SUB_GAP - SUB)
  return { a, b, y0: Math.min(...ys), y1: Math.max(...ys) }
}

/** The window at a moment: it glides from the one of the step before to its own. During the run it travels along. */
export function frameAt(play: Play, place: Layout, line: Timeline, t: number, wide: boolean): Frame {
  const i = Math.max(0, line.steps.findIndex((s) => t < s.end))
  const step = t >= line.length ? line.steps[line.steps.length - 1] : line.steps[i]
  const now = rest(play, place, step, wide)
  const at = line.steps.indexOf(step)
  if (at === 0) return now
  const old = rest(play, place, line.steps[at - 1], wide)
  const k = smooth(clamp01((t - step.start) / ((step.end - step.start) * (step.kind === 'run' ? 0.75 : 0.3))))
  return { a: mix(old.a, now.a, k), b: mix(old.b, now.b, k), y0: mix(old.y0, now.y0, k), y1: mix(old.y1, now.y1, k) }
}

/* ------------------------------------------------------------------ the scouts and their arrows */

/** Where the arrow of a check ends: exactly at the price, just in front of the candle. */
export const pointOf = (play: Play, place: Layout, check: number): Point => {
  const c = play.checks[check]
  return [place.x(c.to), place.y(c.price), BODY / 2 + 0.06]
}

/** From above when there is air above, from below when the price lies under the candle. */
export function spotOf(play: Play, place: Layout, i: number, price: number): { spot: Point; above: boolean } {
  const near = play.candles.slice(Math.max(0, i - 3), i + 4)
  const top = Math.max(...near.map((c) => place.y(c[2])))
  const bottom = Math.min(...near.map((c) => place.y(c[3])))
  const y = place.y(price)
  const above = y > bottom - 0.05 || bottom - 2.1 < place.floor
  const side = i < 5 ? 1 : -1
  return above
    ? { spot: [place.x(i) + side * 1.2, Math.max(top + 0.95, y + 1.55), 1.35], above }
    : { spot: [place.x(i) + side * 1.2, Math.min(bottom - 1.1, y - 1.2), 1.35], above }
}

/** A tick stays above its candle; more than one on the same candle make a pile. */
export function tickOf(play: Play, place: Layout, check: number): Point {
  const { to } = play.checks[check]
  const pile = play.checks.slice(0, check).filter((c) => Math.abs(c.to - to) < 2).length
  return [place.x(to), place.y(play.candles[to][2]) + 0.36 + pile * 0.4, 0]
}

export type Scout = { role: Role; at: Point; /** 0..1 how hard it flies, for its tilt */ speed: number; /** -1..1 */ heading: number; busy: number }

/** Five in a loose arc, far back. During the introduction in the middle; after that above the old candles, out of the way. */
const home = (n: number, frame: Frame, first: boolean): Point => {
  const long = (frame.b - frame.a) * GAP
  const width = Math.min(long * (first ? 0.7 : 0.34), 7)
  // further back also means further to the right in the picture, because the camera stands on that side
  const x = frame.a * GAP - (first ? 0 : 1.9) + long * (first ? 0.5 : 0.2) + (n / 4 - 0.5) * width
  return [x, frame.y1 + (first ? 0.9 : 1.2) + Math.sin((n / 4) * Math.PI) * 0.35, first ? -0.4 : -1.8 - (n % 2) * 0.4]
}

function goal(role: Role, n: number, play: Play, place: Layout, step: Step, m: Moment, frame: Frame): { at: Point; busy: boolean } {
  if (step.kind === 'check' && play.checks[step.check].bot === role) {
    const c = play.checks[step.check]
    return { at: spotOf(play, place, c.to, c.price).spot, busy: true }
  }
  const edge = place.x(play.entry.i)
  const up = (p: number) => Math.min(HEIGHT * 1.05, Math.max(0, place.y(p)))
  if (step.kind === 'plan' || step.kind === 'run') {
    if (step.kind === 'plan' && role === 'commander') return { at: spotOf(play, place, play.entry.i - 1, play.entry.price).spot, busy: true }
    if (role === 'reflector' && play.stop !== null) return { at: [edge - 0.85, up(play.stop), 0.9], busy: true }
    if (role === 'maker' && play.target !== null) return { at: [edge - 0.85, up(play.target), 0.9], busy: true }
    if (step.kind === 'run' && role === 'tracker') {
      // it flies with the price, and stops where the trade stops
      const i = Math.min(play.exit.i, Math.max(play.signal, m.shown - 1))
      const j = Math.floor(i)
      const next = play.candles[Math.min(place.n - 1, j + 1)]
      const y = mix(place.y(play.candles[j][2]), place.y(next[2]), i - j)
      return { at: [place.x(i) - 0.5, y + 1.25, 1.1], busy: true }
    }
  }
  if (step.kind === 'end') {
    const [x, y] = [place.x(play.exit.i), up(play.exit.price)]
    if (role === 'tracker') return { at: spotOf(play, place, play.exit.i, play.exit.price).spot, busy: true }
    // the others hang back in a row, on the side of what has been, where there is always picture left
    return { at: [x - 3.1 - n * 1.15, Math.max(y, frame.y1 - 1.5) + 1.7 + (n % 2) * 0.35, -1.4], busy: false }
  }
  return { at: home(n, frame, step.kind === 'market'), busy: false }
}

/**
 * All five at a moment. Nothing is remembered: the same time always gives the same picture. `air` is the time they
 * breathe on; it goes on when the film is on pause.
 */
export function scoutsAt(play: Play, place: Layout, line: Timeline, m: Moment, frame: Frame, air = m.t): Scout[] {
  const step = line.steps[m.step]
  const before = line.steps[Math.max(0, m.step - 1)]
  const long = step.end - step.start
  return ROLES.map(({ key: role }, n) => {
    const to = goal(role, n, play, place, step, m, frame)
    // the subject leaves first, the others make room a little later
    const wait = to.busy ? 0 : 0.03 + n * 0.012
    const k = clamp01(((m.t - step.start) / long - wait) / 0.2)
    // at the very start they come in from the dark
    const from = m.step === 0 ? { at: [to.at[0] + (n - 2) * 2.4, to.at[1] + 5 + (n % 2) * 1.5, -6] as Point, busy: false } : goal(role, n, play, place, before, { ...m, shown: Math.min(m.shown, before.kind === 'run' ? place.n : m.shown) }, frame)
    const e = smooth(k)
    const far = Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1])
    const hop = Math.sin(k * Math.PI) * Math.min(1.1, far * 0.12)
    // every scout breathes in its own rhythm
    const calm = 0.05 + 0.02 * n
    const sway = [Math.sin(air * (0.9 + n * 0.13) + n * 1.7) * calm, Math.sin(air * (1.35 + n * 0.17) + n * 2.3) * calm]
    return {
      role,
      at: [mix(from.at[0], to.at[0], e) + sway[0], mix(from.at[1], to.at[1], e) + hop + sway[1], mix(from.at[2], to.at[2], e) + hop * 0.5],
      speed: Math.sin(k * Math.PI) * Math.min(1, far / 4),
      heading: Math.max(-1, Math.min(1, (to.at[0] - from.at[0]) / 4)),
      busy: to.busy ? e : from.busy ? 1 - e : 0,
    }
  })
}

export type Arrow = { from: Role; to: Point; grow: number }
/** The arrows of this moment: one per subject, so there is never a doubt which candle is meant. */
export function arrowsAt(play: Play, place: Layout, line: Timeline, m: Moment): Arrow[] {
  const list: Arrow[] = play.checks.map((c, i) => ({ from: c.bot, to: pointOf(play, place, i), grow: m.checks[i].arrow * m.checks[i].active }))
  const step = line.steps[m.step]
  const k = (m.t - step.start) / (step.end - step.start)
  const front = BODY / 2 + 0.06
  list.push({ from: 'commander', to: [place.x(play.entry.i) - 0.02, place.y(play.entry.price), front], grow: step.kind === 'plan' ? smooth(clamp01((k - 0.12) / 0.16)) * (1 - smooth(clamp01((k - 0.9) / 0.1))) : 0 })
  list.push({ from: 'tracker', to: [place.x(play.exit.i), place.y(play.exit.price), front], grow: step.kind === 'end' ? smooth(clamp01((k - 0.12) / 0.16)) : 0 })
  return list
}

/* ------------------------------------------------------------------ words next to the picture */

/** Moves labels apart that would lie over each other, and keeps all of them between `min` and `max`. */
export function spread(ys: number[], gap: number, min: number, max: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((p, q) => p.y - q.y)
  for (let k = 0; k < order.length; k++) order[k].y = Math.max(order[k].y, k ? order[k - 1].y + gap : min)
  for (let k = order.length - 1; k >= 0; k--) order[k].y = Math.min(order[k].y, k === order.length - 1 ? max : order[k + 1].y - gap)
  const out = [...ys]
  for (const { y, i } of order) out[i] = y
  return out
}

/** The candle nearest to a point on the screen, from where all candles stand on it now. */
export function nearest(xs: ArrayLike<number>, count: number, x: number, reach: number): number | null {
  let best: number | null = null
  let far = reach
  for (let i = 0; i < count; i++) {
    const d = Math.abs(xs[i] - x)
    if (d < far) { far = d; best = i }
  }
  return best
}

/** Three to six round numbers between two prices. */
export function roundLevels(low: number, high: number): number[] {
  const rough = (high - low) / 4
  const ten = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((f) => f * ten).find((s) => s >= rough)!
  const list: number[] = []
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) list.push(Number(v.toPrecision(12)))
  return list
}

/** The candles to choose from in "Doe het zelf". The right one lies at another place every time, so its place tells nothing. */
export function quizWindow(play: Play): { a: number; b: number } {
  const luck = [...play.key, ...play.outcome].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7)
  const count = Math.min(34, play.candles.length)
  const after = 6 + (luck % 15)
  const b = Math.min(play.candles.length, Math.max(count, play.signal + 1 + after))
  return { a: Math.max(0, Math.min(b - count, play.signal - 3)), b }
}

/** How far a step reaches below and above its candles: the scout at work and the pile of ticks must stay in the picture. */
export function reachOf(play: Play, place: Layout, step: Step, frame: Frame): { low: number; high: number; under: boolean } {
  const plain = { low: frame.y0, high: frame.y1 + 1.95, under: true }
  if (step.kind !== 'check') return plain
  const c = play.checks[step.check]
  const { spot, above } = spotOf(play, place, c.to, c.price)
  const ticks = Math.max(...play.checks.slice(0, step.check + 1).map((_, i) => tickOf(play, place, i)[1]))
  // the point of the arrow counts too: a stop can lie far under the candles
  const point = Math.max(place.floor, place.y(c.price)) - 0.45
  return {
    low: Math.min(frame.y0, point, above ? point : spot[1] - 0.55),
    high: Math.max(plain.high, ticks + 0.5, above ? spot[1] + 0.7 : 0),
    under: !above || point < frame.y0 + (frame.y1 - frame.y0) * 0.3,
  }
}
