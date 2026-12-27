import { marketOf, percentOf } from '../core/format'
import type { Change, Report, Review, Risk, Run, Style } from './types'

const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

/** Only whole runs: half a report would draw half a truth. */
export function asRuns(value: unknown): Run[] {
  const list = (value as { runs?: unknown } | null)?.runs
  if (!Array.isArray(list)) return []
  return (list as Run[]).filter(({ report: r }) =>
    r && Array.isArray(r.equity_curve) && r.equity_curve.length > 1 && r.equity_curve.every((p) => Array.isArray(p) && p.length >= 3 && p.every(number))
    && Array.isArray(r.reviews) && [r.start, r.equity, r.net_return, r.benchmark_return, r.costs, r.max_drawdown, r.trades_count].every(number))
}
export const loadRuns = () => import('../data/pilot-demo.json').then((m) => asRuns(m.default))
export const runOf = (runs: Run[], risk: Risk, style: Style, adjust: boolean) => runs.find((r) => r.risk === risk && r.style === style && r.adjust === adjust)

const RUN = 12
const READ = 2.2
/** Where the replay is after how many seconds: an even walk that waits at every change. */
export type Pace = { length: number; stops: { ts: number; from: number; to: number }[]; first: number; last: number }

export function paceOf(report: Report): Pace {
  const curve = report.equity_curve
  const [first, last] = [curve[0][0], curve[curve.length - 1][0]]
  const at = report.reviews.filter((r) => r.changes.length && r.ts >= first && r.ts <= last)
  const stops = at.map((r, i) => {
    const from = ((r.ts - first) / (last - first)) * RUN + i * READ
    return { ts: r.ts, from, to: from + READ }
  })
  return { length: RUN + stops.length * READ, stops, first, last }
}

export type Now = {
  ts: number; done: boolean; pilot: number; holding: number; net: number; held: number; costs: number; trades: number; fall: number
  reviews: Review[]; changes: (Change & { ts: number })[]
}

export function atSecond(report: Report, pace: Pace, seconds: number): Now {
  const s = Math.min(pace.length, Math.max(0, seconds))
  const done = s >= pace.length
  const stop = pace.stops.find((p) => s >= p.from && s <= p.to)
  const waited = pace.stops.filter((p) => s > p.to).length * READ
  const ts = stop ? stop.ts : done ? pace.last : pace.first + ((s - waited) / RUN) * (pace.last - pace.first)

  const curve = report.equity_curve
  let i = curve.findIndex((p) => p[0] > ts)
  if (i < 0) i = curve.length - 1
  const [a, b] = [curve[Math.max(0, i - 1)], curve[i]]
  const k = Math.min(1, Math.max(0, (ts - a[0]) / (b[0] - a[0] || 1)))
  const pilot = a[1] + (b[1] - a[1]) * k
  const holding = a[2] + (b[2] - a[2]) * k

  // the deepest fall so far, from the highest point before it
  let top = report.start
  let fall = 0
  for (const p of curve) {
    const v = p[0] <= ts ? p[1] : pilot
    top = Math.max(top, v)
    fall = Math.max(fall, 1 - v / top)
    if (p[0] > ts) break
  }
  const reviews = report.reviews.filter((r) => done || r.ts <= ts)
  const sum = (key: 'costs' | 'trades') => reviews.reduce((n, r) => n + r.numbers[key], 0)
  return {
    ts, done, pilot, holding, reviews,
    // at the end the numbers of the report itself count, not our sums
    net: done ? report.net_return : pilot / report.start - 1,
    held: done ? report.benchmark_return : holding / report.start - 1,
    costs: done ? report.costs : sum('costs'),
    trades: done ? report.trades_count : sum('trades'),
    fall: done ? report.max_drawdown : fall,
    changes: reviews.flatMap((r) => r.changes.map((c) => ({ ...c, ts: r.ts }))),
  }
}

