import type { Timeframe } from '../types'
import { TIMEFRAME, params as paramWords } from '../lab/lab'
import type { ChangeStatus, JobStatus, LogKind, PilotStatus, Settings, Style, Value } from './types'
import type { Tone } from '../ui'

export const TRADING = '/portal/company/trading'

type Param = { key: string; label: string; min: number; max: number; step: number; start: number }
const whole = (key: string, label: string, start: number, min = 2, max = 200): Param => ({ key, label, min, max, step: 1, start })
const part = (key: string, label: string, start: number, min = 0.5, max = 6): Param => ({ key, label, min, max, step: 0.1, start })
type Rule = { key: string; name: string; does: string; params: Param[]; intraday?: true }

/** The rules the lab and the Pilot know (agents: trading/lab/strategies.py). The words of the API win where it sends them. */
export const RULES: Rule[] = [
  { key: 'ema_trend', name: 'EMA-trend', does: 'Koopt als het snelle gemiddelde boven het trage staat.', params: [whole('fast', 'Snel gemiddelde', 10), whole('slow', 'Traag gemiddelde', 50)] },
  { key: 'donchian', name: 'Donchian-uitbraak', does: 'Koopt boven de hoogste koers van de laatste candles.', params: [whole('entry', 'Candles voor de instap', 20), whole('exit', 'Candles voor de uitstap', 10)] },
  { key: 'momentum', name: 'Momentum', does: 'Koopt als de koers hoger staat dan een vast aantal candles terug.', params: [whole('lookback', 'Candles terugkijken', 20)] },
  { key: 'rsi_pullback', name: 'RSI-terugval', does: 'Koopt een korte dip in een stijgende trend.', params: [whole('rsi', 'RSI-periode', 7), whole('low', 'Ondergrens van de RSI', 30, 5, 50), whole('trend', 'Trendgemiddelde', 100)] },
  { key: 'bollinger', name: 'Bollinger-terugkeer', does: 'Koopt onder de onderste band en stapt uit bij het gemiddelde.', params: [whole('period', 'Periode', 20), part('width', 'Breedte van de band', 2)] },
  { key: 'desk_entry', name: 'Entry-regel van de desk', does: 'De regel van de desk, met een vaste stop en een vast doel.', params: [] },
  { key: 'macd', name: 'MACD-kruising', does: 'Koopt als de MACD boven zijn signaallijn komt.', params: [whole('fast', 'Snel gemiddelde', 12), whole('slow', 'Traag gemiddelde', 26), whole('signal', 'Signaallijn', 9)] },
  { key: 'supertrend', name: 'Supertrend', does: 'Volgt de trend met een kanaal dat met de beweging meegroeit.', params: [whole('period', 'Periode', 10), part('width', 'Breedte van het kanaal (× ATR)', 3)] },
  { key: 'keltner', name: 'Keltner-uitbraak', does: 'Koopt als de koers uit een kanaal rond het gemiddelde breekt.', params: [whole('period', 'Periode', 20), part('width', 'Breedte van het kanaal (× ATR)', 2)] },
  { key: 'opening_range', name: 'Openingsuitbraak', does: 'Koopt boven het eerste uur van de dag en is aan het eind van de dag klaar.', params: [part('target_r', 'Doel (× risico)', 2, 0.5, 10), whole('until', 'Uren na de opening dat hij nog instapt', 6, 2, 23)], intraday: true },
  { key: 'vwap_reversion', name: 'VWAP-terugkeer', does: 'Koopt ver onder de gemiddelde prijs van de dag.', params: [part('width', 'Afstand tot het gemiddelde', 2), whole('after', 'Candles wachten na de opening', 4, 1, 50)], intraday: true },
  { key: 'inside_bar', name: 'Inside bar met de trend', does: 'Koopt de uitbraak uit een kleine candle, met de trend mee.', params: [whole('trend', 'Trendgemiddelde', 50), part('target_r', 'Doel (× risico)', 2, 0.5, 10)] },
  { key: 'engulfing_trend', name: 'Omhelzing met de trend', does: 'Koopt na een candle die de vorige helemaal omvat, met de trend mee.', params: [whole('trend', 'Trendgemiddelde', 50), part('target_r', 'Doel (× risico)', 2, 0.5, 10)] },
  { key: 'turtle', name: 'Turtle', does: 'Uitbraak zoals Donchian, met een stop op afstand van de beweging.', params: [whole('entry', 'Candles voor de instap', 20), whole('exit', 'Candles voor de uitstap', 10), part('stop_atr', 'Stop (× ATR)', 2)] },
]
export const ruleOf = (key: string) => RULES.find((r) => r.key === key)
export const ruleName = (key: string | null) => (key === null ? 'geen regel' : (ruleOf(key)?.name ?? key.replaceAll('_', ' ')))

