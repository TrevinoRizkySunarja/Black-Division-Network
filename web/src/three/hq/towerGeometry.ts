import * as THREE from 'three'
import { DECKS, DEPARTMENTS, TOWER_HEIGHTS, towerAngle, towerPosition, type DeptKey } from '../layout'
import { Builder, clip, inset, middle, ngon, rect, scale, shift, turn, type Outline } from './builder'

/** What a surface is. The tower shader looks its material up by this number. */
export const PART = { body: 0, fin: 1, cap: 2, glass: 3, light: 4, trim: 5, strip: 6, collar: 7 } as const

/** `fins`: vertical blades in front of glass. `louvres`: horizontal ones. `solid`: closed wall with a slot window. */
type Skin = 'fins' | 'louvres' | 'solid'
type Volume = { outline: Outline; skin: Skin; spacing?: number; depth?: number }
type Storey = Volume[]
type Tower = {
  storeys: Storey[]
  /** outline of the plinth */
  foot: Outline
  /** the two status strips: position along the facade, and which side (1 = away from the core) */
  strips: [number, number][]
  crown?: (b: Builder, y: number) => void
}

const times = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))

/** Nine silhouettes, one language: thin slabs, set-back glass, blades. Local +z faces away from the core. */
const TOWERS: Record<DeptKey, Tower> = {
  // The tallest and slimmest: three setbacks towards a point.
  growth: {
    foot: rect(1.5, 1.5, 0.22),
    strips: [[0.12, 1], [-0.12, -1]],
    storeys: times(15, (i) => {
      const s = i < 6 ? 1.32 : i < 11 ? 1.06 : i < 14 ? 0.78 : 0.5
      return [{ outline: rect(s, s, s * 0.17), skin: 'fins', spacing: 0.17, depth: 0.07 }]
    }),
  },
  // Two covers and what joins them: twin slabs of different height with two bridges.
  books: {
    foot: rect(1.75, 1.6, 0.1),
    strips: [[-0.5, 1], [-0.5, -1]],
    storeys: times(12, (i) => {
      const left: Volume = { outline: shift(rect(0.6, 1.4, 0.06), -0.5, 0), skin: 'fins', spacing: 0.17 }
      const right: Volume = { outline: shift(rect(0.6, 1.4, 0.06), 0.5, 0), skin: 'fins', spacing: 0.17 }
      const bridge: Volume = { outline: rect(0.42, 0.62), skin: 'louvres' }
      const storey: Storey = [left]
      if (i < 9) storey.push(right)
      if (i === 4 || i === 7) storey.push(bridge)
      return storey
    }),
  },
  // A square plan that turns a few degrees per storey.
  ads: {
    foot: rect(1.55, 1.55, 0.14),
    strips: [[0, 1], [0, -1]],
    storeys: times(13, (i) => [
      { outline: turn(rect(1.2 - i * 0.018, 1.2 - i * 0.018, 0.14), i * 0.098), skin: 'fins', spacing: 0.2, depth: 0.05 },
    ]),
  },
  // A round, open drum with a waist: the public face of the company.
  chatbots: {
    foot: ngon(24, 1.02),
    strips: [[0.12, 1], [-0.12, -1]],
    storeys: times(9, (i) => {
      const r = [0.92, 0.88, 0.8, 0.74, 0.72, 0.76, 0.84, 0.92, 0.92][i]
      return [{ outline: ngon(24, r), skin: i === 4 ? 'louvres' : 'fins', spacing: 0.24, depth: 0.05 }]
    }),
  },
  // Long blocks stacked crosswise, like freight.
  software: {
    foot: rect(1.9, 1.7, 0.08),
    strips: [[0.3, 1], [-0.3, -1]],
    storeys: times(9, (i) => {
      const block = Math.floor(i / 3)
      const o = [rect(1.72, 1.02, 0.04), rect(1.02, 1.6, 0.04), rect(1.6, 0.92, 0.04)][block]
      return [{ outline: shift(o, [0.04, -0.16, 0.12][block], [-0.12, 0, -0.08][block]), skin: 'louvres' }]
    }),
  },
  // The archive: heavy, closed, stepped.
  admin: {
    foot: rect(2.0, 1.9, 0.06),
    strips: [[0.24, 1], [-0.24, -1]],
    storeys: times(8, (i) => {
      const s = [1.8, 1.8, 1.8, 1.5, 1.5, 1.2, 1.2, 0.86][i]
      return [{ outline: rect(s, s * 0.94, 0.05), skin: i === 3 || i === 5 ? 'fins' : 'solid', spacing: 0.12 }]
    }),
  },
  // A tapering hexagon with a mast.
  data: {
    foot: ngon(6, 1.06, Math.PI / 6),
    strips: [[0.1, 1], [-0.1, -1]],
    storeys: times(13, (i) => [
      { outline: ngon(6, 0.9 - i * 0.03, Math.PI / 6), skin: i % 4 === 3 ? 'louvres' : 'fins', spacing: 0.16, depth: 0.06 },
    ]),
    crown: (b, y) => {
      b.walls(ngon(6, 0.045), y, y + 1.15, ngon(6, 0.012))
      b.plate(ngon(12, 0.17), y + 0.34, y + 0.37, 0.006)
      b.plate(ngon(12, 0.11), y + 0.58, y + 0.605, 0.006)
    },
  },
  // A smooth, closed shell that narrows at the neck: no windows but one slit per storey.
  faceless: {
    foot: ngon(10, 0.96),
    strips: [[0, 1], [0, -1]],
    storeys: times(7, (i) => {
      const r = [0.7, 0.58, 0.58, 0.7, 0.82, 0.86, 0.64][i]
      return [{ outline: ngon(10, r), skin: 'solid' }]
    }),
  },
  // A wedge with a roof that rises to one sharp corner.
  trading: {
    foot: scale(wedge(), 1.14),
    strips: [[0.34, 1], [0, -1]],
    storeys: times(13, (i) => {
      const cut = i < 6 ? 9 : 0.62 - (i - 6) * 0.17
      return [{ outline: clip(wedge(), -0.35, 0.94, cut), skin: 'fins', spacing: 0.14, depth: 0.06 }]
    }),
  },
}

