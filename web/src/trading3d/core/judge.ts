import { percentOf, priceOf } from './format'
import { isLong } from './plays'
import type { Play } from './types'

export type Verdict = { kind: 'right' | 'entry' | 'early' | 'late'; title: string; text: string; /** conditions that were not met yet */ missing: number[] }

/** "Doe het zelf": the visitor points at the candle where the rule says yes. The answer is about this example only. */
export function judge(play: Play, guess: number): Verdict {
  const off = guess - play.signal
  if (off === 0) return { kind: 'right', title: 'Goed gezien.', text: 'Op deze candle is aan alle voorwaarden voldaan. Instappen gebeurt op de candle erna.', missing: [] }
  if (guess === play.entry.i) return { kind: 'entry', title: 'Bijna.', text: 'Dit is de candle waarop de regel instapt. Het signaal is de candle ervoor: pas als die dicht is, weet je het zeker.', missing: [] }
  if (off < 0) {
    const missing = play.checks.flatMap((c, i) => (c.to > guess ? [i] : []))
    const n = missing.length
    return { kind: 'early', title: 'Te vroeg.', text: `Het signaal kwam ${candles(-off)} later. Op jouw candle ${n === 1 ? 'stond nog één voorwaarde' : `stonden nog ${n} voorwaarden`} open.`, missing }
  }
  const next = play.candles[guess + 1]
  const price = next ? next[1] : play.candles[guess][4]
  const worse = (price / play.entry.price - 1) * (isLong(play) ? 1 : -1)
  const cost = Math.abs(worse) < 0.0005 ? 'De instapprijs was toen bijna gelijk.' : `Je stapt dan in voor ${priceOf(price, play.market)} in plaats van ${priceOf(play.entry.price, play.market)}: ${percentOf(Math.abs(worse)).replace('+', '')} ${worse > 0 ? 'slechter' : 'beter, maar dat kon je toen niet weten'}.`
  return { kind: 'late', title: 'Te laat.', text: `Het signaal was ${candles(off)} eerder. ${cost}`, missing: [] }
}
const candles = (n: number) => (n === 1 ? 'één candle' : `${n} candles`)
