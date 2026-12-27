import { ROLES } from '../../worlds/worlds'
import type { Candle, Check, Play } from './types'

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const numOrNull = (v: unknown): v is number | null => v === null || num(v)

function isCandle(v: unknown): v is Candle {
  return Array.isArray(v) && v.length >= 5 && v.slice(0, 5).every(num) && v[2] >= Math.max(v[1], v[4]) && v[3] <= Math.min(v[1], v[4])
}

/** One play from the file, or null when something in it does not add up: half a play is worse than none. */
export function asPlay(value: unknown): Play | null {
  const p = value as Play
  if (!p || !text(p.key) || !text(p.name) || !text(p.market) || !text(p.timeframe)) return null
  if (p.outcome !== 'win' && p.outcome !== 'loss') return null
  if (!Array.isArray(p.candles) || p.candles.length < 10 || !p.candles.every(isCandle)) return null
  const n = p.candles.length
  const at = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n
  if (!at(p.signal) || !at(p.entry?.i) || !at(p.exit?.i) || !num(p.entry.price) || !num(p.exit.price) || !num(p.net)) return null
  // the rule may never act on a candle that has not closed yet
  if (p.entry.i <= p.signal || p.exit.i < p.entry.i) return null
  if (!Array.isArray(p.checks) || p.checks.length === 0) return null
  const fine = (c: Check) => text(c.text) && at(c.from) && at(c.to) && c.from <= c.to && c.to <= p.signal && num(c.price) && ROLES.some((r) => r.key === c.bot)
  if (!p.checks.every(fine)) return null
  const lines = (Array.isArray(p.lines) ? p.lines : []).filter((l) => text(l?.name) && Array.isArray(l.values) && l.values.length === n && l.values.every(numOrNull))
  return { ...p, lines, stop: num(p.stop) ? p.stop : null, target: num(p.target) ? p.target : null }
}

/** Every strategy with its example that worked and the one that did not, in the order of the file. */
export type Choice = { key: string; name: string; win?: Play; loss?: Play }
export function choices(plays: Play[]): Choice[] {
  const all = new Map<string, Choice>()
  for (const play of plays) {
    const one = all.get(play.key) ?? { key: play.key, name: play.name }
    one[play.outcome] ??= play
    all.set(play.key, one)
  }
  return [...all.values()]
}

export const isLong = (p: Play) => (p.stop !== null ? p.stop < p.entry.price : p.target !== null ? p.target > p.entry.price : true)

/** The plays of the lab, made by agents/. The file is only fetched when a stage comes near the screen. */
export async function loadPlays(): Promise<Play[]> {
  const file: { plays: unknown[] } = (await import('../data/plays.json')).default
  return file.plays.map(asPlay).filter((p) => p !== null)
}
