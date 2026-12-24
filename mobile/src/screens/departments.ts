import type { DepartmentSummary, Role } from './types'

/** The five roles every department has, in the order a job goes round. */
export const ROLES: { key: Role; name: string; does: string }[] = [
  { key: 'tracker', name: 'Tracker', does: 'verzamelt wat bekend is' },
  { key: 'predictor', name: 'Predictor', does: 'schat in wat werkt' },
  { key: 'commander', name: 'Commander', does: 'beslist over het plan' },
  { key: 'maker', name: 'Maker', does: 'maakt het resultaat' },
  { key: 'reflector', name: 'Reflector', does: 'controleert het resultaat' },
]

type DepartmentMeta = { key: string; name: string; short: string; accent: string; hint: string | null }

/**
 * The nine departments in site order; same keys, names and accents as web/src/worlds/worlds.ts. `short` fits under a
 * tower on the map. `hint` helps to write a good assignment; trading has none, because it takes no assignments.
 */
export const DEPARTMENTS: DepartmentMeta[] = [
  { key: 'chatbots', name: 'AI-chatbots', short: 'Chatbots', accent: '#A6CF6A', hint: 'Noem het bedrijf, de vragen die klanten vaak stellen en wanneer een mens het overneemt.' },
  { key: 'software', name: 'Software en apps', short: 'Software', accent: '#5B9DFF', hint: 'Beschrijf wie het gebruikt, wat die persoon ermee doet en waar het op moet draaien.' },
  { key: 'growth', name: 'Research, marketing en sales', short: 'Marketing', accent: '#FF8A4C', hint: 'Noem je doelgroep, de regio en wat je al weet. Het team benadert niemand.' },
  { key: 'admin', name: 'Administratie', short: 'Administratie', accent: '#E3D6B4', hint: 'Beschrijf welk papierwerk het is, hoe het nu gaat en wat er vaak misgaat. Je krijgt geen belastingadvies.' },
  { key: 'ads', name: 'Advertising', short: 'Advertising', accent: '#FF4D6D', hint: 'Noem het aanbod, de doelgroep, het kanaal en het budget. Zet bij elke claim een bron.' },
  { key: 'faceless', name: 'Faceless media', short: 'Faceless', accent: '#9B7BFF', hint: 'Noem het onderwerp, het kanaal en de lengte. Er komt geen gezicht of stem van een echt persoon in.' },
  { key: 'data', name: 'Data-analyse en data science', short: 'Data', accent: '#63D8E6', hint: 'Stel de vraag die je wilt beantwoorden en plak de cijfers erbij. Het team kan geen bestanden openen.' },
  { key: 'books', name: 'Boekverkoop', short: 'Boeken', accent: '#F2B04A', hint: 'Noem het genre, de lezer, de taal en in welke winkel het boek komt.' },
  { key: 'trading', name: 'Trading (papier)', short: 'Papiertrading', accent: '#3DDC97', hint: null },
]

const find = (key: string) => DEPARTMENTS.find((d) => d.key === key)
export const departmentName = (key: string) => find(key)?.name ?? key
/** Accents are for lamps, bars and roofs next to a name, never for text: on the light theme some are too pale to read. */
export const accentOf = (d: Pick<DepartmentSummary, 'key' | 'accent'>, fallback: string) => d.accent ?? find(d.key)?.accent ?? fallback
export const roleName = (role: Role) => ROLES.find((r) => r.key === role)?.name ?? role
