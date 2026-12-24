import { describe, expect, it } from 'vitest'
import { DURATION, IDLE, focusReducer, openness, opened, wantedKey, type FocusState } from './focusMachine'

const tick = (s: FocusState, dt: number) => focusReducer(s, { type: 'tick', dt })
const select = (s: FocusState, key: 'sales' | 'deals' | 'trading') => focusReducer(s, { type: 'select', key })
const close = (s: FocusState) => focusReducer(s, { type: 'close' })

describe('focusReducer', () => {
  it('select from idle goes opening then open after the duration', () => {
    let s = select(IDLE, 'sales')
    expect(s).toMatchObject({ phase: 'opening', key: 'sales', t: 0 })
    s = tick(s, DURATION.open - 1)
    expect(s.phase).toBe('opening')
    expect(s.t).toBeGreaterThan(0.99)
    s = tick(s, 1)
    expect(s).toMatchObject({ phase: 'open', key: 'sales', t: 1 })
    expect(tick(s, 500)).toBe(s)
  })

  it('close goes closing then idle', () => {
    let s = close(opened('sales'))
    expect(s).toMatchObject({ phase: 'closing', key: 'sales', t: 1 })
    s = tick(s, DURATION.close - 1)
    expect(s.phase).toBe('closing')
    expect(tick(s, 2)).toEqual(IDLE)
    expect(close(IDLE)).toBe(IDLE)
  })

  it('select another while open goes through closing', () => {
    let s = select(opened('sales'), 'deals')
    expect(s).toMatchObject({ phase: 'closing', key: 'sales', next: 'deals' })
    expect(wantedKey(s)).toBe('deals')
    s = tick(s, DURATION.close)
    expect(s).toMatchObject({ phase: 'opening', key: 'deals' })
    s = tick(s, DURATION.open)
    expect(s).toMatchObject({ phase: 'open', key: 'deals', t: 1 })
  })

  it('the last wish wins while closing', () => {
    const closing = tick(select(opened('sales'), 'deals'), 100)
    expect(wantedKey(select(closing, 'trading'))).toBe('trading')
    expect(tick(close(closing), DURATION.close)).toEqual(IDLE)
    // back to the tower that is still partly open: no detour through idle
    const back = select(closing, 'sales')
    expect(back).toMatchObject({ phase: 'opening', key: 'sales' })
    expect(openness(back)).toBeCloseTo(openness(closing))
  })

  it('selecting the open department again changes nothing', () => {
    const s = opened('sales')
    expect(select(s, 'sales')).toBe(s)
  })

  it('one endless tick finishes everything, for reduced motion', () => {
    expect(tick(select(IDLE, 'sales'), Infinity)).toMatchObject({ phase: 'open', key: 'sales', t: 1 })
    expect(tick(select(opened('sales'), 'deals'), Infinity)).toMatchObject({ phase: 'open', key: 'deals', t: 1 })
    expect(tick(close(opened('sales')), Infinity)).toEqual(IDLE)
  })
})

describe('openness', () => {
  it('waits for the camera, then rises to 1, and falls without a jump', () => {
    let s = select(IDLE, 'sales')
    expect(openness(tick(s, DURATION.delay))).toBe(0)
    let last = 0
    for (let ms = 0; ms <= DURATION.open; ms += 10) {
      s = tick(s, 10)
      expect(openness(s)).toBeGreaterThanOrEqual(last)
      last = openness(s)
    }
    expect(last).toBe(1)
    s = close(s)
    for (let ms = 0; ms <= DURATION.close; ms += 10) {
      s = tick(s, 10)
      expect(last - openness(s)).toBeLessThan(0.05)
      last = openness(s)
    }
    expect(last).toBe(0)
  })
})
