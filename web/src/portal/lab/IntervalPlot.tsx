import { useWidth } from '../charts/useWidth'
import { change2 } from './lab'

/** The average trade as a point and its 90% range as a bar, against zero. The text next to it says the same. */
export function IntervalPlot({ mean, interval: [low, high] }: { mean: number; interval: [number, number] }) {
  const [box, W] = useWidth(520)
  const side = 34
  const from = Math.min(0, low)
  const to = Math.max(0, high)
  const x = (v: number) => side + ((v - from) / (to - from || 1)) * (W - side * 2)
  const near = Math.abs(x(low) - x(high)) < 110
  return (
    <div ref={box}>
      <svg viewBox={`0 0 ${W} 92`} role="img" aria-label={`Gemiddelde trade ${change2(mean)}, bereik van ${change2(low)} tot ${change2(high)}, tegenover nul.`} className="block h-auto w-full">
        <line x1={side} x2={W - side} y1="46" y2="46" stroke="var(--bd-line-strong)" />
        <line x1={x(0)} x2={x(0)} y1="22" y2="66" stroke="var(--bd-text)" strokeWidth="1.5" />
        <text x={x(0)} y="14" textAnchor="middle" className="lb-end">nul</text>
        <rect x={x(low)} y="41" width={Math.max(2, x(high) - x(low))} height="10" rx="4" fill="var(--bd-chart-blue)" opacity="0.55" />
        <circle cx={x(mean)} cy="46" r="6" fill="var(--bd-chart-blue)" stroke="var(--bd-panel)" strokeWidth="2" />
        <text x={x(low)} y="82" textAnchor={near ? 'end' : 'middle'} className="lb-tick">{change2(low)}</text>
        <text x={x(high)} y="82" textAnchor={near ? 'start' : 'middle'} className="lb-tick">{change2(high)}</text>
      </svg>
    </div>
  )
}
