import type { Play } from './types'

const SPACE = '\u00a0'
const SIGN: Record<string, string> = { EUR: '€', USD: '$' }

export const priceOf = (value: number, market: string) => {
  const sign = SIGN[market.split('/')[1]] ?? ''
  const digits = Math.abs(value) >= 1000 ? 0 : Math.abs(value) >= 1 ? 2 : 4
  const number = value.toLocaleString('nl-NL', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return sign ? sign + SPACE + number : number
}

/** With a sign in front, because the sign is the message. */
export const percentOf = (share: number) => {
  const text = Math.abs(share * 100).toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  // what rounds to nothing has no direction
  return `${Number(text.replace(',', '.')) === 0 ? '' : share > 0 ? '+' : '−'}${text}%`
}

const ms = (time: number) => (time > 1e11 ? time : time * 1000)
export const dateOf = (time: number, withTime = false) =>
  new Date(ms(time)).toLocaleString('nl-NL', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Amsterdam', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })

const FRAMES: Record<string, string> = { '15m': 'candles van 15 minuten', '1h': 'candles van 1 uur', '4h': 'candles van 4 uur', '1d': 'candles van 1 dag' }
export const frameOf = (timeframe: string) => FRAMES[timeframe] ?? timeframe

/** Shares on Kraken are tokens; say so wherever their name stands. */
export const marketOf = (market: string) => (/x\/USD$/.test(market) ? `${market} (aandelen-token, geen aandeel)` : market)

export const periodOf = (play: Play) => `${dateOf(play.candles[0][0])} tot ${dateOf(play.candles[play.candles.length - 1][0])}`

const REASONS: Record<string, string> = {
  stop: 'De stop werd geraakt', target: 'Het doel werd gehaald', signal: 'De regel zei: eruit', rule: 'De regel zei: eruit', end: 'Einde van de meting', time: 'De tijd was om',
}
export const reasonOf = (reason: string) => REASONS[reason] ?? reason.charAt(0).toUpperCase() + reason.slice(1)
