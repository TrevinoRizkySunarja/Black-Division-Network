import { mix, ramp, smooth } from '../../worlds/film/curve'
import type { Timeline } from '../core/timeline'

/** The short film about the Pilot. Every frame follows from the time alone, so it can be captured one by one. No result figures in it. */
export const FPS = 30
export const LENGTH = 23.5
export const CLOSING = { title: 'Night Operations.', text: 'Oefenagent. Papier, geen echt geld, geen advies.' }
const CLOSE = 19

export const CAPTIONS: { from: number; to: number; text: string }[] = [
  { from: 0.5, to: 3.5, text: 'Stel hem één keer in.' },
  { from: 3.8, to: 7.6, text: 'Hij kijkt.' },
  { from: 7.9, to: 11.7, text: 'Hij vinkt af, regel voor regel.' },
  { from: 12, to: 14.6, text: 'Hij oefent met nepgeld.' },
  { from: 14.9, to: 18.8, text: 'Elke week kijkt hij terug. Soms stelt hij bij.' },
]

/** Where the stage is at a moment of the film. It never jumps, only the pace changes. */
export function stageTime(line: Timeline, t: number): number {
  const of = (kind: string) => line.steps.find((s) => s.kind === kind)!
  const [plan, run, end] = [of('plan'), of('run'), of('end')]
  const keys: [number, number][] = [[0, 0.2], [3.4, line.steps[0].end], [11.9, plan.start], [14.4, run.start], [17, end.start], [CLOSE, end.rest], [LENGTH, end.rest]]
  const i = Math.max(1, keys.findIndex(([at]) => t < at))
  const [a, b] = t >= LENGTH ? [keys[keys.length - 1], keys[keys.length - 1]] : [keys[i - 1], keys[i]]
  return a[0] === b[0] ? b[1] : mix(a[1], b[1], (t - a[0]) / (b[0] - a[0]))
}

export type Shot = { caption: string; show: number; close: number; fade: number; yaw: number; pitch: number }
export function shotAt(t: number): Shot {
  const now = CAPTIONS.find((c) => t >= c.from && t <= c.to)
  return {
    caption: now?.text ?? '',
    show: now ? Math.min(ramp(now.from, now.from + 0.35, t), 1 - ramp(now.to - 0.3, now.to, t)) : 0,
    close: smooth(ramp(CLOSE, CLOSE + 0.9, t)),
    // in from the dark and out into it
    fade: Math.min(smooth(ramp(0, 0.6, t)), 1 - ramp(LENGTH - 0.5, LENGTH - 1 / FPS, t)),
    yaw: mix(0.28, -0.22, smooth(ramp(0, CLOSE, t))),
    pitch: mix(0.12, 0, smooth(ramp(0, 6, t))),
  }
}
