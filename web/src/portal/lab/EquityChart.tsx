import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useWidth } from '../charts/useWidth'
import type { LabResult } from '../types'
import { indexAt, step, ticks } from './axis'
import { change, day, shortDay, toMs } from './lab'

const H = 260
const PAD = { top: 14, right: 84, bottom: 26, left: 52 }

/** What one euro became with the rule, next to buying at the start and doing nothing. Both start at zero change. */
export function EquityChart({ points, name = 'regel', label = 'Verloop van de regel naast kopen en vasthouden' }: { points: LabResult['equity']; name?: string; label?: string }) {
  const [box, W] = useWidth(960)
  const [picked, setPicked] = useState<number | null>(null)
  if (points.length < 2) return <p className="text-sm text-muted">{name === 'regel' ? 'Bij deze uitslag is geen verloop bewaard.' : 'Er is nog geen verloop. Dat begint na de eerste candles.'}</p>

  const times = points.map((p) => toMs(p[0]))
  const last = points.length - 1
  const all = points.flatMap((p) => [p[1] - 1, p[2] - 1])
  let min = Math.min(0, ...all)
  let max = Math.max(0, ...all)
  const room = (max - min || 0.01) * 0.06
  min -= room
  max += room

  const x = (i: number) => PAD.left + ((times[i] - times[0]) / (times[last] - times[0] || 1)) * (W - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom)
  const line = (n: 1 | 2) => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[n] - 1).toFixed(1)}`).join('')

  const at = picked ?? last
  const [ts, rule, hold] = points[at]
  const sentence = `${day(ts)}: ${name} ${change(rule - 1)}, vasthouden ${change(hold - 1)}`

  // The two names at the end never sit on top of each other.
  let [a, b] = [y(points[last][1] - 1), y(points[last][2] - 1)]
  const gap = 15 - Math.abs(a - b)
  if (gap > 0) [a, b] = a <= b ? [a - gap / 2, b + gap / 2] : [a + gap / 2, b - gap / 2]

  const point = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const part = (((e.clientX - box.left) / box.width) * W - PAD.left) / (W - PAD.left - PAD.right)
    setPicked(indexAt(times, times[0] + Math.min(1, Math.max(0, part)) * (times[last] - times[0])))
  }
  const onKey = (e: KeyboardEvent) => {
    const next = step(e.key, at, last)
    if (next === null) return
    e.preventDefault()
    setPicked(next)
  }

  return (
    <div ref={box}>
      <div className="lb-read mb-3">
        <p>{day(ts)}</p>
        <dl>
          <div><dt><i style={{ borderTop: '2px solid var(--bd-chart-blue)' }} />{name}</dt><dd>{change(rule - 1)}</dd></div>
          <div><dt><i style={{ borderTop: '2px dashed var(--bd-muted)' }} />vasthouden</dt><dd>{change(hold - 1)}</dd></div>
        </dl>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`} role="slider" tabIndex={0} aria-label={`${label}. Pijltjestoetsen lopen door de tijd`}
        aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={at + 1} aria-valuetext={sentence}
        className="block h-auto w-full touch-pan-y" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setPicked(null)} onKeyDown={onKey}
      >
        <g aria-hidden="true">
          {ticks(min, max, 4).map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke={Math.abs(v) < 1e-9 ? 'var(--bd-line-control)' : 'var(--bd-line)'} />
              <text x={PAD.left - 8} y={y(v)} textAnchor="end" dominantBaseline="central" className="lb-tick">{change(v)}</text>
            </g>
          ))}
          <text x={PAD.left} y={H - 6} className="lb-tick">{shortDay(points[0][0])}</text>
          <text x={W - PAD.right} y={H - 6} textAnchor="end" className="lb-tick">{shortDay(points[last][0])}</text>
          <path d={line(2)} fill="none" stroke="var(--bd-muted)" strokeWidth="1.5" strokeDasharray="5 4" strokeLinejoin="round" />
          <path d={line(1)} fill="none" stroke="var(--bd-chart-blue)" strokeWidth="2" strokeLinejoin="round" />
          <text x={W - PAD.right + 8} y={a} dominantBaseline="central" className="lb-end">{name}</text>
          <text x={W - PAD.right + 8} y={b} dominantBaseline="central" className="lb-end">vasthouden</text>
          {picked !== null && <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--bd-muted)" strokeDasharray="2 3" />}
          <circle cx={x(at)} cy={y(hold - 1)} r="4" fill="var(--bd-muted)" stroke="var(--bd-panel)" strokeWidth="2" />
          <circle cx={x(at)} cy={y(rule - 1)} r="4.5" fill="var(--bd-chart-blue)" stroke="var(--bd-panel)" strokeWidth="2" />
        </g>
      </svg>
    </div>
  )
}
