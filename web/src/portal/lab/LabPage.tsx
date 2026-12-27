import { memo, useCallback, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { apiFetch } from '../../lib/api'
import { formatTime, type Lab, type LabRow, type Timeframe, type Verdict as VerdictValue } from '../types'
import { Loading, Notice, TabHead } from '../ui'
import { usePolling } from '../usePolling'
import { LAB_COMMAND, MIN_TRADES, SIDE, SORTS, TIMEFRAME, VERDICT_LABEL, between, change, change2, isSortKey, share, sorted, type Sort, type SortKey } from './lab'
import { FRAMES, TOKEN_NOTE, isToken, marketLabel } from '../trading/names'
import { Verdict } from './Verdict'
import '../worlds.css'

const RULE = 'regel'
const PAIR = 'paar'
const FRAME = 'candle'
const SORT = 'sorteer'
/** Up to 400 results: the page starts with this many rows. */
const PAGE = 50
const RIGHT = new Set<SortKey>(['trades', 'mean_trade', 'net_return', 'benchmark_return', 'max_drawdown'])
/** What the first tap on a column shows: the strongest evidence, the shallowest dip, A before Z, otherwise the highest. */
const DOWN_FIRST: Record<SortKey, boolean> = { verdict: true, name: false, trades: true, mean_trade: true, net_return: true, benchmark_return: true, max_drawdown: false }

/** The strategy lab: which trading rules would have worked, and how sure that is. Paper only; a tab in Trading. */
export function LabPage() {
  const [lab, setLab] = useState<Lab | null>(null)
  const [error, setError] = useState(false)
  const load = useCallback(async () => {
    try {
      setLab(await apiFetch<Lab>('/api/trading/lab'))
      setError(false)
    } catch {
      setError(true)
    }
  }, [])
  usePolling(load, null)

  return (
    <>
      <TabHead title="Strategielab" sub="Zouden deze handelsregels hebben gewerkt, en hoe zeker is dat? Alleen koersen die een regel bij het afstellen niet had gezien, tellen mee.">
        {lab?.made_at && <p className="pt-meta">uitslag van {formatTime(lab.made_at)}</p>}
      </TabHead>
      {error && (
        <div className="flex flex-wrap items-center gap-3">
          <Notice tone="danger">Laden lukte niet.</Notice>
          <button type="button" className="p-button-ghost" onClick={() => void load()}>Opnieuw proberen</button>
        </div>
      )}
      {!lab && !error && <Loading tall />}
      {lab && lab.results.length === 0 && <Empty />}
      {lab && lab.results.length > 0 && <Results results={lab.results} />}
    </>
  )
}

function Empty() {
  return (
    <div className="p-card pt-key grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-4">
      <h3 className="text-xl font-semibold">Nog geen uitslagen</h3>
      <p className="text-[0.9375rem] text-pretty text-soft">
        Het lab haalt oude koersen van Kraken op, speelt handelsregels na en vergelijkt ze met kopen en vasthouden. Staat de trading desk aan (<code className="font-mono">TRADING_ENABLED=true</code>), dan gebeurt dat vanzelf: een paar minuten nadat de agents starten, en daarna één keer per dag. De uitslag verschijnt dan hier.
      </p>
      <div>
        <p className="text-sm text-soft">Niet wachten? Draai dit in de map <code className="font-mono">agents</code>:</p>
        <pre tabIndex={0} className="lb-command">{LAB_COMMAND}</pre>
      </div>
      <p className="text-sm text-muted">Het lab leest alleen openbare koersen. Het plaatst geen orders en heeft geen sleutels.</p>
    </div>
  )
}

function Results({ results }: { results: LabRow[] }) {
  const [params, setParams] = useSearchParams()
  const { rules, pairs, frames, tokens } = useMemo(() => ({
    rules: [...new Map(results.map((r) => [r.strategy, r.name]))].sort((a, b) => a[1].localeCompare(b[1], 'nl')),
    pairs: [...new Set(results.map((r) => r.pair))].sort((a, b) => Number(isToken(a)) - Number(isToken(b)) || a.localeCompare(b)),
    frames: FRAMES.filter((t: Timeframe) => results.some((r) => r.timeframe === t)),
    tokens: results.some((r) => isToken(r.pair)),
  }), [results])
  const [shown, setShown] = useState(PAGE)
  const rule = rules.find(([key]) => key === params.get(RULE))?.[0] ?? null
  const pair = pairs.find((p) => p === params.get(PAIR)) ?? null
  const frame = frames.find((f) => f === params.get(FRAME)) ?? null

  const asked = params.get(SORT)?.split('.') ?? []
  const key: SortKey = isSortKey(asked[0] ?? null) ? (asked[0] as SortKey) : 'verdict'
  const down = asked[1] ? asked[1] === 'af' : DOWN_FIRST[key]
  const sort: Sort = { key, down }

  const setParam = (name: string, value: string | null) => {
    setShown(PAGE)
    setParams((now) => {
      const next = new URLSearchParams(now)
      if (value === null) next.delete(name)
      else next.set(name, value)
      return next
    }, { replace: true })
  }
  const sortBy = (next: SortKey, down = next === key ? !sort.down : DOWN_FIRST[next]) => setParam(SORT, `${next}.${down ? 'af' : 'op'}`)

  const rows = useMemo(
    () => sorted(results.filter((r) => (!rule || r.strategy === rule) && (!pair || r.pair === pair) && (!frame || r.timeframe === frame)), { key, down }),
    [results, rule, pair, frame, key, down],
  )

  return (
    <>
      <Overview results={results} />

      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <Pick label="Regel" all="Alle regels" options={rules} value={rule} onChange={(v) => setParam(RULE, v)} />
        <Pick label="Markt" all="Alle markten" options={pairs.map((p) => [p, marketLabel(p)])} value={pair} onChange={(v) => setParam(PAIR, v)} />
        <Chips label="Candle" options={frames.map((f) => [f, TIMEFRAME[f]])} value={frame} onChange={(v) => setParam(FRAME, v)} />
        {/* On a phone the table has no header to tap. */}
        <div className="flex items-end gap-2 xl:hidden">
          <label className="pt-field">
            <span>Sorteer op</span>
            <select className="p-input" value={key} onChange={(e) => sortBy(e.target.value as SortKey, DOWN_FIRST[e.target.value as SortKey])}>
              {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
          <button type="button" className="p-button-ghost" onClick={() => sortBy(key)} aria-label={`Volgorde: ${sort.down ? 'aflopend' : 'oplopend'}. Omdraaien`}>{sort.down ? '↓' : '↑'}</button>
        </div>
        <p role="status" className="pt-meta ml-auto pb-3">{rows.length} van {results.length}</p>
      </div>

      <div className="pt-rows">
        <table role="table" aria-label="Uitslagen" className="pt-table pt-wide lb-table">
          <thead role="rowgroup">
            <tr role="row">
              {SORTS.map((s) => (
                <th key={s.key} role="columnheader" aria-sort={s.key === key ? (sort.down ? 'descending' : 'ascending') : 'none'} className={RIGHT.has(s.key) ? 'right' : ''}>
                  <button type="button" onClick={() => sortBy(s.key)}>{s.label}<span aria-hidden="true">{s.key === key ? (sort.down ? '↓' : '↑') : ''}</span></button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {rows.slice(0, shown).map((r) => <ResultRow key={r.id} r={r} />)}
            {rows.length === 0 && <tr role="row"><td role="cell" colSpan={SORTS.length} className="wide text-soft">Geen uitslagen met deze keuze.</td></tr>}
          </tbody>
        </table>
      </div>
      {rows.length > shown && <p><button type="button" className="p-button-ghost" onClick={() => setShown((n) => n + PAGE)}>Meer tonen ({rows.length - shown})</button></p>}
      {tokens && <p className="max-w-3xl text-sm text-pretty text-muted">{TOKEN_NOTE}</p>}
      <p className="max-w-3xl text-sm text-pretty text-muted">
        Alle cijfers zijn na kosten. Onder de gemiddelde trade staat de marge: tussen welke cijfers het echte gemiddelde waarschijnlijk ligt (90%-interval). Onder de {MIN_TRADES} trades is zo'n marge niet te vertrouwen en staat hij er niet. Vasthouden is wat je had gehad door aan het begin te kopen en niets te doen.
      </p>
    </>
  )
}

const ResultRow = memo(function ResultRow({ r }: { r: LabRow }) {
  return (
    <tr role="row" className="pt-go">
      <td role="cell" className="wide"><Verdict value={r.verdict} /></td>
      <td role="cell" className="wide">
        <Link to={`/portal/company/trading/lab/${encodeURIComponent(r.id)}`} className="pt-stretch font-medium">{r.name}</Link>
        <span className="mt-0.5 block text-[0.8125rem] text-muted">{marketLabel(r.pair)}, {TIMEFRAME[r.timeframe]}, {SIDE[r.side]}</span>
      </td>
      <td role="cell" data-label="Trades" className="num right">{r.trades}</td>
      <td role="cell" data-label="Gemiddelde trade" className="num right avg">
        {r.trades ? change2(r.mean_trade) : '–'}
        {r.interval && r.trades >= MIN_TRADES && <span className="block text-muted">{between(r.interval)}</span>}
      </td>
      <td role="cell" data-label="Resultaat" className="num right">{change(r.net_return)}</td>
      <td role="cell" data-label="Vasthouden" className="num right">{change(r.benchmark_return)}</td>
      <td role="cell" data-label="Diepste dal" className="num right">{share(r.max_drawdown)}</td>
    </tr>
  )
})

/** The whole picture first, so one good-looking row is never read on its own. */
function Overview({ results }: { results: LabRow[] }) {
  const count = (v: VerdictValue) => results.filter((r) => r.verdict === v).length
  return (
    <div className="p-card pt-key grid gap-5 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:gap-12">
      <dl className="grid grid-cols-3 gap-x-6 sm:gap-x-10">
        {(['none', 'weak', 'strong_so_far'] as const).map((v) => (
          <div key={v} className="flex flex-col-reverse justify-end">
            <dt className="pt-cap">{VERDICT_LABEL[v]}</dt>
            <dd className="pt-num text-3xl!">{count(v)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[0.9375rem] text-pretty text-soft">
        Je ziet hier {results.length} proeven naast elkaar. Bij zoveel proeven ziet er altijd wel één goed uit door toeval. Een oordeel gaat over deze oude koersen en zegt niets over morgen.
      </p>
    </div>
  )
}

function Pick({ label, all, options, value, onChange }: { label: string; all: string; options: [string, string][]; value: string | null; onChange: (value: string | null) => void }) {
  return (
    <label className="pt-field min-w-44 max-sm:flex-1">
      <span>{label}</span>
      <select className="p-input" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{all}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  )
}

function Chips({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string | null; onChange: (value: string | null) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p aria-hidden="true" className="mb-1.5 text-sm text-soft">{label}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="pt-chip" aria-pressed={value === null} onClick={() => onChange(null)}>Alle</button>
        {options.map(([v, text]) => <button key={v} type="button" className="pt-chip" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}
      </div>
    </div>
  )
}
