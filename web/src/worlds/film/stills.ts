import { WORLDS } from '../worlds'
import type { SceneId } from './timeline'

/** One standing shot of the still version. `id` is also the name of its picture. */
export type Beat = { id: string; scene: SceneId; part: 'arrival' | 'inside' }

/** The same story as the film, one screen of scroll per shot. */
export const BEATS: Beat[] = [
  { id: 'city', scene: 'city', part: 'arrival' },
  ...WORLDS.flatMap((w): Beat[] => [
    { id: `${w.key}-1`, scene: w.key, part: 'arrival' },
    { id: `${w.key}-2`, scene: w.key, part: 'inside' },
  ]),
  { id: 'together', scene: 'together', part: 'arrival' },
  { id: 'dawn', scene: 'dawn', part: 'arrival' },
]
/** Screens of scroll before the contact part begins; the morning is already behind it. */
export const STILL_LENGTH = BEATS.length - 1

export const beatAt = (screens: number) => Math.max(0, Math.min(BEATS.length - 1, Math.round(screens)))
export const beatOf = (scene: SceneId) => BEATS.findIndex((b) => b.scene === scene)
export function dockOf(beat: number): number {
  const { scene } = BEATS[beat]
  if (scene === 'city') return -1
  const at = WORLDS.findIndex((w) => w.key === scene)
  return at < 0 ? WORLDS.length : at
}
