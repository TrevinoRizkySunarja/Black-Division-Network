import { GAP, frameAt, layoutOf, quizWindow, spotOf, type Layout } from './layout'
import type { Moment, Timeline } from './timeline'
import type { Play } from './types'

export type Box = { w: number; h: number }
export type Drawing = { x: (x: number) => number; y: (y: number) => number; unit: number; place: Layout; first: number; last: number; wide: boolean }

/** The same window on the same stage as the 3D version, flat. */
export function drawingOf(play: Play, line: Timeline, m: Moment, { w, h }: Box, quiz: boolean): Drawing {
  const place = layoutOf(play)
  const wide = w > h * 0.95
  const f = quiz
    ? { a: quizWindow(play).a - 1, b: quizWindow(play).b, y0: 0, y1: place.y(place.high) }
    : frameAt(play, place, line, line.steps[m.step].end - 1e-6, wide)
  const y0 = f.y0 - 0.5
  const y1 = f.y1 + (quiz ? 0.6 : 2.7)
  const sx = w / ((f.b - f.a) * GAP + 0.3)
  // candles may be drawn narrower than the prices are high, but never so much that they become needles
  const sy = Math.min((h * 0.86) / (y1 - y0), sx * 1.7)
  const top = (h * 0.86 - (y1 - y0) * sy) / 2
  return { x: (x) => (x - f.a * GAP + 0.15) * sx, y: (y) => top + (y1 - y) * sy, unit: Math.min(sx, sy), place, first: Math.floor(f.a), last: Math.ceil(f.b), wide }
}

/** Where the scout of this step stands in the drawing. */
export function scoutPoint(play: Play, d: Drawing, line: Timeline, m: Moment): [number, number] {
  const step = line.steps[m.step]
  const [i, price] = step.kind === 'check' ? [play.checks[step.check].to, play.checks[step.check].price] : step.kind === 'plan' ? [play.entry.i, play.entry.price] : [play.exit.i, play.exit.price]
  const { spot, above } = spotOf(play, d.place, i, price)
  const pile = above && step.kind === 'check' ? play.checks.slice(0, step.check + 1).filter((c) => Math.abs(c.to - i) < 2).length : 0
  // next to the pile of ticks, never on it
  const sx = Math.min(d.x(spot[0]), d.x(d.place.x(i)) - 54)
  return [Math.max(26, sx), d.y(spot[1]) - (pile > 2 ? 8 : 0)]
}
