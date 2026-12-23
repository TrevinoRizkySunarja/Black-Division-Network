/** Where everything in the headquarters stands. Pure data and maths: no three.js here, so any page may import it. */

export type DeptKey =
  | 'sales' | 'deals' | 'marketing' | 'customer' | 'operations' | 'backoffice' | 'intelligence' | 'trading'
export type ToolKey = 'inbox' | 'crm' | 'calendar' | 'chat' | 'payments' | 'books' | 'files' | 'calls'

export const DEPARTMENTS: { key: DeptKey; name: string; line: string }[] = [
  { key: 'sales', name: 'Sales', line: 'Zoekt bedrijven die passen en bereidt het eerste contact voor.' },
  { key: 'deals', name: 'Deals', line: 'Brengt een prospect van demo naar getekende overeenkomst.' },
  { key: 'marketing', name: 'Marketing', line: 'Maakt posts die eerlijk laten zien wat de chatbot doet.' },
  { key: 'customer', name: 'Klant', line: 'Beantwoordt bezoekers dag en nacht uit de eigen kennisbank.' },
  { key: 'operations', name: 'Operatie', line: 'Zet nieuwe klanten live en houdt hun kennisbank bij.' },
  { key: 'backoffice', name: 'Backoffice', line: 'Regelt facturen, herinneringen, kosten en boekhouding.' },
  { key: 'intelligence', name: 'Intelligence', line: 'Levert de cijfers en het onderzoek achter elke beslissing.' },
  { key: 'trading', name: 'Trading (papier)', line: 'Oefent handelsregels met nepgeld en echte koersen.' },
]

export const TOOLS: { key: ToolKey; name: string }[] = [
  { key: 'inbox', name: 'Inbox' },
  { key: 'crm', name: 'CRM' },
  { key: 'calendar', name: 'Agenda' },
  { key: 'chat', name: 'Teamchat' },
  { key: 'payments', name: 'Betalingen' },
  { key: 'books', name: 'Boekhouding' },
  { key: 'files', name: 'Bestanden' },
  { key: 'calls', name: 'Telefonie' },
]

export const RING_RADIUS = 6
export const HALO_RADIUS = 3.1
export const HALO_HEIGHT = 7.35
export const CORE_HEIGHT = 6.3

/** Closed height of each tower. The silhouettes in hq/towerGeometry.ts are built to exactly these values. */
export const TOWER_HEIGHTS: Record<DeptKey, number> = {
  sales: 5.0,
  deals: 4.1,
  marketing: 4.5,
  customer: 3.3,
  operations: 3.2,
  backoffice: 2.7,
  intelligence: 4.7,
  trading: 4.2,
}

/** Angle around the vertical axis, 0 = towards +z. Half a step off, so the front view looks between two towers. */
export function towerAngle(key: DeptKey): number {
  const i = DEPARTMENTS.findIndex((d) => d.key === key)
  return ((i + 0.5) / DEPARTMENTS.length) * Math.PI * 2
}

export function towerPosition(key: DeptKey): [number, number, number] {
  const a = towerAngle(key)
  return [Math.sin(a) * RING_RADIUS, 0, Math.cos(a) * RING_RADIUS]
}

export function toolPosition(key: ToolKey): [number, number, number] {
  const i = TOOLS.findIndex((t) => t.key === key)
  const a = (i / TOOLS.length) * Math.PI * 2
  return [Math.sin(a) * HALO_RADIUS, HALO_HEIGHT, Math.cos(a) * HALO_RADIUS]
}

/** Every tower splits into this many decks when it opens; the agents stand on all but the top one. */
export const DECKS = 4
export const DECK_GAP = 0.8

const smooth = (t: number) => t * t * (3 - 2 * t)
export const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
/** 0 below a, 1 above b, eased in between. */
export const ramp = (a: number, b: number, t: number) => smooth(clamp01((t - a) / (b - a)))

/** How far a deck has risen. The gaps open from the top down, each a little after the one above it. */
export function deckLift(openness: number, deck: number): number {
  let lift = 0
  for (let gap = 1; gap <= deck; gap++) {
    const delay = (DECKS - 1 - gap) * 0.12
    lift += DECK_GAP * ramp(delay, delay + 0.76, clamp01(openness))
  }
  return lift
}
