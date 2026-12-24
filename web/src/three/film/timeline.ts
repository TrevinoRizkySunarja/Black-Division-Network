import type { Pose } from '../camera/poses'
import type { HQState } from '../hq/state'
import { DEPARTMENTS, clamp01, ramp, towerAngle, towerPosition, type DeptKey } from '../layout'

/**
 * The scroll film as a pure function of progress (0..1): camera, scene, caption and overlays. Nothing here keeps
 * state, so scrolling back rewinds exactly. No three.js in this file; any page may import it.
 */

export type Beat = 'establishing' | 'tools' | 'core' | 'departments' | 'approval' | 'dawn'
export type Film = {
  pose: Pose
  state: HQState
  /** title of the caption on screen, null between two captions */
  caption: string | null
  /** 0..1, how far the phone has slid in */
  phone: number
  /** 0..1, how far the morning report has arrived */
  report: number
  beat: Beat
}
/** Calls `draw` now and on every change. Returns the unsubscribe function. */
export type FilmFeed = (draw: (film: Film, progress: number) => void) => () => void

const BEATS: { beat: Beat; from: number }[] = [
  { beat: 'establishing', from: 0 },
  { beat: 'tools', from: 0.12 },
  { beat: 'core', from: 0.28 },
  { beat: 'departments', from: 0.42 },
  { beat: 'approval', from: 0.7 },
  { beat: 'dawn', from: 0.85 },
]

/** The moment "Goedkeuren" is pressed. */
export const APPROVE_AT = 0.778
/** The closing call to action. */
export const ACTION_AT = 0.945
/** One moment per beat for the still pictures under reduced motion. */
export const STILLS = [0.04, 0.25, 0.4, 0.68, 0.8, 0.97]

// ------------------------------------------------------------------ captions

export type Cue = { id: string; beat: Beat; from: number; to: number; label: string; title: string; line: string }

const TOUR_FROM = 0.44
const TOUR_STEP = 0.0325

export const CUES: Cue[] = [
  {
    id: 'opening', beat: 'establishing', from: -1, to: 0.115,
    label: 'Het hoofdkantoor',
    title: 'Een bedrijf dat doorwerkt als jij slaapt.',
    line: 'Acht afdelingen met AI-agents en één kennisbank. Er gaat geen e-mail de deur uit zonder jouw akkoord.',
  },
  {
    id: 'tools', beat: 'tools', from: 0.13, to: 0.28,
    label: 'De tools',
    title: 'Acht tools, één kern.',
    line: 'Elke agent krijgt alleen de tools die bij zijn werk horen. Wat er gekoppeld wordt, bepaal jij.',
  },
  {
    id: 'core', beat: 'core', from: 0.295, to: 0.424,
    label: 'De kern',
    title: 'Claude leest alles.',
    line: 'Elke chat en elk formulier komt hier binnen. Klanten krijgen alleen antwoorden uit jouw kennisbank.',
  },
  ...DEPARTMENTS.map(({ key, name, line }, i): Cue => ({
    id: key, beat: 'departments', from: TOUR_FROM + i * TOUR_STEP, to: TOUR_FROM + (i + 1) * TOUR_STEP,
    label: `Afdeling ${i + 1} van ${DEPARTMENTS.length}`, title: name, line,
  })),
  {
    id: 'approval', beat: 'approval', from: 0.706, to: 0.858,
    label: 'Goedkeuren',
    title: 'Jij beslist.',
    line: 'Een agent schrijft het antwoord, jij leest het na. Pas na jouw akkoord gaat de e-mail naar de klant.',
  },
  {
    id: 'dawn', beat: 'dawn', from: 0.872, to: 2,
    label: '07:00',
    title: 'Je rapport ligt klaar.',
    line: 'Eén pagina: wat er die nacht gebeurde, wat er op jou wacht en wat aandacht vraagt.',
  },
]

/** Fades within its own window, so two captions never share the screen. */
export function cueOpacity(cue: Cue, progress: number): number {
  const fade = cue.beat === 'departments' ? 0.006 : 0.014
  return ramp(cue.from, cue.from + fade, progress) * (1 - ramp(cue.to - fade, cue.to, progress))
}

// ------------------------------------------------------------------ camera

const [KLANT_X, , KLANT_Z] = towerPosition('customer')

/**
 * Camera marks around the vertical axis: progress, angle in degrees (0 = front), distance from the axis, height,
 * target x y z, field of view. One slow turn in one direction, a push in on Klant for the approval, then down and back to face the sun.
 */
