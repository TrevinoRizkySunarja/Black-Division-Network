import type { LabSummary, Verdict } from './types'
import type { Tone } from './ui'

/** No green for a good result: this is evidence about paper trades, nothing to celebrate. */
export const VERDICTS: Record<Verdict, { label: string; tone: Tone; means: string }> = {
  strong_so_far: { label: 'Tot nu toe sterk bewijs', tone: 'text', means: 'De regel hield stand op koersen die hij niet kende. Dat zegt niet dat het zo blijft.' },
  weak: { label: 'Zwak bewijs', tone: 'warn', means: 'Er zit misschien iets in, maar toeval is nog niet uitgesloten.' },
  none: { label: 'Geen bewijs', tone: 'muted', means: 'Er is geen voordeel aangetoond.' },
}
export const VERDICT_ORDER: Verdict[] = ['strong_so_far', 'weak', 'none']

export const TIMEFRAME: Record<LabSummary['timeframe'], string> = { '1h': '1 uur', '4h': '4 uur', '1d': '1 dag' }
export const sideOf = (side: LabSummary['side']) => (side === 'long_short' ? 'long en short (gesimuleerd)' : 'alleen long')

const nl = (n: number, digits: number) => n.toFixed(digits).replace('.', ',')
export const UNKNOWN = 'niet te berekenen'

/** A result as a percentage with a sign, so a gain and a loss read equally loud: "+3,1%", "-0,4%", "0%". */
export function signed(fraction: number | null | undefined, digits = 1): string {
  if (fraction === null || fraction === undefined || !Number.isFinite(fraction)) return UNKNOWN
  const text = nl(Math.abs(fraction) * 100, digits).replace(/,0+$/, '')
  if (text === '0' || /^0,0+$/.test(text)) return '0%'
  return `${fraction < 0 ? '-' : '+'}${text}%`
}
export const plain = (n: number | null | undefined, digits = 2) => (n === null || n === undefined || !Number.isFinite(n) ? UNKNOWN : nl(n, digits))

const two = (n: number) => String(n).padStart(2, '0')
export function day(time: number | string): string {
  const d = new Date(toMs(time))
  return Number.isNaN(d.getTime()) ? '' : `${two(d.getDate())}-${two(d.getMonth() + 1)}-${d.getFullYear()}`
}

/** The lab sends exchange time in seconds; milliseconds and ISO are read too. */
export function toMs(time: number | string): number {
  if (typeof time === 'string' && !/^\d+$/.test(time)) return Date.parse(time)
  const n = Number(time)
  return n < 1e12 ? n * 1000 : n
}

/** The evidence as sentences, in the order in which they matter. */
export function evidence(r: LabSummary): { title: string; text: string }[] {
  const lines = [
    {
      title: 'Hoe is dit getest?',
      text: `De instellingen zijn gekozen op oudere koersen en daarna getest op een periode die de regel nog niet kende. Alleen die onbekende perioden tellen mee: ${day(r.from)} tot ${day(r.to)}.`,
    },
    {
      title: 'Hoeveel trades?',
      text: `${r.trades} trades${r.win_rate === null ? '' : `, waarvan ${plain(r.win_rate * 100, 0)}% met winst sloot`}.${r.trades < 30 ? ' Met minder dan 30 trades valt er niets te bewijzen.' : ''}`,
    },
  ]
  if (r.interval && r.trades >= 30) { // from fewer trades the range comes out far too narrow
    const [low, high] = r.interval
    lines.push({
      title: 'Kan het toeval zijn?',
      text: `Een trade leverde na kosten gemiddeld ${signed(r.mean_trade, 2)} op. Het echte gemiddelde ligt waarschijnlijk tussen ${signed(low, 2)} en ${signed(high, 2)} (90%-interval). ${
        low <= 0 && high >= 0 ? 'Nul ligt daar ook tussen, dus toeval is niet uitgesloten.' : low > 0 ? 'Nul ligt daar niet tussen.' : 'Dat hele gebied is verlies.'
      }`,
    })
  }
  lines.push(
    { title: 'Hoeveel is er geprobeerd?', text: `${r.combinations} combinaties van instellingen. Wie veel probeert, vindt altijd iets dat goed lijkt; het oordeel houdt daar rekening mee.` },
    {
      title: 'Wat was de diepste daling?',
      text: `De strategie zakte op het slechtste moment ${plain(r.max_drawdown * 100, 1)}% onder de top. Kopen en vasthouden zakte ${plain(r.benchmark_drawdown * 100, 1)}%.`,
    },
    { title: 'Welke kosten zijn meegeteld?', text: 'Bij elke koop en verkoop 0,25% en de helft van het verschil tussen bied- en laatkoers. Instappen gebeurt op de opening van de volgende candle.' },
    { title: 'Voor de liefhebber', text: `Winstfactor ${plain(r.profit_factor)} (winst gedeeld door verlies; onder 1 is verlies). Sharpe ${plain(r.sharpe)} (rendement per eenheid schommeling).` },
  )
  return lines
}
