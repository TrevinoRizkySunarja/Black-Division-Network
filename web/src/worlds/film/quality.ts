/** What a tier costs. The engine reads these; nothing else decides about quality. */
export type Tier = {
  pixelRatio: number
  /** MSAA samples of the scene targets */
  samples: number
  /** real refraction in glass, one extra render of the scene */
  refraction: boolean
  /** levels of the bloom pyramid */
  bloom: number
  /** share of the loose parts and points that is drawn */
  particles: number
  shadows: boolean
}
export const TIERS: Tier[] = [
  { pixelRatio: 1, samples: 0, refraction: false, bloom: 3, particles: 0.35, shadows: false },
  { pixelRatio: 1.35, samples: 2, refraction: false, bloom: 4, particles: 0.6, shadows: false },
  { pixelRatio: 1.5, samples: 4, refraction: true, bloom: 5, particles: 0.8, shadows: true },
  { pixelRatio: 2, samples: 4, refraction: true, bloom: 5, particles: 1, shadows: true },
]

export type Device = { coarse: boolean; cores: number; memory: number }
export function firstTier({ coarse, cores, memory }: Device): number {
  const weak = cores <= 4 || memory <= 4
  if (coarse) return weak ? 0 : 1
  return weak ? 2 : 3
}

const WINDOW = 45
const SLOW = 23 // ms: under about 43 frames a second
const FAST = 14
const PATIENCE = 8 // calm windows before trying a heavier tier
const UNWATCHABLE = 90 // ms, on the lightest tier

/** Watches frame times. `frame` returns true when the tier has just changed. */
export function createGovernor(start: number) {
  let tier = start
  // refraction and shadows are other shaders, and making those in the middle of the film would stop it for a second
  const above = TIERS[start + 1]
  let ceiling = above && above.refraction === TIERS[start].refraction && above.shadows === TIERS[start].shadows ? start + 1 : start
  let times: number[] = []
  let calm = 0
  let skip = 0
  let long = 0
  let hopeless = false
  return {
    get tier() { return tier },
    /** true when even the lightest tier is a slide show: the page is better off with its stills */
    get hopeless() { return hopeless },
    frame(ms: number): boolean {
      // a hidden tab, a breakpoint or a sleeping laptop is not a slow frame
      // unless they keep coming
      long = ms > 400 ? long + 1 : 0
      if (ms > 400 && long < 4) { times = []; return false }
      // changing buffers costs a few frames of its own
      if (skip > 0) { skip--; return false }
      times.push(ms)
      if (times.length < (long ? 6 : WINDOW)) return false
      const median = times.sort((a, b) => a - b)[times.length >> 1]
      times = []
      hopeless = tier === 0 && median > UNWATCHABLE
      if (median > SLOW && tier > 0) {
        tier--
        ceiling = tier
        calm = 0
        skip = 12
        return true
      }
      calm = median < FAST ? calm + 1 : 0
      if (calm >= PATIENCE && tier < ceiling) {
        tier++
        calm = 0
        skip = 12
        return true
      }
      return false
    },
  }
}