const RULES: Record<string, string> = {
  ema_trend: 'EMA-trend', donchian: 'Donchian-uitbraak', momentum: 'Momentum', rsi_pullback: 'RSI-terugval', bollinger: 'Bollinger-terugkeer', desk_entry: 'Entry-regel van de desk',
  macd: 'MACD-kruising', supertrend: 'Supertrend', keltner: 'Keltner-uitbraak', opening_range: 'Openingsuitbraak', vwap_reversion: 'VWAP-terugkeer',
  inside_bar: 'Inside bar met de trend', engulfing_trend: 'Omhelzing met de trend', turtle: 'Turtle',
}
const KINDS: Record<string, string> = {
  switch_rule: 'Andere regel', lower_risk: 'Minder risico', raise_risk: 'Weer iets meer risico', pause_market: 'Pauze', resume_market: 'Weer aan', fewer_trades: 'Minder vaak handelen',
}
const STATES: Record<Change['status'], string> = { applied: 'Doorgevoerd', proposed: 'Voorstel, wacht op een mens', accepted: 'Aangenomen', rejected: 'Afgewezen' }

const plain = (value: unknown): string => {
  if (typeof value === 'number') return value < 1 ? `${(value * 100).toLocaleString('nl-NL', { maximumFractionDigits: 3 })}%` : value.toLocaleString('nl-NL')
  if (typeof value === 'string') return RULES[value] ?? value.replaceAll('_', ' ')
  if (value && typeof value === 'object' && 'rule' in value) return plain(value.rule)
  return ''
}
const settingOf = (value: unknown) => {
  const params = value && typeof value === 'object' && 'params' in value ? value.params : null
  return params && typeof params === 'object' ? ` (${Object.values(params).map((v) => Number(v).toLocaleString('nl-NL')).join(', ')})` : ''
}

export function changeWords(c: Change) {
  let [from, to] = [plain(c.before), plain(c.after)]
  // the same rule with other numbers in it: then the numbers are the news
  if (from && from === to) [from, to] = [from + settingOf(c.before), to + settingOf(c.after)]
  return { title: `${KINDS[c.kind] ?? 'Aanpassing'}${c.market ? ` op ${marketOf(c.market)}` : ''}`, from, to, state: STATES[c.status] }
}

/** The same weeks with the switch the other way: the only honest measure of what adjusting did. */
export function compared(runs: Run[], run: Run): string {
  const twin = runOf(runs, run.risk, run.style, !run.adjust)
  if (!twin) return ''
  const other = percentOf(twin.report.net_return)
  const self = run.adjust ? run.report.net_return : twin.report.net_return
  const asked = run.adjust ? twin.report.net_return : run.report.net_return
  // half a tenth of a percent is what the page rounds away
  const verdict = Math.abs(self - asked) < 0.0005 ? 'maakte hier geen verschil' : self > asked ? 'kwam hier hoger uit, wat toeval kan zijn' : 'pakte hier slechter uit'
  return `${run.adjust ? 'Met alleen voorstellen, die niemand aannam,' : 'Met zelf bijstellen'} was het ${other}. Zelf bijstellen ${verdict}. Eén oefening bewijst niets.`
}

/** What adjusting did over all positions of the controls, counted from the runs. Never a promise, whichever way it goes. */
export function adjustingWords(runs: Run[]): string {
  const gaps = runs.filter((r) => r.adjust).flatMap((r) => {
    const twin = runOf(runs, r.risk, r.style, false)
    return twin ? [r.report.net_return - twin.report.net_return] : []
  })
  if (!gaps.length) return ''
  const worse = gaps.filter((g) => g < -0.0005).length
  const better = gaps.filter((g) => g > 0.0005).length
  if (worse > better) return `In deze oefening hielp het ${worse > gaps.length / 2 ? 'meestal ' : ''}niet: in ${worse} van de ${gaps.length} standen kwam hij lager uit dan met alleen voorstellen.`
  if (better > worse) return `In deze oefening kwam hij in ${better} van de ${gaps.length} standen hoger uit dan met alleen voorstellen. Dat kan toeval zijn.`
  return 'In deze oefening maakte het geen duidelijk verschil.'
}

/** Ending above holding in a falling market says something about the money that stayed out, not about his rules. */
export const besideHolding = (report: Report) => report.benchmark_return < 0 && report.net_return > report.benchmark_return
  ? 'Hij kwam hoger uit dan vasthouden doordat een deel van zijn geld buiten een dalende markt bleef. Dat bewijst niet dat zijn regels werken.'
  : ''
