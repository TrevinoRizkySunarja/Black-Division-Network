import { DECKS, DECK_GAP, MODULES, deckTops, ramp, towerAngle, towerPosition, type DeptKey } from '../layout'

export const MAX_AGENTS = 12

/** Two agents per deck, read from the top deck down. More than six are spread over extra places on each deck. */
export function agentPlace(dept: DeptKey, index: number, total: number, lift: number[]) {
  const perDeck = Math.max(2, Math.ceil(total / (DECKS - 1)))
  const deck = DECKS - 2 - Math.floor(index / perDeck)
  const inRow = Math.min(perDeck, total - Math.floor(index / perDeck) * perDeck)
  const slot = index % perDeck
  const plan = MODULES[dept]
  // a deck of twin slabs has no middle to stand on
  const alone = plan.twin ? -plan.spread : 0
  const aside = inRow === 1 ? alone : (slot / (inRow - 1) - 0.5) * 2 * plan.spread
  const [dx, dz] = plan.shift?.[deck] ?? [0, 0]
  const x = dx + aside
  const z = dz + plan.front
  const a = towerAngle(dept)
  const [tx, ty, tz] = towerPosition(dept)
  return {
    x: tx + x * Math.cos(a) + z * Math.sin(a),
    y: ty + deckTops(dept)[deck] + lift[deck],
    z: tz - x * Math.sin(a) + z * Math.cos(a),
    /** -1 left, 0 middle, 1 right, as seen from outside */
    side: Math.sign(aside),
    deck,
    /** how far from the middle */
    reach: Math.abs(aside),
    /** 0..1: the node appears once its deck has room */
    shown: ramp(0.6, 1, (lift[deck + 1] - lift[deck]) / DECK_GAP),
  }
}
