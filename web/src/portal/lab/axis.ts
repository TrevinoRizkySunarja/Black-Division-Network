/** Round values between min and max, at most about `count` of them. */
export function ticks(min: number, max: number, count: number): number[] {
  const span = max - min
  if (!(span > 0)) return [min]
  const raw = span / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw
  const out: number[] = []
  for (let n = Math.ceil(min / step); n * step <= max; n++) out.push(n * step)
  return out
}

/** Index of the last value that is not after `at`; the list is in order of time. */
export function indexAt(times: number[], at: number): number {
  let low = 0
  let high = times.length - 1
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (times[mid] <= at) low = mid
    else high = mid - 1
  }
  return low
}

const JUMP: Record<string, (i: number, last: number) => number> = {
  ArrowLeft: (i) => i - 1, ArrowRight: (i) => i + 1, ArrowDown: (i) => i - 1, ArrowUp: (i) => i + 1,
  PageDown: (i) => i - 10, PageUp: (i) => i + 10, Home: () => 0, End: (_, last) => last,
}
/** Where a key takes the reader of a chart, or null when the key means nothing here. */
export function step(key: string, from: number, last: number): number | null {
  const jump = Object.hasOwn(JUMP, key) ? JUMP[key] : null
  return jump ? Math.min(last, Math.max(0, jump(from, last))) : null
}
