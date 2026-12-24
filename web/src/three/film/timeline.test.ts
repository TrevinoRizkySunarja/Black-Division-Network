import { describe, expect, it } from 'vitest'
import { DEPARTMENTS, TOOLS } from '../layout'
import { poseDistance } from '../camera/poses'
import { APPROVE_AT, CUES, STILLS, cueOpacity, filmAt, frameAt } from './timeline'

const STEPS = 1000
const samples = Array.from({ length: STEPS + 1 }, (_, i) => filmAt(i / STEPS))

describe('filmAt', () => {
  it('beats follow the spec ranges', () => {
    const beats = [0.05, 0.2, 0.35, 0.5, 0.78, 0.9].map((p) => filmAt(p).beat)
    expect(beats).toEqual(['establishing', 'tools', 'core', 'departments', 'approval', 'dawn'])
    const starts = [0, 0.12, 0.28, 0.42, 0.7, 0.85].map((p) => filmAt(p).beat)
    expect(starts).toEqual(beats)
  })

  it('toolsLit rises from 0 to 1 across the tools beat', () => {
    expect(filmAt(0.12).state.toolsLit).toBe(0)
    expect(filmAt(0.28).state.toolsLit).toBe(1)
    for (let i = 1; i <= STEPS; i++) {
      expect(samples[i].state.toolsLit).toBeGreaterThanOrEqual(samples[i - 1].state.toolsLit)
    }
  })

  it('the core ignites after the tools and before the departments', () => {
    expect(filmAt(0.28).state.coreFlow).toBe(0)
    expect(filmAt(0.42).state.coreFlow).toBe(1)
  })

  it('departments activate in DEPARTMENTS order', () => {
    const start = DEPARTMENTS.map(({ key }) => samples.findIndex((f) => (f.state.activation[key] ?? 0) > 0))
    expect(start[0]).toBeGreaterThanOrEqual(420)
    for (let i = 1; i < start.length; i++) expect(start[i]).toBeGreaterThan(start[i - 1])
    for (const { key } of DEPARTMENTS) expect(filmAt(0.7).state.activation[key]).toBe(1)
  })

  it('output is continuous', () => {
    let before = 0
    for (let i = 1; i <= STEPS; i++) {
      const a = samples[i - 1]
      const b = samples[i]
      const move = poseDistance(a.pose, b.pose)
      expect(move).toBeLessThan(0.4)
      // no kicks: the speed itself changes gradually too
      if (i > 1) expect(Math.abs(move - before)).toBeLessThan(0.03)
      before = move
      for (const pick of [
        (f: typeof a) => f.phone, (f: typeof a) => f.report, (f: typeof a) => f.state.toolsLit,
        (f: typeof a) => f.state.coreFlow, (f: typeof a) => f.state.dawn,
        ...DEPARTMENTS.map(({ key }) => (f: typeof a) => f.state.activation[key] ?? 0),
      ]) expect(Math.abs(pick(b) - pick(a))).toBeLessThan(0.09)
    }
  })

  it('never turns the camera more than 90 degrees within one beat', () => {
    const turned: Record<string, number[]> = {}
    let angle = 0
    samples.forEach((f, i) => {
      const [x, , z] = f.pose.position
      if (i) {
        const [px, , pz] = samples[i - 1].pose.position
        let step = Math.atan2(x, z) - Math.atan2(px, pz)
        if (step > Math.PI) step -= 2 * Math.PI
        if (step < -Math.PI) step += 2 * Math.PI
        angle += step
      }
      ;(turned[f.beat] ??= []).push(angle)
    })
    for (const list of Object.values(turned)) expect(Math.max(...list) - Math.min(...list)).toBeLessThan(Math.PI / 2)
  })

  it('progress outside 0..1 is clamped', () => {
    expect(filmAt(-1)).toEqual(filmAt(0))
    expect(filmAt(2)).toEqual(filmAt(1))
    expect(filmAt(Number.NaN)).toEqual(filmAt(0))
  })

  it('the same progress always gives the same film, so scrolling back rewinds', () => {
    expect(filmAt(0.63)).toEqual(filmAt(0.63))
  })

  it('the phone is only there in the approval beat; approving starts the pulse to Klant', () => {
    expect(filmAt(0.69).phone).toBe(0)
    expect(filmAt(APPROVE_AT).phone).toBe(1)
    expect(filmAt(0.86).phone).toBe(0)
    expect(filmAt(APPROVE_AT - 0.01).state).toMatchObject({ pending: { customer: 1 }, pulse: null })
    expect(filmAt(APPROVE_AT + 0.001).state).toMatchObject({ pending: {}, pulse: 'customer' })
  })

  it('the report arrives in the dawn light and stays to the end', () => {
    expect(filmAt(0.85).report).toBe(0)
    expect(filmAt(1)).toMatchObject({ report: 1, state: { dawn: 1 } })
  })
})

describe('captions', () => {
  it('shows at most one at a time, and filmAt names that one', () => {
    for (let i = 0; i <= STEPS; i++) {
      const visible = CUES.filter((cue) => cueOpacity(cue, i / STEPS) > 0)
      expect(visible.length).toBeLessThanOrEqual(1)
      expect(filmAt(i / STEPS).caption).toBe(visible[0]?.title ?? null)
    }
  })

  it('every department is named with its own line while its tower lights up', () => {
    for (const { key, name, line } of DEPARTMENTS) {
      const cue = CUES.find((c) => c.id === key)!
      expect(cue).toMatchObject({ title: name, line, beat: 'departments' })
      expect(filmAt((cue.from + cue.to) / 2).state.activation[key]).toBeGreaterThan(0.5)
    }
    expect(TOOLS).toHaveLength(8)
  })

  it('has one still per beat, each at a moment with its caption in full view', () => {
    expect(STILLS.map((p) => filmAt(p).beat)).toEqual(['establishing', 'tools', 'core', 'departments', 'approval', 'dawn'])
    for (const p of STILLS) expect(Math.max(...CUES.map((c) => cueOpacity(c, p)))).toBe(1)
  })
})

describe('frameAt', () => {
  it('moves the building beside the caption on wide screens and above it on narrow ones', () => {
    expect(frameAt(0.5, true)[0]).toBeGreaterThan(0.1)
    expect(frameAt(0.5, false)[0]).toBe(0)
    expect(frameAt(0.5, false)[1]).toBeGreaterThan(0.05)
  })
})