function wedge(): Outline {
  // a triangle with its corners cut, wide side out
  const t: Outline = [[0, -1.08], [0.98, 0.62], [-0.98, 0.62]]
  return clip(clip(clip(t, 0, -1, 0.98), 0.87, 0.5, 1.02), -0.87, 0.5, 1.02)
}

const SLAB = 0.06

function addVolume(b: Builder, tower: number, deck: number, v: Volume, y0: number, y1: number, seed: number) {
  const tag = (part: number) => { b.tag = [tower, deck, part, seed] }
  const glass = inset(v.outline, v.skin === 'solid' ? 0.03 : 0.1)
  const top = y0 + SLAB

  tag(PART.body)
  b.plate(v.outline, y0, top, 0.01)
  // the lit line of the floor above, tucked under its edge
  tag(PART.light)
  b.walls(inset(v.outline, 0.06), y1 - 0.022, y1 - 0.002)

  if (v.skin === 'solid') {
    const slot0 = y0 + (y1 - y0) * 0.62
    const slot1 = slot0 + 0.05
    tag(PART.body)
    b.walls(glass, top, slot0)
    b.walls(glass, slot1, y1)
    tag(PART.glass)
    b.walls(inset(glass, 0.035), slot0, slot1)
    return
  }
  tag(PART.glass)
  b.walls(glass, top, y1)

  if (v.skin === 'louvres') {
    tag(PART.fin)
    const n = 4
    for (let i = 0; i < n; i++) {
      const y = top + ((y1 - top) * (i + 0.6)) / n
      const o = inset(v.outline, 0.025)
      b.walls(o, y, y + 0.02)
      b.ring(inset(o, 0.05), o, y + 0.02)
      b.ring(inset(o, 0.05), o, y, false)
    }
    return
  }
  // vertical blades, centred on every edge
  const spacing = v.spacing ?? 0.16
  const depth = v.depth ?? 0.06
  const line = inset(v.outline, 0.02)
  tag(PART.fin)
  for (let i = 0; i < line.length; i++) {
    const [ax, az] = line[i]
    const [bx, bz] = line[(i + 1) % line.length]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 0.05) continue
    const ux = (bx - ax) / len
    const uz = (bz - az) / len
    const nx = uz
    const nz = -ux
    const count = Math.max(1, Math.round(len / spacing))
    for (let k = 0; k < count; k++) {
      const s = ((k + 0.5) / count) * len
      const hw = 0.009
      const p = (t: number, d: number, y: number): [number, number, number] => [
        ax + ux * (s + t) - nx * d, y, az + uz * (s + t) - nz * d,
      ]
      b.quad(p(-hw, 0, top), p(hw, 0, top), p(hw, 0, y1), p(-hw, 0, y1), [nx, 0, nz])
      b.quad(p(-hw, depth, top), p(-hw, 0, top), p(-hw, 0, y1), p(-hw, depth, y1), [-ux, 0, -uz])
      b.quad(p(hw, 0, top), p(hw, depth, top), p(hw, depth, y1), p(hw, 0, y1), [ux, 0, uz])
    }
  }
}

const deckOf = (i: number, n: number) => Math.min(DECKS - 1, Math.floor((i / n) * DECKS))
const PLINTH = 0.12

/** Height of the walkable top of each deck while closed; the agents stand here. The last one is the roof. */
export function deckTops(key: DeptKey): number[] {
  const n = TOWERS[key].storeys.length
  const h = (TOWER_HEIGHTS[key] - PLINTH) / n
  return times(DECKS, (d) => {
    let last = 0
    for (let i = 0; i < n; i++) if (deckOf(i, n) === d) last = i
    return PLINTH + (last + 1) * h
  })
}

