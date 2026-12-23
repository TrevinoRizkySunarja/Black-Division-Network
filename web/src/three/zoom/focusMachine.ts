import type { DeptKey } from '../layout'

/** Milliseconds, from the motion tokens in styles/tokens.css. */
export const DURATION = {
  /** --bd-delay-tower-open: the camera travels first */
  delay: 450,
  /** the delay plus --bd-dur-tower-open */
  open: 450 + 700,
  /** --bd-dur-tower-close */
  close: 420,
} as const

export type FocusState = {
  phase: 'idle' | 'opening' | 'open' | 'closing'
  key: DeptKey | null
  /** 0..1 along the opening; closing walks the same road back. Use openness() for the floors. */
  t: number
  /** while closing: the department to open afterwards */
  next?: DeptKey
}
export type FocusEvent = { type: 'select'; key: DeptKey } | { type: 'close' } | { type: 'tick'; dt: number }

export const IDLE: FocusState = { phase: 'idle', key: null, t: 0 }
export const opened = (key: DeptKey): FocusState => ({ phase: 'open', key, t: 1 })

/** The first part of the opening belongs to the camera; the floors only move after it. */
const LEAD = DURATION.delay / DURATION.open

/** How far the floors are apart, 0..1. Linear: the easing and the stagger per floor are in layout.deckLift. */
export const openness = (s: FocusState) => Math.max(0, (s.t - LEAD) / (1 - LEAD))

/** The department the user asked for last; null once they asked to go back. */
export const wantedKey = (s: FocusState): DeptKey | null => (s.phase === 'closing' ? s.next ?? null : s.key)

export function focusReducer(s: FocusState, e: FocusEvent): FocusState {
  switch (e.type) {
    case 'select':
      if (e.key === wantedKey(s)) return s
      if (s.phase === 'idle') return { phase: 'opening', key: e.key, t: 0 }
      // Asked back for the tower that is still closing: turn around where it is.
      if (e.key === s.key) return { phase: 'opening', key: s.key, t: s.t }
      return { phase: 'closing', key: s.key, t: s.t, next: e.key }
    case 'close':
      if (wantedKey(s) === null) return s
      return { phase: 'closing', key: s.key, t: s.t }
    case 'tick':
      return tick(s, e.dt)
  }
}

function tick(s: FocusState, dt: number): FocusState {
  if (s.phase === 'opening') {
    const t = s.t + dt / DURATION.open
    // the margin absorbs rounding from adding up many small steps
    return t >= 1 - 1e-6 ? opened(s.key!) : { ...s, t }
  }
  if (s.phase === 'closing') {
    const speed = (1 - LEAD) / DURATION.close
    const t = s.t - dt * speed
    if (t > LEAD + 1e-6) return { ...s, t }
    if (!s.next) return IDLE
    // Time left over goes into opening the next tower.
    const left = Math.max(0, dt - Math.max(0, s.t - LEAD) / speed)
    return tick({ phase: 'opening', key: s.next, t: 0 }, left)
  }
  return s
}
