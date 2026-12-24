import { useWidth } from './useWidth'

export type LinePoint = { at: string; value: number }

type Props = {
  label: string
  points: LinePoint[]
  format?: (value: number) => string
  /** Optional reference value, drawn as a dashed line (e.g. the starting equity). */
  baseline?: number
  empty?: string
}

const H = 220
const PAD = { top: 12, right: 10, bottom: 26, left: 80 }
const PLOT_H = H - PAD.top - PAD.bottom

const timeLabel = new Intl.DateTimeFormat('nl-NL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' })

/**
 * A single-series line over time (equity curve). X is real time, so gaps in the data stay visible.
 * Thin line in the signal colour, faint area, dashed baseline; the aria-label carries the summary.
 */
export function LineChart({ label, points, format = String, baseline, empty = 'Nog geen data.' }: Props) {
  const [box, W] = useWidth(640)
  const PLOT_W = W - PAD.left - PAD.right
  if (points.length === 0) return <p className="text-sm text-muted">{empty}</p>

  const values = points.map((p) => p.value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  let min = baseline === undefined ? low : Math.min(low, baseline)
  let max = baseline === undefined ? high : Math.max(high, baseline)
  if (min === max) {
    const pad = Math.abs(min) * 0.01 || 1
    min -= pad
    max += pad
  }

  const times = points.map((p) => Date.parse(p.at))
  const t0 = times[0]
  const span = times[times.length - 1] - t0
  const x = (i: number) => PAD.left + (span > 0 ? ((times[i] - t0) / span) * PLOT_W : PLOT_W / 2)
  const y = (v: number) => PAD.top + PLOT_H - ((v - min) / (max - min)) * PLOT_H

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${y(min).toFixed(1)} L${x(0).toFixed(1)} ${y(min).toFixed(1)} Z`
  const first = values[0]
  const last = values[values.length - 1]
  const summary = `${label}: van ${format(first)} naar ${format(last)}, laagste ${format(low)}, hoogste ${format(high)}.`

  return (
    <div ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="block h-auto w-full">
        {(high === low ? [high] : [high, low]).map((v, i) => (
          <g key={i}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--bd-line)" strokeWidth="1" strokeDasharray="2 4" />
            <text x={PAD.left - 8} y={y(v)} textAnchor="end" dominantBaseline="central" fill="var(--bd-muted)" fontSize="11" className="font-mono">{format(v)}</text>
          </g>
        ))}
        {baseline !== undefined && (
          <g data-testid="baseline">
            <line x1={PAD.left} x2={W - PAD.right} y1={y(baseline)} y2={y(baseline)} stroke="var(--bd-muted)" strokeWidth="1" strokeDasharray="6 4" opacity="0.7" />
            <text x={W - PAD.right} y={y(baseline) - 5} textAnchor="end" fill="var(--bd-muted)" fontSize="11" className="font-mono">start</text>
          </g>
        )}
        <g className="pt-draw">
          {points.length > 1 && <path d={area} fill="var(--bd-signal)" opacity="0.07" />}
          <path data-testid="line" d={line} fill="none" stroke="var(--bd-signal)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(points.length - 1)} cy={y(last)} r="3.5" fill="var(--bd-signal)" stroke="var(--bd-panel)" strokeWidth="2" />
        </g>
        <text x={PAD.left} y={H - 6} fill="var(--bd-muted)" fontSize="11" className="font-mono">{timeLabel.format(times[0])}</text>
        {points.length > 1 && (
          <text x={W - PAD.right} y={H - 6} textAnchor="end" fill="var(--bd-muted)" fontSize="11" className="font-mono">{timeLabel.format(times[times.length - 1])}</text>
        )}
      </svg>
    </div>
  )
}
