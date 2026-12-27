import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useWidth } from '../charts/useWidth'
import type { Candle, LabTrade, Timeframe } from '../types'
import { indexAt, step as stepTo, ticks } from './axis'
import { change2, day, moment, price as money, shortDay, toMs, type Currency } from './lab'

const H = 380
const PAD = { top: 26, bottom: 26 }
const AXIS = 62
const MAX_STEP = 20
/** Candles under this width cannot be told apart on a phone; there the chart scrolls instead of shrinking. */
const PHONE_STEP = 6

type Props = { candles: Candle[]; trades: LabTrade[]; timeframe: Timeframe; label: string; currency?: Currency }

const SIDE_COLOR = { long: 'var(--bd-chart-blue)', short: 'var(--bd-warn)' }

/**
 * Candles with the trades on them. It scrolls sideways where they do not fit, the prices on the right follow what is
 * in view, and pointing, tapping or the arrow keys read one candle at a time. Up is bright and down is dim, on
 * purpose without green and red: a rising price is not a gain here.
 */
export function CandleChart({ candles, trades, timeframe, label, currency = 'EUR' }: Props) {
  const price = (v: number) => money(v, currency)
  const [box, width] = useWidth(960)
  const scroller = useRef<HTMLDivElement>(null)
  const n = candles.length
  const plot = Math.max(1, width - AXIS)
  const fit = plot / Math.max(1, n)
  const [zoom, setZoom] = useState<number | null>(null)
  const size = Math.max(fit, zoom ?? (width < 640 ? PHONE_STEP : fit))
  const inner = Math.max(plot, n * size)

  const [left, setLeft] = useState<number | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const times = useMemo(() => candles.map((c) => toMs(c[0])), [candles])

  // Opens at the newest candle; a zoom keeps the middle of the picture where it was.
  const middle = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    el.scrollLeft = middle.current === null ? inner : middle.current * size - plot / 2
    setLeft(el.scrollLeft)
  }, [size, inner, plot])

  const at = left ?? Math.max(0, inner - plot)
  const first = Math.min(n - 1, Math.max(0, Math.floor(at / size)))
  const last = Math.min(n - 1, Math.ceil((at + plot) / size))

  const zoomTo = (next: number) => {
    middle.current = (at + plot / 2) / size
    setZoom(Math.min(MAX_STEP, Math.max(fit, next)))
  }
  const show = useCallback((index: number) => {
    setPicked(index)
    const el = scroller.current
    if (!el) return
    const x = (index + 0.5) * size
    if (x < el.scrollLeft + 40 || x > el.scrollLeft + plot - 40) el.scrollLeft = x - plot / 2
  }, [size, plot])

  const seen = candles.slice(first, last + 1)
  let min = Math.min(...seen.map((c) => c[3]))
  let max = Math.max(...seen.map((c) => c[2]))
  const room = (max - min || max * 0.01 || 1) * 0.08
  min -= room
  max += room
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom)
  const x = (i: number) => (i + 0.5) * size

  // Four paths for all candles: cheap enough to redraw while scrolling.
  const body = Math.max(1, size * 0.66)
  const paths = { up: '', down: '', upWick: '', downWick: '' }
  for (let i = Math.max(0, first - 2); i <= Math.min(n - 1, last + 2); i++) {
    const [, open, high, low, close] = candles[i]
    const up = close >= open
    const top = y(Math.max(open, close))
    const height = Math.max(1, Math.abs(y(open) - y(close)))
    paths[up ? 'up' : 'down'] += `M${(x(i) - body / 2).toFixed(1)} ${top.toFixed(1)}h${body.toFixed(1)}v${height.toFixed(1)}h${(-body).toFixed(1)}z`
    paths[up ? 'upWick' : 'downWick'] += `M${x(i).toFixed(1)} ${y(high).toFixed(1)}V${y(low).toFixed(1)}`
  }

  const marks = useMemo(
    () => trades.map((t, i) => ({ trade: t, number: i + 1, from: indexAt(times, toMs(t.in_ts)), to: indexAt(times, toMs(t.out_ts)) })),
    [trades, times],
  )
  const labelEvery = Math.max(1, Math.ceil((width < 640 ? 84 : 120) / size))

  const active = picked ?? n - 1
  const read = timeframe === '1d' ? day : moment
  const [ts, open, high, low, close] = candles[active] ?? candles[n - 1] ?? [0, 0, 0, 0, 0]
  const during = marks.filter((m) => m.from <= active && active <= m.to)
  const sentence = `${read(ts)}: open ${price(open)}, hoog ${price(high)}, laag ${price(low)}, slot ${price(close)}`
  const inTrade = during.map((m) => `Trade ${m.number}, ${m.trade.side}: ${change2(m.trade.net)} na kosten`).join('. ')

  const point = (e: PointerEvent) => {
    const el = scroller.current
    if (!el) return
    const at = Math.floor((e.clientX - el.getBoundingClientRect().left + el.scrollLeft) / size)
    if (at >= 0 && at < n) setPicked(at)
  }
  const onKey = (e: KeyboardEvent) => {
    const next = stepTo(e.key, active, n - 1)
    if (next === null) return
    e.preventDefault()
    show(next)
  }

  if (n === 0) return <p className="text-sm text-muted">Bij deze uitslag zijn geen candles bewaard.</p>
  return (
    <div ref={box}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="lb-read">
          <p>{read(ts)}</p>
          <dl>
            {([['open', open], ['hoog', high], ['laag', low], ['slot', close]] as const).map(([name, v]) => <div key={name}><dt>{name}</dt><dd>{price(v)}</dd></div>)}
          </dl>
          <p className="trade">{inTrade || 'geen trade'}</p>
        </div>
        <div role="group" aria-label="Zoom" className="flex gap-2">
          <button type="button" className="p-button-ghost min-w-11" aria-label="Uitzoomen" disabled={size <= fit * 1.001} onClick={() => zoomTo(size / 1.6)}>−</button>
          <button type="button" className="p-button-ghost min-w-11" aria-label="Inzoomen" disabled={size >= MAX_STEP} onClick={() => zoomTo(size * 1.6)}>+</button>
        </div>
      </div>

      <div className="relative" style={{ height: H }}>
        <div
          ref={scroller} tabIndex={0} role="slider" aria-label={`${label}. Pijltjestoetsen lopen langs de candles`} aria-orientation="horizontal"
          aria-valuemin={1} aria-valuemax={n} aria-valuenow={active + 1} aria-valuetext={inTrade ? `${sentence}. ${inTrade}` : sentence}
          className="lb-scroll" style={{ width: plot }}
          onScroll={(e) => {
            setLeft(e.currentTarget.scrollLeft)
            middle.current = (e.currentTarget.scrollLeft + plot / 2) / size
          }}
          onPointerMove={(e) => { if (e.pointerType === 'mouse') point(e) }}
          onClick={(e) => point(e as unknown as PointerEvent)}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }}
          onKeyDown={onKey}
        >
          <svg aria-hidden="true" width={inner} height={H} className="block">
            {ticks(min, max, 5).map((v) => <line key={v} x1={0} x2={inner} y1={y(v)} y2={y(v)} stroke="var(--bd-line)" />)}
            {Array.from({ length: Math.ceil(n / labelEvery) }, (_, i) => i * labelEvery)
              .filter((i) => i >= first - labelEvery && i <= last + labelEvery && n - i > labelEvery * 0.6)
              .map((i) => <text key={i} x={Math.max(2, x(i) - 2)} y={H - 7} className="lb-tick">{shortDay(candles[i][0])}</text>)}
            {marks.map((m) => <rect key={m.number} x={x(m.from)} y={PAD.top - 8} width={Math.max(1, x(m.to) - x(m.from))} height={H - PAD.top - PAD.bottom + 16} fill={SIDE_COLOR[m.trade.side]} opacity={during.includes(m) ? 0.16 : 0.07} />)}
            <path d={paths.upWick} stroke="var(--bd-soft)" /><path d={paths.up} fill="var(--bd-soft)" />
            <path d={paths.downWick} stroke="var(--bd-line-control)" /><path d={paths.down} fill="var(--bd-line-control)" />
            {picked !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top - 8} y2={H - PAD.bottom + 8} stroke="var(--bd-muted)" strokeDasharray="2 3" />}
            {marks.map((m) => <Mark key={m.number} number={m.number} side={m.trade.side} from={[x(m.from), y(m.trade.in_price)]} to={[x(m.to), y(m.trade.out_price)]} />)}
          </svg>
        </div>
        <svg aria-hidden="true" width={AXIS} height={H} className="absolute inset-y-0 right-0">
          {ticks(min, max, 5).map((v) => <text key={v} x={8} y={y(v)} dominantBaseline="central" className="lb-tick">{price(v)}</text>)}
          {last === n - 1 && <LastPrice text={price(candles[n - 1][4])} y={y(candles[n - 1][4])} />}
        </svg>
      </div>

      <p className="lb-legend">
        <span><i style={{ background: 'var(--bd-soft)' }} />koers omhoog</span>
        <span><i style={{ background: 'var(--bd-line-control)' }} />koers omlaag</span>
        {trades.some((t) => t.side === 'long') && <span><svg aria-hidden="true" width="12" height="11"><path d="M6 0l6 11H0z" fill={SIDE_COLOR.long} /></svg>long erin</span>}
        {trades.some((t) => t.side === 'short') && <span><svg aria-hidden="true" width="12" height="11"><path d="M0 0h12L6 11z" fill={SIDE_COLOR.short} /></svg>short erin (gesimuleerd)</span>}
        {trades.length > 0 && <span><svg aria-hidden="true" width="12" height="12"><circle cx="6" cy="6" r="4" fill="none" stroke="var(--bd-soft)" strokeWidth="2" /></svg>eruit</span>}
        <span>{last - first + 1} van {n} candles in beeld{last - first + 1 < n && ', schuif opzij voor de rest'}</span>
      </p>

      <TradeList marks={marks} read={read} price={price} onShow={(index) => { show(index); scroller.current?.focus() }} />
    </div>
  )
}

