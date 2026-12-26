/** Where everything in the base stands. Pure data and maths: no three.js here, so any page may import it. */

import { WORLDS, type WorldKey } from '../worlds/worlds'
import plan from './hq/plan.json'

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

type Vec3 = [number, number, number]
export type ModulePlan = {
  at: Vec3
  /** degrees, 0 = its front looks at the water (+z) */
  face: number
  height: number
  /** underside of each deck above its own ground */
  cuts: number[]
  /** half the distance between two agents on a deck, and how far they stand in front of the middle */
  spread: number
  front: number
  /** decks that stand a step aside: x and z of each */
  shift?: [number, number][]
  /** two slabs with a gap: nobody stands in the middle */
  twin?: boolean
}
export const MODULES = plan.modules as unknown as Record<DeptKey, ModulePlan>

/** Every module stands within this distance of the middle of the main deck. */
export const RING_RADIUS = 8.2
/** The ring of receivers in the mast: one per tool. */
export const HALO_CENTRE: [number, number] = [plan.mast.at[0], plan.mast.at[2]]
export const HALO_RADIUS = plan.mast.radius
export const HALO_HEIGHT = plan.mast.ring
/** The gate of the command post: the middle of the light the film flies into, and the roof above it. */
export const CORE: Vec3 = [plan.core.at[0], plan.core.at[1] + plan.core.height / 2, plan.core.at[2]]
export const CORE_HEIGHT = plan.core.roof
export const WATER_LEVEL = plan.water

/** Closed height of each module above its own ground; studio/base.py builds them to exactly these values. */
export const TOWER_HEIGHTS = Object.fromEntries(
  DEPARTMENTS.map(({ key }) => [key, MODULES[key].height]),
) as Record<DeptKey, number>

/** The way the front of a module looks: angle around the vertical axis, 0 = towards +z, the water. */
export const towerAngle = (key: DeptKey): number => (MODULES[key].face * Math.PI) / 180

/** The middle of a module on its own ground. The terraces near the rock lie higher than the main deck. */
export const towerPosition = (key: DeptKey): Vec3 => [...MODULES[key].at]

export function toolPosition(key: ToolKey): Vec3 {
  const i = TOOLS.findIndex((t) => t.key === key)
  const a = (i / TOOLS.length) * Math.PI * 2
  return [HALO_CENTRE[0] + Math.sin(a) * HALO_RADIUS, HALO_HEIGHT, HALO_CENTRE[1] + Math.cos(a) * HALO_RADIUS]
}

/** Every module splits into this many decks when it opens; the agents stand on all but the top one. */
export const DECKS = 4
export const DECK_GAP = 0.7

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

/** Height of the floor on top of each deck above the module's ground, while closed. The last one is the roof. */
export const deckTops = (key: DeptKey): number[] => {
  const { cuts, height } = MODULES[key]
  // the floor lies in a rim, under a dark seam (studio/base.py, section)
  return [...cuts.slice(1).map((y) => y - 0.082), height]
}
