import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Pattern } from '../types'

const W = 320
const H = 180
const PAD = 12
const n = new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function useShape({ rows, mark }: Pick<Pattern, 'rows' | 'mark'>) {
  const min = Math.min(...rows.map((r) => r[2]))
  const max = Math.max(...rows.map((r) => r[1]))
  const step = (W - PAD * 2) / rows.length
  const y = (v: number) => PAD + (1 - (v - min) / (max - min || 1)) * (H - PAD * 2)
  const candles = rows.map(([open, high, low, close], i) => {
    const x = PAD + (i + 0.5) * step
    const [top, bottom] = [y(Math.max(open, close)), y(Math.min(open, close))]
    return { x, high: y(high), low: y(low), top, height: Math.max(1.5, bottom - top), up: close >= open, marked: i >= mark[0] && i <= mark[1] }
  })
  return { step, candles }
}

function Drawing({ step, candles, mark, at }: ReturnType<typeof useShape> & { mark: Pattern['mark']; at?: number | null }) {
  const width = Math.min(16, step * 0.62)
  return (
    <>
      <rect className="mark" x={PAD + mark[0] * step} y={1} width={(mark[1] - mark[0] + 1) * step} height={H - 2} rx={4} />
      {at != null && <line className="cross" x1={candles[at].x} x2={candles[at].x} y1={0} y2={H} />}
      {candles.map((c, i) => (
        <g key={i} className={c.up ? 'up' : 'down'} data-marked={c.marked || undefined}>
          <line x1={c.x} x2={c.x} y1={c.high} y2={c.low} />
          <rect x={c.x - width / 2} y={c.top} width={width} height={c.height} rx={1} />
        </g>
      ))}
    </>
  )
}

/** The pattern as a picture next to its name; the words say what it is. */
export function PatternThumb(p: Pick<Pattern, 'rows' | 'mark'>) {
  return <svg viewBox={`0 0 ${W} ${H}`} className="tr-pattern" aria-hidden="true"><Drawing {...useShape(p)} mark={p.mark} /></svg>
}

/** The same drawing, large, and to be read candle by candle: with a pointer, a finger or the arrow keys. */
export function PatternChart({ pattern: p }: { pattern: Pattern }) {
  const shape = useShape(p)
  const [at, setAt] = useState<number | null>(null)
  const last = p.rows.length - 1
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    if (box.width > 0) setAt(Math.min(last, Math.max(0, Math.floor((((e.clientX - box.left) / box.width) * W - PAD) / shape.step))))
  }
  const key = (e: KeyboardEvent) => {
    const from = at ?? p.mark[1]
    const next = { ArrowLeft: from - 1, ArrowDown: from - 1, ArrowRight: from + 1, ArrowUp: from + 1, Home: 0, End: last }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setAt(Math.min(last, Math.max(0, next)))
  }
  const shown = at ?? p.mark[1]
  const [open, high, low, close] = p.rows[shown]
  const inside = shown >= p.mark[0] && shown <= p.mark[1]
  const words = `Candle ${shown + 1} van ${p.rows.length}${inside ? ', hoort bij het patroon' : ''}: open ${n.format(open)}, hoogste ${n.format(high)}, laagste ${n.format(low)}, slot ${n.format(close)}, ${close > open ? 'omhoog' : close < open ? 'omlaag' : 'gelijk'}`
  return (
    <figure className="grid gap-3">
      <svg
        viewBox={`0 0 ${W} ${H}`} className="tr-pattern" data-large tabIndex={0} role="slider" aria-label={`Getekend voorbeeld van ${p.name}`}
        aria-valuemin={1} aria-valuemax={p.rows.length} aria-valuenow={shown + 1} aria-valuetext={words}
        onKeyDown={key} onPointerDown={point} onPointerMove={point} onPointerLeave={() => setAt(null)}
      >
        <Drawing {...shape} mark={p.mark} at={at} />
      </svg>
      <p aria-hidden="true" className="tr-readout">
        <span>Candle {shown + 1}</span><span>open <b>{n.format(open)}</b></span><span>hoogste <b>{n.format(high)}</b></span><span>laagste <b>{n.format(low)}</b></span><span>slot <b>{n.format(close)}</b></span>
      </p>
      <figcaption className="tr-help">
        <span className="tr-legend"><i data-up />omhoog (in boeken groen of wit)</span>
        <span className="tr-legend"><i />omlaag (rood of zwart)</span>
        <span className="tr-legend"><i data-mark />het patroon</span>
        <span className="block">Getekend om het patroon te laten zien. Dit zijn geen echte koersen.</span>
      </figcaption>
    </figure>
  )
}
