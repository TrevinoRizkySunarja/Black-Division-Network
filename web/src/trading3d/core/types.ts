import type { Role } from '../../worlds/worlds'

/** time (s), open, high, low, close */
export type Candle = [number, number, number, number, number]
export type Check = { text: string; from: number; to: number; price: number; ok: boolean; bot: Role }
/** One trade of the past, made by agents/ (docs: trading-indepth design, section 6). */
export type Play = {
  key: string
  name: string
  market: string
  timeframe: string
  outcome: 'win' | 'loss'
  candles: Candle[]
  lines: { name: string; values: (number | null)[] }[]
  /** the candle on which the rule says yes; the entry is on a later one */
  signal: number
  entry: { i: number; price: number }
  stop: number | null
  target: number | null
  exit: { i: number; price: number; reason: string }
  /** after costs, as a share of the stake */
  net: number
  checks: Check[]
}
