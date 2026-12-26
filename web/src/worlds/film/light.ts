import { mix, ramp } from './curve'

/**
 * How a world is found. First there is only the dark shape and a thin edge of light; a cold beam searches from left to
 * right and lights the word on its way; when it has the object, the object wakes in its own colour. Everything follows
 * from `w`, screens since the world began (negative while it is still coming in), so scrolling back loses it again.
 */
export type Light = {
  /** 0..1: where the beam looks, from far left to the object */
  sweep: number
  /** 0..1: how strong the beam is; it is gone once the object is awake */
  beam: number
  /** 0..1: the edge of light behind the object, the first thing there is to see */
  rim: number
  /** 0..1: colour, glow and reflections */
  wake: number
  /** 0..1: the word, letter by letter */
  word: number
}
export const wordAt = (w: number) => ramp(-0.44, 0.14, w)
export function lightAt(w: number): Light {
  return {
    sweep: ramp(-0.5, -0.02, w),
    beam: ramp(-0.62, -0.4, w) * mix(1, 0.18, ramp(0.0, 0.34, w)),
    rim: mix(0.12, 1, ramp(-0.4, 0.0, w)),
    wake: ramp(-0.12, 0.22, w),
    word: wordAt(w),
  }
}

/** After a jump the scroll is already past the arrival. The light then arrives in time instead: `t` 0..1 is the jump. */
export const afterJump = (w: number, t: number) => Math.min(w, mix(-0.62, 0.42, ramp(0.28, 1, t)))
