import { useWidth } from './useWidth'

export type DayStat = { date: string; chats: number; answered: number; handed_off: number; contact_forms: number }

const H = 220
const PAD = { top: 10, right: 8, bottom: 22, left: 28 }
const PLOT_H = H - PAD.top - PAD.bottom

const COLORS = { answered: 'var(--bd-soft)', handed_off: 'var(--bd-warn)', contact_forms: 'var(--bd-chart-blue)' }

const dayLabel = (date: string) => `${date.slice(8, 10)}-${date.slice(5, 7)}`

/**
 * 14 stacked columns (answered + handed off); contact forms are a marker on the same count axis.
 * Single axis, thin marks, 2px surface gap between segments. A hidden table carries the exact numbers.
 */
export function StackedColumns({ days }: { days: DayStat[] }) {
  const [box, W] = useWidth(560)
  const PLOT_W = W - PAD.left - PAD.right
  const max = Math.max(4, ...days.map((d) => Math.max(d.answered + d.handed_off, d.contact_forms)))
  const y = (v: number) => PAD.top + PLOT_H - (v / max) * PLOT_H
  const band = PLOT_W / Math.max(days.length, 1)
  const barW = Math.min(22, band * 0.6)
  const total = days.reduce((s, d) => ({ a: s.a + d.answered, h: s.h + d.handed_off, c: s.c + d.contact_forms }), { a: 0, h: 0, c: 0 })
  const summary = `Gesprekken per dag, afgelopen ${days.length} dagen: ${total.a} beantwoord, ${total.h} overgedragen, ${total.c} contactformulieren.`
  const ticks = [0, Math.round(max / 2), max]

  return (
    <div ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="block h-auto w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--bd-line)" strokeWidth="1" strokeDasharray={t === 0 ? undefined : '2 4'} />
            <text x={PAD.left - 6} y={y(t)} textAnchor="end" dominantBaseline="central" fill="var(--bd-muted)" fontSize="11" className="font-mono">{t}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = PAD.left + i * band + (band - barW) / 2
          const hAnswered = (d.answered / max) * PLOT_H
          const hHanded = (d.handed_off / max) * PLOT_H
          return (
            <g key={d.date} data-testid="day-column">
              <title>{`${dayLabel(d.date)}: ${d.answered} beantwoord, ${d.handed_off} overgedragen, ${d.contact_forms} formulieren`}</title>
              {d.answered > 0 && (
                <rect x={x} y={y(0) - hAnswered} width={barW} height={hAnswered} rx="2" fill={COLORS.answered} stroke="var(--bd-panel)" strokeWidth="1" />
              )}
              {d.handed_off > 0 && (
                <rect x={x} y={y(0) - hAnswered - hHanded} width={barW} height={hHanded} rx="2" fill={COLORS.handed_off} stroke="var(--bd-panel)" strokeWidth="1" />
              )}
              {d.contact_forms > 0 && (
                <circle cx={x + barW / 2} cy={y(d.contact_forms)} r="4" fill={COLORS.contact_forms} stroke="var(--bd-panel)" strokeWidth="2" />
              )}
              {(i === 0 || i === days.length - 1 || i === Math.floor(days.length / 2)) && (
                <text x={x + barW / 2} y={H - 6} textAnchor="middle" fill="var(--bd-muted)" fontSize="11" className="font-mono">{dayLabel(d.date)}</text>
              )}
            </g>
          )
        })}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-muted">
        <Legend color={COLORS.answered} label="Beantwoord" />
        <Legend color={COLORS.handed_off} label="Overgedragen" />
        <Legend color={COLORS.contact_forms} label="Contactformulieren" round />
      </ul>
      <div className="sr-only">
        <table aria-label="Gesprekken per dag">
          <thead>
            <tr><th>Datum</th><th>Gesprekken</th><th>Beantwoord</th><th>Overgedragen</th><th>Contactformulieren</th></tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}><td>{d.date}</td><td>{d.chats}</td><td>{d.answered}</td><td>{d.handed_off}</td><td>{d.contact_forms}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Legend({ color, label, round }: { color: string; label: string; round?: boolean }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className={`inline-block size-2.5 ${round ? 'rounded-full' : 'rounded-[2px]'}`} style={{ background: color }} />
      {label}
    </li>
  )
}
