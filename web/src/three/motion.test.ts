import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyMotion, chooseMotion, prefersReducedMotion, subscribeMotion, useReducedMotion } from './motion'

/** The setting of the device, which can change while the page is open. */
function device(reduce: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    matches: reduce,
    addEventListener: (_: string, listener: () => void) => { listeners.add(listener) },
    removeEventListener: (_: string, listener: () => void) => { listeners.delete(listener) },
  }
  vi.stubGlobal('matchMedia', () => query)
  return { change(matches: boolean) { query.matches = matches; listeners.forEach((l) => l()) }, listeners }
}

describe('motion', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
    delete document.documentElement.dataset.motion
  })

  it('follows the device until the visitor chooses', () => {
    const setting = device(true)
    expect(prefersReducedMotion()).toBe(true)
    setting.change(false)
    expect(prefersReducedMotion()).toBe(false)
  })

  it('a choice wins from the device, both ways, and is remembered', () => {
    device(true)
    chooseMotion(true)
    expect(prefersReducedMotion()).toBe(false)
    expect(localStorage.getItem('bd_motion')).toBe('full')
    device(false)
    chooseMotion(false)
    expect(prefersReducedMotion()).toBe(true)
    expect(localStorage.getItem('bd_motion')).toBe('reduce')
  })

  it('choosing what the device already asks for forgets the choice', () => {
    device(true)
    chooseMotion(true)
    chooseMotion(false)
    expect(prefersReducedMotion()).toBe(true)
    expect(localStorage.getItem('bd_motion')).toBeNull()
  })

  it('tells listeners about a choice, the device and another tab, until they leave', () => {
    const setting = device(true)
    const listener = vi.fn()
    const leave = subscribeMotion(listener)
    chooseMotion(true)
    setting.change(false)
    window.dispatchEvent(new StorageEvent('storage', { key: 'bd_motion' }))
    expect(listener).toHaveBeenCalledTimes(3)
    leave()
    chooseMotion(false)
    expect(listener).toHaveBeenCalledTimes(3)
    expect(setting.listeners.size).toBe(0)
  })

  it('keeps the root attribute for the styles in step', () => {
    device(true)
    const stop = applyMotion()
    expect(document.documentElement.dataset.motion).toBe('reduce')
    chooseMotion(true)
    expect(document.documentElement.dataset.motion).toBe('full')
    stop()
  })

  it('the hook renders again on a change', () => {
    device(true)
    const { result } = renderHook(() => useReducedMotion())
    expect(result.current).toBe(true)
    act(() => chooseMotion(true))
    expect(result.current).toBe(false)
  })

  it('still works for this visit when storage is blocked', () => {
    device(true)
    vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } })
    chooseMotion(true)
    expect(prefersReducedMotion()).toBe(false)
    chooseMotion(false)
    expect(prefersReducedMotion()).toBe(true)
  })
})