/** The roof under the agents of a deck: its middle, how far apart two agents stand, and how far forward. */
export function deckPlan(key: DeptKey, deck: number): { x: number; z: number; spread: number; front: number; twin: boolean } {
  const { storeys } = TOWERS[key]
  let last = 0
  storeys.forEach((_, i) => { if (deckOf(i, storeys.length) === deck) last = i })
  const volumes = storeys[last].map((v) => middle(v.outline))
  if (volumes.length > 1) {
    // twin slabs: one agent on each
    return { x: 0, z: 0, spread: Math.max(...volumes.map((v) => Math.abs(v.x))), front: 0.3, twin: true }
  }
  const { x, z, r } = volumes[0]
  return { x, z, spread: Math.min(0.5, r * 0.66), front: r * 0.35, twin: false }
}

/** All nine towers in one geometry. */
export function buildTowers(): THREE.BufferGeometry {
  const b = new Builder()
  DEPARTMENTS.forEach(({ key }, t) => {
    const tower = TOWERS[key]
    const height = TOWER_HEIGHTS[key]
    const n = tower.storeys.length
    const h = (height - PLINTH) / n
    const [x, , z] = towerPosition(key)
    b.matrix.makeRotationY(towerAngle(key)).setPosition(x, 0, z)

    b.level = 0
    b.tag = [t, 0, PART.cap, 0]
    b.plate(tower.foot, 0, PLINTH, 0.025, false)
    b.tag = [t, 0, PART.trim, 0]
    b.walls(inset(tower.foot, -0.002), 0.03, 0.044)
    b.tag = [t, 0, PART.collar, 0]
    b.walls(inset(tower.foot, -0.045), 0.004, 0.02)
    b.ring(inset(tower.foot, -0.005), inset(tower.foot, -0.045), 0.02)

    tower.storeys.forEach((storey, i) => {
      b.level = (i + 0.5) / n
      const deck = deckOf(i, n)
      const y0 = PLINTH + i * h
      const next = tower.storeys[i + 1]
      storey.forEach((v, k) => {
        addVolume(b, t, deck, v, y0, y0 + h, i * 7 + k * 3)
        // a deck that can be lifted off, or a volume with nothing above it, needs a roof
        const lifted = !next || deckOf(i + 1, n) !== deck
        if (lifted || !next[k] || next[k].outline !== v.outline) {
          const roofed = lifted || !next[k]
          b.tag = [t, deck, roofed ? PART.cap : PART.body, i]
          b.plate(inset(v.outline, 0.004), y0 + h - 0.001, y0 + h + (roofed ? 0.035 : 0.004), 0.004)
          if (!next || (!next[k] && k === 0)) {
            b.tag = [t, deck, PART.trim, i]
            b.walls(inset(v.outline, 0.001), y0 + h + 0.008, y0 + h + 0.02)
            // parapet: a low rim around a set-back roof
            b.tag = [t, deck, PART.cap, i]
            const o = inset(v.outline, 0.02)
            b.walls(o, y0 + h, y0 + h + 0.09)
            b.ring(inset(o, 0.03), o, y0 + h + 0.09)
            const plan = middle(o)
            if (plan.r > 0.26) b.box(plan.x - 0.05, y0 + h, y0 + h + 0.13, plan.z - 0.04, 0.15, 0.11)
          }
        }
      })
    })
    b.level = 1
    b.tag = [t, DECKS - 1, PART.cap, 0]
    tower.crown?.(b, height)

    // status strips, one facing out and one facing the core, in one piece per storey so they follow every setback
    for (const [sx, sz] of tower.strips) {
      const out = Math.sign(sz)
      tower.storeys.forEach((storey, i) => {
        const front = reach(storey, sx, out)
        if (front < 0.05) return
        const y0 = PLINTH + i * h + SLAB + 0.012
        const y1 = PLINTH + (i + 1) * h - 0.012
        b.level = (i + 0.5) / n
        b.tag = [t, deckOf(i, n), PART.cap, 0]
        b.box(sx, y0 - 0.01, y1 + 0.01, out * (front + 0.002), 0.032, 0.02)
        b.tag = [t, deckOf(i, n), PART.strip, 0]
        b.box(sx, y0, y1, out * (front + 0.018), 0.012, 0.012)
      })
    }
  })
  return b.build()
}

/** Distance from the tower axis to its face at plan position x, towards +z or -z. */
function reach(storey: Storey, x: number, side: number): number {
  let far = 0
  for (const { outline } of storey) {
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]
      if ((p[0] - x) * (q[0] - x) > 0 || p[0] === q[0]) return
      const z = p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1])
      far = Math.max(far, z * side)
    })
  }
  return far
}
