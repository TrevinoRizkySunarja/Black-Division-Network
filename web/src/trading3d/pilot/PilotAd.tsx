import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useReducedMotion } from '../../three/motion'
import { dateOf, percentOf } from '../core/format'
import { spread } from '../core/layout'
import { DISCLAIMER } from '../core/words'
import { useNear } from '../ui/useNear'
import { useSize } from '../ui/useSize'
import { adjustingWords, atSecond, besideHolding, changeWords, compared, loadRuns, paceOf, runOf, type Now, type Pace } from './replay'
import type { Report, Risk, Run, Style } from './types'
import './pilot-ad.css'

const RISKS: { key: Risk; name: string }[] = [{ key: 'voorzichtig', name: 'Voorzichtig' }, { key: 'gewoon', name: 'Gewoon' }, { key: 'ruim', name: 'Ruim' }]
const STYLES: { key: Style; name: string; does: string }[] = [
  { key: 'swing', name: 'Swing', does: 'Hij kijkt elke 4 uur, bij aandelen-tokens elke dag.' },
  { key: 'position', name: 'Positie', does: 'Hij kijkt één keer per dag en houdt langer vast.' },
]
const share = (v: number) => `${(v * 100).toLocaleString('nl-NL', { maximumFractionDigits: 2 })}%`
const euro = (v: number) => `€\u00a0${Math.round(v).toLocaleString('nl-NL')}`

/** The Pilot, shown by letting a visitor set it and watch a paper run of the past. A loss is shown as a loss. */
export default function PilotAd({ still }: { still?: boolean }) {
  const root = useRef<HTMLElement>(null)
  const { near } = useNear(root)
  const [runs, setRuns] = useState<Run[] | null>(null)
  const [lost, setLost] = useState(false)
  useEffect(() => {
    if (!near || runs) return
    let here = true
    loadRuns().then((r) => { if (here) { if (r.length) setRuns(r); else setLost(true) } }, () => { if (here) setLost(true) })
    return () => { here = false }
  }, [near, runs])

  const [risk, setRisk] = useState<Risk>('gewoon')
  const [style, setStyle] = useState<Style>('swing')
  const [adjust, setAdjust] = useState(true)
  const run = runs ? runOf(runs, risk, style, adjust) : undefined
  const id = useId()
  const limits = run?.report.settings

  return (
    <section ref={root} className="pa" aria-labelledby={id}>
      <div className="pa-head">
        <h2 id={id} className="bd-display">Stel hem één keer in. Hij kijkt, oefent en stelt bij.</h2>
        <p className="wp-lead">Dit is de Pilot, onze eigen oefenagent. Jij draait aan drie knoppen en hij blijft binnen die grenzen. Hij handelt met nepgeld en kan ook verliezen.</p>
      </div>

      <div className="pa-body">
        <div className="pa-dials">
          <Dial name="Hoeveel risico?" options={RISKS} value={risk} pick={setRisk} hint={limits ? `Hij zet per trade hooguit ${share(limits.risk_per_trade)} van zijn geld op het spel. Zakt hij ${share(limits.max_drawdown)}, dan stopt hij.` : ''} />
          <Dial name="Hoe vaak kijken?" options={STYLES} value={style} pick={setStyle} hint={STYLES.find((s) => s.key === style)!.does} />
          <div className="pa-dial">
            <label className="pa-switch">
              <input type="checkbox" role="switch" checked={adjust} onChange={(e) => setAdjust(e.target.checked)} aria-describedby={`${id}adjust`} />
              <span className="bd-heading">Mag hij zichzelf bijstellen?</span>
            </label>
            <p id={`${id}adjust`}>{adjust ? 'Ja. Hij voert een verandering zelf door als de cijfers daar reden voor geven.' : 'Nee. Hij doet alleen een voorstel en een mens beslist.'}</p>
            {runs && <p>{adjustingWords(runs)}</p>}
          </div>
        </div>
        {run && runs
          ? <Replay key={`${risk} ${style} ${adjust}`} run={run} runs={runs} still={still} />
          : <p className="pa-wait" role="status">{lost ? 'De oefening kon niet worden geladen. Ververs de pagina om het nog eens te proberen.' : 'De oefening wordt opgehaald.'}</p>}
      </div>
    </section>
  )
}

