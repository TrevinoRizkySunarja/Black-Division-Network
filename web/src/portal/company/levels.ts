import type { Level } from '../types'

export const LEVELS: Level[] = ['view', 'edit', 'lead']
export const LEVEL_LABEL: Record<Level, string> = { view: 'Meekijken', edit: 'Meewerken', lead: 'Leiden' }
export const NO_LEVEL = 'Geen toegang'
export const LEVEL_HELP: Record<Level, string> = {
  view: 'leest alles in de afdeling',
  edit: 'meekijken, plus het bord, bestanden, kennis, een concept voor de website en opdrachten starten',
  lead: 'meewerken, plus opdrachten keuren, de websitetekst publiceren en het handboek schrijven',
}

/** Does this level reach at least `min`? */
export const reaches = (level: Level | null | undefined, min: Level) => !!level && LEVELS.indexOf(level) >= LEVELS.indexOf(min)