/** In: a triangle (up for long, down for short) with the number of the trade. Out: a ring. */
function Mark({ number, side, from: [x1, y1], to: [x2, y2] }: { number: number; side: LabTrade['side']; from: [number, number]; to: [number, number] }) {
  const color = SIDE_COLOR[side]
  const up = side === 'long'
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--bd-panel)" strokeWidth="4" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="1.75" />
      <path d={up ? `M${x1} ${y1 - 1}l7 12h-14z` : `M${x1} ${y1 + 1}l7 -12h-14z`} fill={color} stroke="var(--bd-panel)" strokeWidth="2" paintOrder="stroke" />
      <circle cx={x2} cy={y2} r="4.5" fill="var(--bd-panel)" stroke={color} strokeWidth="2.25" />
      <text x={x1} y={up ? y1 + 25 : y1 - 17} textAnchor="middle" className="lb-mark">{number}</text>
    </g>
  )
}

function LastPrice({ text, y }: { text: string; y: number }) {
  if (y < PAD.top - 8 || y > H - PAD.bottom + 8) return null
  return (
    <g>
      <rect x={2} y={y - 10} width={AXIS - 2} height={20} rx={3} fill="var(--bd-soft)" />
      <text x={8} y={y} dominantBaseline="central" className="lb-tick" style={{ fill: 'var(--bd-ink)' }}>{text}</text>
    </g>
  )
}

