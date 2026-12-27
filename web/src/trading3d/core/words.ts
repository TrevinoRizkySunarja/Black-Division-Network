import { dateOf, frameOf, marketOf, percentOf, periodOf, priceOf, reasonOf } from './format'
import type { Step } from './timeline'
import type { Play } from './types'

export const DISCLAIMER = 'Papier, geen echt geld, geen advies.'
const INTRADAY = /^\d+(m|h)$/

/** What the page says at every step. The picture never says more than this. */
export function wordsOf(play: Play, step: Step): { title: string; text: string } {
  const price = (p: number) => priceOf(p, play.market)
  const when = (i: number) => dateOf(play.candles[i][0], INTRADAY.test(play.timeframe))
  switch (step.kind) {
    case 'market':
      return { title: play.market, text: `${marketOf(play.market)}, ${frameOf(play.timeframe)}, ${periodOf(play)}. De verkenners zien alleen wat er toen al was.` }
    case 'check':
      return { title: `Voorwaarde ${step.check + 1}`, text: `${play.checks[step.check].text}.`.replace(/\.\.$/, '.') }
    case 'plan': {
      const parts = [`Instap op de volgende candle, voor ${price(play.entry.price)}.`]
      parts.push(play.stop === null ? 'Deze regel heeft geen vaste stop.' : `Stop op ${price(play.stop)}.`)
      parts.push(play.target === null ? 'Een vast doel is er niet. De regel zegt zelf wanneer het klaar is.' : `Doel op ${price(play.target)}.`)
      return { title: 'Het plan, vooraf', text: parts.join(' ') }
    }
    case 'run':
      return { title: 'En nu wachten', text: 'De rest van de candles komt erbij. Aan het plan verandert niets meer.' }
    case 'end':
      return {
        title: `${play.outcome === 'win' ? 'Gewonnen' : 'Verloren'}: ${percentOf(play.net)} na kosten`,
        text: `${reasonOf(play.exit.reason).replace(/\.$/, '')}. Uitgestapt op ${when(play.exit.i)}, voor ${price(play.exit.price)}. Eén keer zegt niets over de volgende keer.`,
      }
  }
}

/** The four prices of a candle, for the card and for a screen reader. */
export function candleWords(play: Play, i: number) {
  const [time, open, high, low, close] = play.candles[i]
  const p = (v: number) => priceOf(v, play.market)
  return { when: dateOf(time, INTRADAY.test(play.timeframe)), rows: [['Open', p(open)], ['Hoogste', p(high)], ['Laagste', p(low)], ['Slot', p(close)]] as [string, string][], up: close >= open }
}
