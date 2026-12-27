import { useId } from 'react'
import { LINES, TINT } from '../core/colours'
import { drawingOf, scoutPoint, type Box } from '../core/drawing'
import { BODY, GAP, HEIGHT, arrowsAt, roundLevels, tickOf } from '../core/layout'
import type { Moment, Timeline } from '../core/timeline'
import type { Play } from '../core/types'

type Props = { play: Play; line: Timeline; moment: Moment; box: Box; hover: number | null; quiz: boolean }

/**
 * The stage as a drawing: every step, arrow, tick and level of the 3D version, standing still. This is the full version
 * for who has motion off or no WebGL, so nothing is left out of it.
 */
export function DrawnChart({ play, line, moment: m, box, hover, quiz }: Props) {
  const id = useId()
  const d = drawingOf(play, line, m, box, quiz)
  const { x, y, place, unit } = d
  const step = line.steps[m.step]
  const shown = quiz ? place.n : Math.round(m.shown)
  const check = !quiz && step.kind === 'check' ? play.checks[step.check] : null
  const bodyW = Math.max(2.5, BODY * (x(1) - x(0)))
  const arrows = quiz ? [] : arrowsAt(play, place, line, m).filter((a) => a.grow > 0.5)
  const clampY = (p: number) => Math.min(HEIGHT * 1.05, Math.max(-0.4, place.y(p)))
  const planes = quiz || m.entry < 0.5 ? [] : ([['entry', play.entry.price, 'var(--cs-bone)'], ['stop', play.stop, 'var(--cs-down)'], ['target', play.target, 'var(--cs-up)']] as const).filter(([, p]) => p !== null)
  const lowest = y(Math.min(...play.candles.slice(Math.max(0, d.first), Math.min(shown, d.last + 1)).map((c) => place.y(c[3]))))
  // the water starts under the candles and under the levels, or mirrored candles would stand between them
  const base = Math.max(lowest + 26, ...planes.map(([, p]) => y(clampY(p!)) + 18))
  const entryX = x(place.x(play.entry.i) - GAP / 2)

  const candles = play.candles.slice(0, shown).map(([, o, h, l, c], i) => {
    if (i < d.first || i > d.last + 1) return null
    const up = c >= o
    const cx = x(place.x(i))
    const top = y(place.y(Math.max(o, c)))
    const tall = Math.max(2, y(place.y(Math.min(o, c))) - top)
    const inCheck = check && i >= check.from && i <= check.to
    const dim = hover === i ? 1 : check ? (inCheck ? 1 : 0.62) : m.exit >= 1 && !quiz ? (i > play.exit.i ? 0.28 : i >= play.entry.i ? 1 : 0.6) : 0.95
    return (
      <g key={i} opacity={dim} data-candle={i}>
        <path d={`M${cx} ${y(place.y(h))}V${y(place.y(l))}`} stroke={`var(--cs-${up ? 'up' : 'down'})`} strokeWidth={Math.max(1, bodyW * 0.12)} />
        <rect x={cx - bodyW / 2} y={top} width={bodyW} height={tall} rx={Math.min(3, bodyW / 5)} fill={`url(#${id}${up ? 'u' : 'd'})`} stroke={`var(--cs-${up ? 'up' : 'down'})`} strokeWidth={hover === i ? 2 : 0.8} />
      </g>
    )
  })

  return (
    <svg className="cs-drawn" width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`} aria-hidden="true">
      <defs>
        {(['u', 'd'] as const).map((k) => (
          <linearGradient key={k} id={id + k} x1="0" x2="1">
            <stop offset="0" stopColor={`var(--cs-${k === 'u' ? 'up' : 'down'})`} stopOpacity="0.5" />
            <stop offset="0.42" stopColor={`var(--cs-${k === 'u' ? 'up' : 'down'})`} />
            <stop offset="0.55" stopColor={`var(--cs-${k === 'u' ? 'up' : 'down'})`} stopOpacity="0.8" />
            <stop offset="1" stopColor={`var(--cs-${k === 'u' ? 'up' : 'down'})`} stopOpacity="0.36" />
          </linearGradient>
        ))}
        <linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.4" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <mask id={`${id}m`}><rect x="0" y={base} width={box.w} height={box.h - base} fill={`url(#${id}f)`} /></mask>
      </defs>

      {roundLevels(place.low, place.high).map((p) => <path key={p} d={`M0 ${y(place.y(p))}H${box.w}`} stroke="var(--cs-bone)" strokeOpacity="0.1" />)}

      {planes.map(([key, p, colour]) => {
        const level = y(clampY(p!))
        const from = y(clampY(play.entry.price))
        return (
          <g key={key}>
            {key !== 'entry' && <rect x={entryX} y={Math.min(level, from)} width={Math.max(0, box.w - entryX)} height={Math.abs(level - from)} fill={colour} opacity="0.12" />}
            <path d={`M${entryX} ${level}H${box.w}`} stroke={colour} strokeWidth="2" />
          </g>
        )
      })}

      {check && check.to > check.from && (
        <path d={`M${x(place.x(check.from) - GAP / 2)} ${y(place.y(check.price))}H${x(place.x(check.to) + GAP / 2)}`} stroke={TINT[check.bot]} strokeWidth="2" strokeDasharray="6 5" />
      )}

      <g id={`${id}c`}>{candles}</g>
      <g mask={`url(#${id}m)`}><use href={`#${id}c`} transform={`matrix(1 0 0 -1 0 ${base * 2})`} /></g>

      {play.lines.map((l, k) => <path key={l.name} d={path(l.values.slice(0, shown), (i) => x(place.x(i)), (v) => y(place.lineY(k)(v)))} fill="none" stroke={LINES[k % LINES.length]} strokeWidth="2.25" strokeLinejoin="round" />)}

      {!quiz && play.checks.map((c, i) => {
        if (m.checks[i].tick < 0.5 || m.entry > 0.5) return null
        const [tx, ty] = tickOf(play, place, i)
        const s = Math.max(9, Math.min(13, unit * 0.28))
        // piles are measured in pixels here, or small windows would press them together
        const pile = play.checks.slice(0, i).filter((o) => Math.abs(o.to - c.to) < 2).length
        const at = y(ty - pile * 0.4) - 4 - pile * (s * 1.75)
        return (
          <g key={c.text} transform={`translate(${x(tx)} ${at})`}>
            <circle r={s * 0.78} fill="var(--cs-up)" />
            <path d={`M${-s * 0.36} 0L${-s * 0.08} ${s * 0.3}L${s * 0.4} ${-s * 0.3}`} fill="none" stroke="#0b0b0a" strokeWidth={s * 0.2} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )
      })}

      {arrows.map((a) => {
        const from = scoutPoint(play, d, line, m)
        const to: [number, number] = [x(a.to[0]), y(a.to[1])]
        const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
        const len = Math.hypot(dx, dy) || 1
        const [ux, uy] = [dx / len, dy / len]
        const neck = [to[0] - ux * 15, to[1] - uy * 15]
        return (
          <g key={a.from} fill={TINT[a.from]} stroke={TINT[a.from]}>
            <path d={`M${from[0] + ux * 17} ${from[1] + uy * 17}L${neck[0]} ${neck[1]}`} strokeWidth="4" strokeLinecap="round" />
            <path d={`M${to[0]} ${to[1]}L${neck[0] - uy * 8} ${neck[1] + ux * 8}L${neck[0] + uy * 8} ${neck[1] - ux * 8}Z`} stroke="none" />
            <circle cx={to[0]} cy={to[1]} r="11" fill="none" strokeWidth="1.5" strokeOpacity="0.7" />
            <DrawnScout x={from[0]} y={from[1]} role={a.from} />
          </g>
        )
      })}
    </svg>
  )
}

function DrawnScout({ x, y, role }: { x: number; y: number; role: keyof typeof TINT }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="none">
      <path d="M-19 -5H19" stroke="#8d928e" strokeWidth="2" />
      <ellipse cx="-19" cy="-6" rx="8" ry="2.5" fill={TINT[role]} fillOpacity="0.35" stroke="#8d928e" strokeWidth="1.2" />
      <ellipse cx="19" cy="-6" rx="8" ry="2.5" fill={TINT[role]} fillOpacity="0.35" stroke="#8d928e" strokeWidth="1.2" />
      <ellipse rx="12.5" ry="10.5" fill="#1b1f1e" stroke="#8d928e" strokeWidth="1.2" />
      <circle r="5" fill={TINT[role]} />
      <circle r="1.8" cx="-1.4" cy="-1.5" fill="#fff" fillOpacity="0.85" />
    </g>
  )
}

function path(values: (number | null)[], x: (i: number) => number, y: (v: number) => number) {
  let d = ''
  let pen = false
  values.forEach((v, i) => {
    if (v === null) { pen = false; return }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`
    pen = true
  })
  return d
}

