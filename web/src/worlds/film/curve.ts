export const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => t * t * (3 - 2 * t)
/** 0 below a, 1 above b, eased in between. */
export const ramp = (a: number, b: number, t: number) => smooth(clamp01((t - a) / (b - a)))
/** Up between a and b, down between c and d. */
export const hill = (a: number, b: number, c: number, d: number, t: number) => ramp(a, b, t) * (1 - ramp(c, d, t))

/**
 * A smooth curve through marks without overshoot (monotone cubic, Fritsch-Carlson). The camera never stops dead or
 * kicks at a mark, and it settles wherever a channel turns around.
 */
export function curve(xs: number[], ys: number[]): (x: number) => number {
  const slope = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]))
  const tangent = ys.map((_, i) => {
    if (i === 0 || i === ys.length - 1) return 0
    const a = slope[i - 1]
    const b = slope[i]
    if (a * b <= 0) return 0
    const ha = xs[i] - xs[i - 1]
    const hb = xs[i + 1] - xs[i]
    const wa = 2 * hb + ha
    const wb = hb + 2 * ha
    return (wa + wb) / (wa / a + wb / b)
  })
  return (x) => {
    let i = 0
    while (i < xs.length - 2 && x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const t = clamp01((x - xs[i]) / h)
    const t2 = t * t
    const t3 = t2 * t
    return ys[i] * (2 * t3 - 3 * t2 + 1) + tangent[i] * h * (t3 - 2 * t2 + t)
      + ys[i + 1] * (3 * t2 - 2 * t3) + tangent[i + 1] * h * (t3 - t2)
  }
}

/** One curve per column: marks are rows of [x, ...channels]. */
export function channels(marks: number[][]): (x: number) => number[] {
  const xs = marks.map((m) => m[0])
  const list = marks[0].slice(1).map((_, c) => curve(xs, marks.map((m) => m[c + 1])))
  return (x) => list.map((f) => f(x))
}