const MARKS: number[][] = [
  [0.0, 49, 21.5, 1.5, 0, 4.0, 0, 34],
  [0.092, 43, 19.2, 2.0, 0, 4.2, 0, 34],
  [0.202, 18, 11.3, 10.6, 0, 6.8, 0, 38],
  [0.275, 4, 10.8, 10.0, 0, 6.7, 0, 38],
  [0.35, -1, 13.2, 1.9, 0, 4.0, 0, 38],
  [0.396, -5, 14.2, 2.4, 0, 3.9, 0, 38],
  [0.502, -17, 23.5, 11.0, 0, 2.2, 0, 34],
  [0.69, -80, 23.0, 11.2, 0, 2.0, 0, 34],
  [0.765, -92, 19.2, 12.0, KLANT_X * 0.5, 1.3, KLANT_Z * 0.5, 34],
  [0.85, -91, 18.6, 11.7, KLANT_X * 0.5, 1.3, KLANT_Z * 0.5, 34],
  [0.94, -83, 26.5, 5.0, 0, 3.6, 0, 34],
  [1.0, -80, 27.5, 5.4, 0, 3.6, 0, 34],
]

/**
 * A smooth curve through the marks without overshoot (monotone cubic, Fritsch-Carlson). The camera never stops
 * dead or kicks at a mark, and it settles wherever a channel turns around.
 */
function curve(xs: number[], ys: number[]): (x: number) => number {
  const slope = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]))
  const tangent = ys.map((_, i) => {
    if (i === 0 || i === ys.length - 1) return 0 // ease in at the start, ease out at the end
    const a = slope[i - 1]
    const b = slope[i]
    if (a * b <= 0) return 0
    const ha = xs[i] - xs[i - 1]
    const hb = xs[i + 1] - xs[i]
    const wa = 2 * hb + ha
    const wb = hb + 2 * ha
    return (wa + wb) / (wa / a + wb / b)
  })
  return (x) => {
    let i = 0
    while (i < xs.length - 2 && x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const t = clamp01((x - xs[i]) / h)
    const t2 = t * t
    const t3 = t2 * t
    return ys[i] * (2 * t3 - 3 * t2 + 1) + tangent[i] * h * (t3 - 2 * t2 + t)
      + ys[i + 1] * (3 * t2 - 2 * t3) + tangent[i + 1] * h * (t3 - t2)
  }
}

const at = MARKS.map((m) => m[0])
const [turn, radius, height, targetX, targetY, targetZ, fov] = [1, 2, 3, 4, 5, 6, 7]
  .map((c) => curve(at, MARKS.map((m) => m[c])))

function poseAt(p: number): Pose {
  const angle = (turn(p) * Math.PI) / 180
  const r = radius(p)
  // during the tour the camera leans a little towards the tower that is being named
  const tour = (p - TOUR_FROM) / TOUR_STEP - 0.5
  const lean = 0.9 * ramp(0.43, 0.47, p) * (1 - ramp(0.68, 0.72, p))
  const to = towerAngle('sales') + tour * (Math.PI / 4)
  return {
    position: [Math.sin(angle) * r, height(p), Math.cos(angle) * r],
    target: [targetX(p) + lean * Math.sin(to), targetY(p), targetZ(p) + lean * Math.cos(to)],
    fov: fov(p),
  }
}

/**
 * Where the building sits in the frame, for CameraRig's `offset`. Wide: to the right of the caption, and nearer the
 * middle once the report stands on the right. Narrow: above the caption.
 */
export function frameAt(progress: number, wide: boolean): [number, number] {
  const p = clamp01(progress)
  if (wide) return [0.19 - 0.06 * ramp(0.86, 0.94, p), 0]
  return [0, 0.17]
}

// ------------------------------------------------------------------ the film

export function filmAt(progress: number): Film {
  const p = Number.isNaN(progress) ? 0 : clamp01(progress)
  const approved = p >= APPROVE_AT
  const activation: Partial<Record<DeptKey, number>> = {}
  DEPARTMENTS.forEach(({ key }, i) => {
    const from = TOUR_FROM + i * TOUR_STEP
    activation[key] = ramp(from, from + 0.024, p)
  })
  return {
    pose: poseAt(p),
    state: {
      toolsLit: clamp01((p - 0.135) / 0.12),
      coreFlow: ramp(0.285, 0.405, p),
      activation,
      // the last evening light goes out over the opening shot; the morning comes back at the end
      dawn: 0.34 * (1 - ramp(0.02, 0.15, p)) + ramp(0.85, 0.95, p),
      focus: null,
      openness: 0,
      pending: p >= 0.72 && !approved ? { customer: 1 } : {},
      pulse: approved && p < 0.88 ? 'customer' : null,
    },
    caption: CUES.find((cue) => cueOpacity(cue, p) > 0)?.title ?? null,
    phone: ramp(0.712, 0.75, p) * (1 - ramp(0.806, 0.838, p)),
    report: ramp(0.885, 0.925, p),
    beat: BEATS.findLast((b) => p >= b.from)!.beat,
  }
}
