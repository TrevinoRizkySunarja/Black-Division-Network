import { clamp01, mix, ramp, smooth } from '../../worlds/film/curve'
import type { Play } from './types'

/**
 * The film of one play: the market, every condition, the plan, how it went on, and the outcome. Everything on the stage
 * follows from the time alone, so any moment can be drawn again: for a step back, a drawn chart or a frame of a video.
 */
export type StepKind = 'market' | 'check' | 'plan' | 'run' | 'end'
export type Step = {
  kind: StepKind
  /** number of the condition, for `check` */
  check: number
  start: number
  end: number
  /** the moment everything of this step is in its place */
  rest: number
}
export type Timeline = { steps: Step[]; length: number }

/** seconds per step, and the part after which nothing new appears */
const LENGTH: Record<StepKind, [number, number]> = { market: [3.2, 2.6], check: [3.8, 2.4], plan: [4.2, 2.4], run: [5, 4.7], end: [4, 1.4] }

/** `pace` 1 is for reading along; the short film in the ad runs faster. */
export function timelineOf(play: Play, pace = 1): Timeline {
  const kinds: [StepKind, number][] = [['market', -1], ...play.checks.map((_, i): [StepKind, number] => ['check', i]), ['plan', -1], ['run', -1], ['end', -1]]
  let at = 0
  const steps = kinds.map(([kind, check]) => {
    const [long, rest] = LENGTH[kind]
    const step = { kind, check, start: at, end: at + long / pace, rest: at + rest / pace }
    at = step.end
    return step
  })
  return { steps, length: at }
}

export const stepAt = (line: Timeline, t: number) => {
  const at = line.steps.findIndex((s) => t < s.end)
  return at < 0 ? line.steps.length - 1 : at
}

export type CheckMoment = {
  /** the beam that goes over the candles */
  scan: number
  arrow: number
  tick: number
  /** 1 while this condition is the subject */
  active: number
}
export type Moment = {
  t: number
  step: number
  /** how many candles stand there; the last one can be half grown */
  shown: number
  /** how far the lines are drawn, in candles */
  drawn: number
  checks: CheckMoment[]
  /** the light planes of entry, stop and target */
  entry: number
  stop: number
  target: number
  exit: number
  outcome: number
}

export function momentAt(play: Play, line: Timeline, t: number): Moment {
  const time = Math.min(Math.max(t, 0), line.length)
  /** 0..1 between two shares of a step; stays 1 afterwards */
  const during = (step: Step, from: number, to: number) => ramp(step.start + (step.end - step.start) * from, step.start + (step.end - step.start) * to, time)
  const of = (kind: StepKind) => line.steps.find((s) => s.kind === kind)!
  const market = of('market')
  const plan = of('plan')
  const run = of('run')
  const end = of('end')
  const n = play.candles.length
  const known = play.signal + 1
  // first up to the exit, at a pace the eye can follow, then what came after it
  const played = during(run, 0.02, 0.72)
  const after = during(run, 0.72, 0.94)
  const left = Math.max(0, play.exit.i + 1 - known)
  // most candles stand there from the first moment, so the stage is never empty; the last ones come in
  const opening = mix(0.62, 1, during(market, 0, 0.8))
  const shown = known * opening + left * smoothish(played) + (n - known - left) * after
  return {
    t: time,
    step: stepAt(line, time),
    shown,
    drawn: known * mix(0.5, 1, during(market, 0.1, 0.95)) + (shown - known > 0 ? shown - known : 0),
    checks: line.steps.filter((s) => s.kind === 'check').map((s, i, all) => ({
      scan: during(s, 0.16, 0.46),
      arrow: smooth(during(s, 0.26, 0.44)),
      tick: during(s, 0.48, 0.62),
      active: Math.min(during(s, 0, 0.14), 1 - during(all[i + 1] ?? plan, 0, 0.14)),
    })),
    entry: smooth(during(plan, 0.05, 0.25)),
    stop: play.stop === null ? 0 : smooth(during(plan, 0.2, 0.4)),
    target: play.target === null ? 0 : smooth(during(plan, 0.35, 0.55)),
    exit: during(run, 0.7, 0.8),
    outcome: smooth(during(end, 0, 0.3)),
  }
}
/** starts and ends gently, but keeps going in between */
const smoothish = (x: number) => clamp01(x * 0.6 + smooth(clamp01(x)) * 0.4)

/** What the page says at this moment: the ticks of the list and whether the outcome may be told. */
export const saidAt = (m: Moment) => ({ step: m.step, ticks: m.checks.map((c) => c.tick > 0.5), outcome: m.outcome > 0 })