export type Market = { key: string; name: string; kind: 'crypto' | 'stocks' }
export const MARKETS: Market[] = [
  { key: 'BTC/EUR', name: 'Bitcoin', kind: 'crypto' }, { key: 'ETH/EUR', name: 'Ether', kind: 'crypto' },
  { key: 'AAPLx/USD', name: 'Apple', kind: 'stocks' }, { key: 'NVDAx/USD', name: 'Nvidia', kind: 'stocks' }, { key: 'TSLAx/USD', name: 'Tesla', kind: 'stocks' },
  { key: 'SPYx/USD', name: 'S&P 500', kind: 'stocks' }, { key: 'QQQx/USD', name: 'Nasdaq-100', kind: 'stocks' },
]
const pairOf = (market: string) => market.replace('-', '/')
export const isToken = (market: string) => pairOf(market).endsWith('x/USD')
export const marketName = (market: string) => MARKETS.find((m) => m.key === pairOf(market))?.name ?? market
/** A token follows a share and is not one; that is said wherever it appears. */
export const marketLabel = (market: string) => (isToken(market) ? `${pairOf(market)} (${marketName(market)}, aandelen-token)` : pairOf(market))
export const TOKEN_NOTE = 'Een aandelen-token volgt de koers van een aandeel of indexfonds, maar is geen aandeel. Er is weinig handel buiten de Amerikaanse beurstijden. Het verschil tussen euro en dollar telt nergens mee.'

export const FRAMES: Timeframe[] = ['15m', '1h', '4h', '1d']
/** What the lab can test for a rule on a market. */
export const framesFor = (rule: string, market: string): Timeframe[] =>
  FRAMES.filter((f) => (isToken(market) ? f === '1h' || f === '1d' : true) && (!ruleOf(rule)?.intraday || f === '15m' || f === '1h'))
export { TIMEFRAME }

export const STYLES: { key: Style; name: string; does: string }[] = [
  { key: 'day', name: 'Daytraden', does: 'Kijkt elk kwartier; bij aandelen-tokens elk uur. Veel trades, dus veel kosten.' },
  { key: 'swing', name: 'Swing', does: 'Kijkt elke 4 uur; bij aandelen-tokens elke dag. Een positie blijft dagen open.' },
  { key: 'position', name: 'Positie', does: 'Kijkt één keer per dag. Weinig trades, en een positie kan weken blijven.' },
]
export const styleName = (key: Style) => STYLES.find((s) => s.key === key)?.name ?? key

export const PILOT_STATUS: Record<PilotStatus, string> = { trading: 'handelt', waiting: 'wacht', day_stop: 'klaar voor vandaag', stopped: 'gestopt' }
export const PILOT_TONE: Record<PilotStatus, Tone> = { trading: 'ok', waiting: 'soft', day_stop: 'warn', stopped: 'danger' }
export const JOB_STATUS: Record<JobStatus, string> = { queued: 'in de wacht', running: 'bezig', done: 'klaar', failed: 'mislukt' }
export const JOB_TONE: Record<JobStatus, Tone> = { queued: 'soft', running: 'ok', done: 'soft', failed: 'danger' }
export const CHANGE_STATUS: Record<ChangeStatus, string> = { applied: 'doorgevoerd', proposed: 'wacht op een keuze', accepted: 'aangenomen', rejected: 'afgewezen' }
export const CHANGE_TONE: Record<ChangeStatus, Tone> = { applied: 'soft', proposed: 'warn', accepted: 'ok', rejected: 'muted' }
const KIND: Record<string, string> = {
  switch_rule: 'Andere regel', lower_risk: 'Minder risico', raise_risk: 'Weer iets meer risico', pause_market: 'Markt gepauzeerd', resume_market: 'Markt weer aan',
  fewer_trades: 'Minder vaak handelen', settings: 'Instellingen veranderd',
}
export const changeName = (kind: string) => KIND[kind] ?? kind.replaceAll('_', ' ')
export const LOG_KIND: Record<LogKind, string> = {
  look: 'gekeken', skip: 'overgeslagen', open: 'geopend', close: 'gesloten', stop: 'stop geraakt', review: 'teruggekeken', change: 'aangepast', halt: 'gestopt',
}

