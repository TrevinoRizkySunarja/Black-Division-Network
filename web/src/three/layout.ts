/** Where everything in the headquarters stands. Pure data and maths: no three.js here, so any page may import it. */

import { WORLDS, type WorldKey } from '../worlds/worlds'

/** The departments are the nine worlds of the site: same keys, names and order (worlds/worlds.ts). */
export type DeptKey = WorldKey
export type ToolKey = 'inbox' | 'crm' | 'calendar' | 'chat' | 'payments' | 'books' | 'files' | 'calls'

const ABOUT: Record<DeptKey, { short: string; line: string }> = {
  chatbots: { short: 'Chatbots', line: 'Beantwoordt bezoekers dag en nacht uit de eigen kennisbank.' },
  software: { short: 'Software', line: 'Ontwerpt en bouwt websites, apps en koppelingen.' },
  growth: { short: 'Marketing en sales', line: 'Zoekt uit wie er past en bereidt het eerste contact voor.' },
  admin: { short: 'Administratie', line: 'Brengt facturen, bestanden en terugkerend papierwerk op orde.' },
  ads: { short: 'Advertising', line: 'Maakt advertenties, met een bron achter elke claim.' },
  faceless: { short: 'Faceless', line: "Maakt video's zonder gezicht of stem van een echt persoon." },
  data: { short: 'Data', line: 'Haalt uit ruwe cijfers wat er speelt, en hoe zeker dat is.' },
  books: { short: 'Boeken', line: 'Maakt een boek klaar voor de winkel, van idee tot uitgave.' },
  trading: { short: 'Trading', line: 'Oefent handelsregels met nepgeld en echte koersen.' },
}

/** `short` is for the names in the 3D scene and other tight places. */
export const DEPARTMENTS: { key: DeptKey; name: string; short: string; line: string }[] =
  WORLDS.map(({ key, name }) => ({ key, name, ...ABOUT[key] }))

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
  chatbots: 3.3,
  software: 3.2,
  growth: 5.0,
  admin: 2.7,
  ads: 4.5,
  faceless: 3.8,
  data: 4.7,
  books: 4.1,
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
