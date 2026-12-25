import { describe, expect, it } from 'vitest'
import { DURATION, IDLE, focusReducer, openness, opened, wantedKey, type FocusState } from './focusMachine'

const tick = (s: FocusState, dt: number) => focusReducer(s, { type: 'tick', dt })
const select = (s: FocusState, key: 'chatbots' | 'software' | 'trading') => focusReducer(s, { type: 'select', key })
const close = (s: FocusState) => focusReducer(s, { type: 'close' })

describe('focusReducer', () => {
  it('select from idle goes opening then open after the duration', () => {
    let s = select(IDLE, 'chatbots')
    expect(s).toMatchObject({ phase: 'opening', key: 'chatbots', t: 0 })
    s = tick(s, DURATION.open - 1)
    expect(s.phase).toBe('opening')
    expect(s.t).toBeGreaterThan(0.99)
    s = tick(s, 1)
    expect(s).toMatchObject({ phase: 'open', key: 'chatbots', t: 1 })
    expect(tick(s, 500)).toBe(s)
  })

  it('close goes closing then idle', () => {
    let s = close(opened('chatbots'))
    expect(s).toMatchObject({ phase: 'closing', key: 'chatbots', t: 1 })
    s = tick(s, DURATION.close - 1)
    expect(s.phase).toBe('closing')
    expect(tick(s, 2)).toEqual(IDLE)
    expect(close(IDLE)).toBe(IDLE)
  })

  it('select another while open goes through closing', () => {
    let s = select(opened('chatbots'), 'software')
    expect(s).toMatchObject({ phase: 'closing', key: 'chatbots', next: 'software' })
    expect(wantedKey(s)).toBe('software')
    s = tick(s, DURATION.close)
    expect(s).toMatchObject({ phase: 'opening', key: 'software' })
    s = tick(s, DURATION.open)
    expect(s).toMatchObject({ phase: 'open', key: 'software', t: 1 })
  })

  it('the last wish wins while closing', () => {
    const closing = tick(select(opened('chatbots'), 'software'), 100)
    expect(wantedKey(select(closing, 'trading'))).toBe('trading')
    expect(tick(close(closing), DURATION.close)).toEqual(IDLE)
    // back to the tower that is still partly open: no detour through idle
    const back = select(closing, 'chatbots')
    expect(back).toMatchObject({ phase: 'opening', key: 'chatbots' })
    expect(openness(back)).toBeCloseTo(openness(closing))
  })

  it('selecting the open department again changes nothing', () => {
    const s = opened('chatbots')
    expect(select(s, 'chatbots')).toBe(s)
  })

  it('one endless tick finishes everything, for reduced motion', () => {
    expect(tick(select(IDLE, 'chatbots'), Infinity)).toMatchObject({ phase: 'open', key: 'chatbots', t: 1 })
    expect(tick(select(opened('chatbots'), 'software'), Infinity)).toMatchObject({ phase: 'open', key: 'software', t: 1 })
    expect(tick(close(opened('chatbots')), Infinity)).toEqual(IDLE)
  })
})

describe('openness', () => {
  it('waits for the camera, then rises to 1, and falls without a jump', () => {
    let s = select(IDLE, 'chatbots')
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