const n = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 4 })
/** A share of the money at risk: the Pilot halves it, so 0.125% has to stay 0.125%. */
const percent = new Intl.NumberFormat('nl-NL', { style: 'percent', maximumFractionDigits: 3 })
export const riskText = (v: number) => percent.format(v)
const WORD: Record<string, string> = {
  active: 'aan', paused: 'gepauzeerd', cash: 'aan de kant', risk: 'risico per trade', risk_per_trade: 'risico per trade', timeframe: 'candle', rule: 'regel', params: 'instelling', state: 'stand',
}
/** What a change was or became, in words. Rules, candles and shares of the money keep their own way of writing. */
export function valueText(value: Value, kind = ''): string {
  if (value === null || value === '') return 'niets'
  if (typeof value === 'boolean') return value ? 'aan' : 'uit'
  if (typeof value === 'number') return /risk/.test(kind) ? percent.format(value) : n.format(value)
  if (typeof value === 'string') return ruleOf(value)?.name ?? (Object.hasOwn(TIMEFRAME, value) ? `candles van ${TIMEFRAME[value as Timeframe]}` : (WORD[value] ?? value))
  if (Array.isArray(value)) return value.map((v) => valueText(v, kind)).join(', ')
  return Object.entries(value).map(([k, v]) => {
    if (k === 'rule' || k === 'strategy' || k === 'name') return valueText(v)
    if (k === 'params' && v && typeof v === 'object' && !Array.isArray(v)) return paramWords(v as Record<string, number>)
    return `${WORD[k] ?? k.replaceAll('_', ' ')} ${valueText(v, k)}`
  }).filter(Boolean).join(', ')
}

type Risk = Pick<Settings, 'risk_per_trade' | 'max_exposure' | 'max_positions' | 'daily_loss' | 'max_drawdown'>
/** Three starting points. They only set the risk; the rest of the settings stays as it is. */
export const PRESETS: { key: string; name: string; does: string; risk: Risk }[] = [
  { key: 'careful', name: 'Voorzichtig', does: 'Kleine posities, snel stoppen.', risk: { risk_per_trade: 0.0025, max_exposure: 0.25, max_positions: 2, daily_loss: 0.01, max_drawdown: 0.08 } },
  { key: 'normal', name: 'Gewoon', does: 'De middenweg.', risk: { risk_per_trade: 0.005, max_exposure: 0.5, max_positions: 3, daily_loss: 0.02, max_drawdown: 0.15 } },
  { key: 'wide', name: 'Ruim', does: 'Grotere posities, grotere dalen.', risk: { risk_per_trade: 0.01, max_exposure: 1, max_positions: 5, daily_loss: 0.04, max_drawdown: 0.25 } },
]
export const presetOf = (s: Settings) => PRESETS.find((p) => (Object.keys(p.risk) as (keyof Risk)[]).every((k) => Math.abs(p.risk[k] - s[k]) < 1e-9))?.key ?? null

export type Range = [min: number, max: number]
const RANGES: Record<keyof Risk | 'budget', Range> = {
  budget: [1000, 100_000], risk_per_trade: [0.0025, 0.01], max_exposure: [0.1, 1], max_positions: [1, 6], daily_loss: [0.01, 0.05], max_drawdown: [0.05, 0.3],
}
/** The limits of the server win: [min, max] or {min, max}. */
export function rangeOf(limits: Record<string, unknown> | undefined, key: keyof typeof RANGES): Range {
  const own = limits?.[key]
  const [min, max] = Array.isArray(own) ? own : own && typeof own === 'object' ? [(own as Record<string, unknown>).min, (own as Record<string, unknown>).max] : []
  return typeof min === 'number' && typeof max === 'number' ? [min, max] : RANGES[key]
}
