import type { LabRow, Stamp, Timeframe, Verdict } from '../types'

export const VERDICT_LABEL: Record<Verdict, string> = { none: 'Geen bewijs', weak: 'Zwak bewijs', strong_so_far: 'Tot nu toe sterk bewijs' }
export const VERDICT_RANK: Record<Verdict, number> = { none: 0, weak: 1, strong_so_far: 2 }
export const TIMEFRAME: Record<Timeframe, string> = { '15m': '15 minuten', '1h': '1 uur', '4h': '4 uur', '1d': '1 dag' }
export const SIDE: Record<LabRow['side'], string> = { long: 'alleen long', long_short: 'long en short (gesimuleerd)' }
/** Fewer unseen trades than this is never evidence (contract: fixed rules for the verdict). */
export const MIN_TRADES = 30
/** Runs the lab by hand, from the folder `agents`; --post puts the results in the portal. */
export const LAB_COMMAND = 'python -m blackdivision.departments.trading.lab --post'

export const toMs = (at: Stamp) => (typeof at === 'string' ? Date.parse(at) : at < 1e12 ? at * 1000 : at)

const signed = (digits: number) => new Intl.NumberFormat('nl-NL', { style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: digits, maximumFractionDigits: digits })
const s1 = signed(1)
const s2 = signed(2)
const p1 = new Intl.NumberFormat('nl-NL', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })
const n2 = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 })
const DASH = '–'
const or = (format: (v: number) => string) => (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? DASH : format(v))
export const change = or((v) => s1.format(v))
export const change2 = or((v) => s2.format(v))
export const share = or((v) => p1.format(v))
export const number = or((v) => n2.format(v))
export const between = (i: [number, number] | null) => (i ? `${change2(i[0])} tot ${change2(i[1])}` : DASH)

const dayFormat = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Amsterdam' })
const shortFormat = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' })
const momentFormat = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' })
export const day = (at: Stamp) => dayFormat.format(toMs(at))
export const shortDay = (at: Stamp) => shortFormat.format(toMs(at))
export const moment = (at: Stamp) => momentFormat.format(toMs(at))

export type Currency = 'EUR' | 'USD'
export const currencyOf = (pair: string): Currency => (/USD$/.test(pair) ? 'USD' : 'EUR')
const money = (currency: Currency, digits: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: digits })
const PRICE = { EUR: [money('EUR', 0), money('EUR', 2)], USD: [money('USD', 0), money('USD', 2)] }
export const price = (v: number, currency: Currency = 'EUR') => PRICE[currency][v >= 1000 ? 0 : 1].format(v)

const PARAM: Record<string, string> = {
  fast: 'snel', slow: 'langzaam', lookback: 'terugkijken', entry: 'instap', exit: 'uitstap', period: 'periode',
  stop_atr: 'stop (× ATR)', target_r: 'doel (× risico)', rsi: 'RSI', low: 'ondergrens', width: 'bandbreedte', trend: 'trend', signal: 'signaal', until: 'instappen tot uur', after: 'candles wachten',
}
export const params = (p: LabRow['params']) => Object.entries(p).map(([k, v]) => `${PARAM[k] ?? k.replaceAll('_', ' ')} ${typeof v === 'number' ? n2.format(v) : v}`).join(', ')

export type SortKey = 'verdict' | 'name' | 'trades' | 'mean_trade' | 'net_return' | 'benchmark_return' | 'max_drawdown'
export type Sort = { key: SortKey; down: boolean }
export const SORTS: { key: SortKey; label: string }[] = [
  { key: 'verdict', label: 'Oordeel' }, { key: 'name', label: 'Regel' }, { key: 'trades', label: 'Trades' }, { key: 'mean_trade', label: 'Gemiddelde trade' },
  { key: 'net_return', label: 'Resultaat' }, { key: 'benchmark_return', label: 'Vasthouden' }, { key: 'max_drawdown', label: 'Diepste dal' },
]
export const isSortKey = (key: string | null): key is SortKey => SORTS.some((s) => s.key === key)

/** Empty values always go last. Equal verdicts: tests with enough trades first, then by the low end of the interval
 *  (the careful side of the evidence), so a few lucky trades never lead the list. */
export function sorted(rows: LabRow[], { key, down }: Sort): LabRow[] {
  const low = (r: LabRow) => r.interval?.[0] ?? -Infinity
  const weight = (a: LabRow, b: LabRow) =>
    VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict] || Math.min(a.trades, MIN_TRADES) - Math.min(b.trades, MIN_TRADES) || (low(a) === low(b) ? 0 : low(a) - low(b))
  return [...rows].sort((a, b) => {
    if (key === 'name') return a.name.localeCompare(b.name, 'nl') * (down ? -1 : 1)
    if (key === 'verdict') return weight(a, b) * (down ? -1 : 1)
    const [x, y] = [a[key], b[key]]
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
    return (x - y) * (down ? -1 : 1)
  })
}
