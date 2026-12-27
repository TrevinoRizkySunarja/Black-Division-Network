import { TRADING } from '../names'
import type { LibraryName, Pattern, Source, StrategyInfo } from '../types'

export const LEARN = `${TRADING}/learn`

/** Every part of the learning material, in the order in which it is best read. */
export const PARTS: { path: LibraryName | 'calculators'; label: string; about: string }[] = [
  { path: 'basics', label: 'Basis', about: 'Korte lessen: wat traden is, hoe daytraden werkt, risico, je hoofd en belasting.' },
  { path: 'candles', label: 'Candles', about: 'Elk patroon getekend, met wat het boek belooft en wat wij maten.' },
  { path: 'strategies', label: 'Strategieën', about: 'Hoe elke regel in- en uitstapt, wanneer hij past en wanneer hij verliest.' },
  { path: 'prices', label: 'Koersen', about: 'Wat een koers is, waar hij vandaan komt en wat de afkortingen betekenen.' },
  { path: 'rugpulls', label: 'Rug pulls', about: 'Hoe oplichting met munten werkt, met een vragenlijst om een munt na te lopen.' },
  { path: 'brokers', label: 'Brokers', about: 'Welke er zijn, wie toezicht houdt en waar je op let.' },
  { path: 'courses', label: 'Cursussen', about: 'Waar bekende cursussen en afkortingen voor staan, en hoe je een slechte herkent.' },
  { path: 'videos', label: "Video's", about: 'Uitleg op YouTube, met waar je op moet letten.' },
  { path: 'ai', label: 'AI', about: 'Wat AI makkelijker maakt bij dit werk, en wat het niet kan.' },
  { path: 'services', label: 'Diensten', about: 'Wat we intern doen, wat in voorbereiding is en wat nooit.' },
  { path: 'assignments', label: 'Opdrachten', about: 'Oefenen met een vraag, een antwoord en uitleg.' },
  { path: 'calculators', label: 'Rekenhulp', about: 'Positiegrootte, kosten, risico tegen winst en herstel na verlies.' },
]
export const partOf = (path: string) => PARTS.find((p) => p.path === path)

export const CLAIM: Record<Pattern['claims'], string> = { up: 'omhoog', down: 'omlaag', undecided: 'geen kant' }
export const PATTERN_GROUP: Record<Pattern['group'], string> = { one: 'Eén candle', two: 'Twee candles', three: 'Drie candles', more: 'Meer candles' }
export const TREND: Record<Pattern['needs_trend'], string> = { up: 'na een stijging', down: 'na een daling', none: 'overal' }
export const KIND: Record<StrategyInfo['kind'], string> = { trend: 'Trend volgen', breakout: 'Uitbraak', reversion: 'Terugkeer', pattern: 'Patroon', passive: 'Vasthouden', other: 'Overig' }

/** Only a web address is ever a link; anything else in the material stays text. */
export const webUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : null)

/** A link of an assignment: a web page, or a place in this material written as "candles/hammer". */
export function linkOf(link: string | Source): { title: string; to?: string; href?: string } | null {
  const { title, url } = typeof link === 'string' ? { title: '', url: link } : link
  if (webUrl(url)) return { title: title || url.replace(/^https?:\/\/(www\.)?/i, ''), href: url }
  const [part, key] = url.replace(/^\/+/, '').replace(/^(portal\/company\/trading\/)?learn\//, '').split(/[/:#]/)
  const place = partOf(part)
  if (!place) return null
  const deep = key && /^[\w-]+$/.test(key) && ['basics', 'candles', 'strategies', 'assignments'].includes(part)
  return { title: title || (deep ? `${place.label}: ${key.replaceAll('_', ' ')}` : place.label), to: `${LEARN}/${part}${deep ? `/${key}` : ''}` }
}