function Dial<K extends string>({ name, options, value, pick, hint }: { name: string; options: { key: K; name: string }[]; value: K; pick: (key: K) => void; hint: string }) {
  const id = useId()
  return (
    <fieldset className="pa-dial" style={{ '--n': options.length, '--at': options.findIndex((o) => o.key === value) } as CSSProperties}>
      <legend className="bd-heading">{name}</legend>
      <div className="pa-track">
        {options.map((o) => (
          <label key={o.key}>
            <input type="radio" name={id} checked={o.key === value} onChange={() => pick(o.key)} />
            <span>{o.name}</span>
          </label>
        ))}
      </div>
      <p>{hint}</p>
    </fieldset>
  )
}

function Replay({ run, runs, still }: { run: Run; runs: Run[]; still?: boolean }) {
  const { report } = run
  const box = useRef<HTMLDivElement>(null)
  // it waits until the numbers themselves are in view, which on a phone is far under the title
  const { seen } = useNear(box)
  const calm = useReducedMotion() || still
  const pace = useMemo(() => paceOf(report), [report])
  // without motion the whole run stands there, and the slider walks through it
  const [at, setAt] = useState(calm ? pace.length : 0)
  const [playing, setPlaying] = useState(!calm)
  const now = atSecond(report, pace, at)
  const live = playing && seen && !calm

  useEffect(() => {
    if (!live) return
    let frame = 0
    let last = 0
    const tick = (time: number) => {
      const passed = last ? Math.min(0.1, (time - last) / 1000) : 0
      last = time
      setAt((s) => Math.min(pace.length, s + passed))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [live, pace])
  if (playing && now.done) setPlaying(false)

  const word = Math.abs(now.net) < 0.0005 ? 'gelijk' : now.net < 0 ? 'verlies' : 'winst'
  return (
    <div ref={box} className="pa-run" data-sign={word}>
      <div className="pa-now">
        <p className="pa-money">
          <span>{now.done ? `Na de oefening, ${dateOf(now.ts)}` : `Stand op ${dateOf(now.ts)}`}</span>
          <strong className="bd-display">{euro(now.pilot)}</strong>
          <b>{percentOf(now.net)}{word !== 'gelijk' && `, papieren ${word}`}</b>
          <em>{DISCLAIMER}</em>
        </p>
        <dl>
          <div><dt>Alleen vasthouden</dt><dd>{percentOf(now.held)}</dd></div>
          <div><dt>Kosten, al verrekend</dt><dd>{euro(now.costs)}</dd></div>
          <div><dt>Afgeronde trades</dt><dd>{now.trades}</dd></div>
          <div><dt>Diepste daling</dt><dd>{share(Math.round(now.fall * 1000) / 1000)}</dd></div>
        </dl>
      </div>

      <Curve report={report} pace={pace} now={now} />

      <div className="pa-play">
        <button type="button" className="pa-round" aria-label={playing ? 'Pauze' : now.done ? 'Speel de oefening opnieuw af' : 'Speel de oefening af'} onClick={() => { if (now.done) setAt(0); setPlaying(!playing) }} hidden={calm}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z' : 'M8 4.8 19 12 8 19.2z'} /></svg>
        </button>
        <label>
          <span className="sr-only">Ga door de oefening</span>
          <input type="range" min={0} max={pace.length} step={0.05} value={at} onChange={(e) => { setPlaying(false); setAt(Number(e.target.value)) }} aria-valuetext={`${dateOf(now.ts)}: ${euro(now.pilot)}, vasthouden ${euro(now.holding)}`} />
        </label>
      </div>

      <div className="pa-end">
        <h3 className="bd-heading">Wat zegt dit?</h3>
        {now.done ? <><p>{report.why}</p>{besideHolding(report) && <p>{besideHolding(report)}</p>}<p>{compared(runs, run)}</p></> : <p>De oefening loopt nog. Een stand halverwege zegt niets, ook niet naast vasthouden.</p>}
      </div>

      <Diary now={now} />

      <p className="pa-small">Echte koersen, {dateOf(pace.first)} tot {dateOf(pace.last)}. Vasthouden is het geld gelijk verdeeld over dezelfde markten. {report.disclaimer.replace(DISCLAIMER, '').trim()}</p>
    </div>
  )
}

/** What he did last, and every change so far. */
function Diary({ now }: { now: Now }) {
  const last = now.reviews[now.reviews.length - 1]
  return (
    <div className="pa-diary">
      <div>
        <h3 className="bd-heading">Zijn laatste terugblik</h3>
        <p>{last ? <><time>{dateOf(last.ts)}.</time> {last.summary}</> : 'Aan het eind van de eerste week kijkt hij terug.'}</p>
      </div>
      <div>
        <h3 className="bd-heading">Wat hij veranderde</h3>
        {now.changes.length === 0 && <p>{now.done ? 'Niets.' : 'Nog niets. Hij verandert alleen iets als er genoeg cijfers achter zitten.'}</p>}
        <ol>
          {now.changes.map((c) => {
            const w = changeWords(c)
            return (
              <li key={c.id}>
                <p><time>{dateOf(c.ts)}</time> <strong>{w.title}</strong></p>
                {w.from && w.to && <p className="pa-change"><s>{w.from}</s> <span aria-hidden="true">→</span><span className="sr-only">wordt</span> <b>{w.to}</b></p>}
                <p>{c.reason}</p>
                <p className="pa-state">{w.state}.{now.done && c.effect ? ` ${c.effect}` : ''}</p>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}

const PAD = { left: 4, right: 96, top: 18, bottom: 26 }

function Curve({ report, pace, now }: { report: Report; pace: Pace; now: Now }) {
  const box = useRef<HTMLDivElement>(null)
  const size = useSize(box)
  const id = useId()
  const [w, h] = [size?.w ?? 640, size?.h ?? 300]
  const drawing = useMemo(() => {
    const all = report.equity_curve.flatMap((p) => [p[1], p[2]])
    const [low, high] = [Math.min(...all), Math.max(...all)]
    const x = (ts: number) => PAD.left + ((ts - pace.first) / (pace.last - pace.first)) * (w - PAD.left - PAD.right)
    const y = (v: number) => PAD.top + ((high - v) / (high - low || 1)) * (h - PAD.top - PAD.bottom)
    const path = (k: 1 | 2) => report.equity_curve.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('')
    const zero = y(report.start)
    return { x, y, zero, pilot: path(1), holding: path(2), area: `${path(1)}L${x(pace.last)} ${zero}L${x(pace.first)} ${zero}Z` }
  }, [report, pace, w, h])
  const { x, y, zero } = drawing
  const here = x(now.ts)
  const [py, hy] = spread([y(now.pilot), y(now.holding)], 20, PAD.top, h - PAD.bottom)

  return (
    <div className="pa-curve" ref={box}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Het geld van de Pilot (${euro(now.pilot)}) naast vasthouden (${euro(now.holding)}), van ${dateOf(pace.first)} tot ${dateOf(now.ts)}.`}>
        <defs>
          <clipPath id={`${id}t`}><rect x="0" y="0" width={here} height={h} /></clipPath>
          <clipPath id={`${id}u`}><rect x="0" y="0" width={here} height={zero} /></clipPath>
          <clipPath id={`${id}d`}><rect x="0" y={zero} width={here} height={h} /></clipPath>
        </defs>
        <path d={`M${PAD.left} ${zero}H${w - PAD.right}`} className="pa-start" />
        <path d={drawing.area} clipPath={`url(#${id}u)`} className="pa-above" />
        <path d={drawing.area} clipPath={`url(#${id}d)`} className="pa-below" />
        <g clipPath={`url(#${id}t)`}>
          <path d={drawing.holding} className="pa-holding" />
          <path d={drawing.pilot} className="pa-pilot" />
        </g>
        {now.reviews.filter((r) => r.ts <= pace.last).map((r) => {
          const value = atSecondValue(report, r.ts)
          return r.changes.length
            ? <g key={r.id} className="pa-turn"><path d={`M${x(r.ts)} ${PAD.top}V${h - PAD.bottom}`} /><circle cx={x(r.ts)} cy={y(value)} r="7" /></g>
            : <circle key={r.id} cx={x(r.ts)} cy={y(value)} r="2.5" className="pa-look" />
        })}
        <circle cx={here} cy={y(now.holding)} r="4" className="pa-dot-holding" />
        <circle cx={here} cy={y(now.pilot)} r="5.5" className="pa-dot" />
        <text x={Math.min(w - PAD.right, here) + 12} y={py + 5} className="pa-name-pilot">Pilot</text>
        <text x={Math.min(w - PAD.right, here) + 12} y={hy + 5} className="pa-name-holding">Vasthouden</text>
        <text x={PAD.left} y={h - 6} className="pa-date">{dateOf(pace.first)}</text>
        <text x={w - PAD.right} y={h - 6} textAnchor="end" className="pa-date">{dateOf(pace.last)}</text>
      </svg>
    </div>
  )
}

function atSecondValue(report: Report, ts: number) {
  const i = Math.max(1, report.equity_curve.findIndex((p) => p[0] >= ts))
  const [a, b] = [report.equity_curve[i - 1], report.equity_curve[i]]
  return a[1] + ((b[1] - a[1]) * Math.min(1, Math.max(0, (ts - a[0]) / (b[0] - a[0] || 1))))
}