type Marked = { trade: LabTrade; number: number; from: number; to: number }

function TradeList({ marks, read, price, onShow }: { marks: Marked[]; read: (at: LabTrade['in_ts']) => string; price: (v: number) => string; onShow: (index: number) => void }) {
  if (marks.length === 0) return <p className="mt-4 text-sm text-muted">In deze periode deed de regel geen trades.</p>
  return (
    <details className="lb-trades">
      <summary>{marks.length === 1 ? '1 trade in deze grafiek' : `${marks.length} trades in deze grafiek`}</summary>
      <div className="max-h-96 overflow-y-auto">
        <table role="table" aria-label="Trades in de grafiek" className="pt-table">
          <thead role="rowgroup">
            <tr role="row">{['Trade', 'Kant', 'Erin', 'Eruit', 'Na kosten', ''].map((c) => <th key={c} role="columnheader" className={c === 'Na kosten' ? 'right' : ''}>{c || <span className="sr-only">Bekijken</span>}</th>)}</tr>
          </thead>
          <tbody role="rowgroup">
            {marks.map(({ trade: t, number, from }) => (
              <tr key={number} role="row">
                <td role="cell" data-label="Trade" className="num">{number}</td>
                <td role="cell" data-label="Kant">{t.side === 'short' ? 'short (gesimuleerd)' : 'long'}</td>
                <td role="cell" data-label="Erin" className="num">{read(t.in_ts)}<span className="block text-muted">{price(t.in_price)}</span></td>
                <td role="cell" data-label="Eruit" className="num">{read(t.out_ts)}<span className="block text-muted">{price(t.out_price)}</span></td>
                <td role="cell" data-label="Na kosten" className="num right">{change2(t.net)}</td>
                <td role="cell" className="right"><button type="button" className="pt-quiet -my-2" aria-label={`Toon trade ${number} in de grafiek`} onClick={() => onShow(from)}>Toon</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
