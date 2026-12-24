import { useSyncExternalStore } from 'react'

/**
 * May things move? The one place that knows: the visitor's own choice on this site if there is one, otherwise the
 * setting of the device. Scripts ask here, styles look at <html data-motion="reduce|full">, which applyMotion keeps.
 */
type Choice = 'full' | 'reduce'
const STORAGE_KEY = 'bd_motion'
const QUERY = '(prefers-reduced-motion: reduce)'

const listeners = new Set<() => void>()
/** only used when the browser blocks storage; then a choice lasts for this visit */
let unsaved: Choice | null = null

function choice(): Choice | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'full' || saved === 'reduce' ? saved : null
  } catch {
    return unsaved
  }
}

export function deviceReducesMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches
}

export function prefersReducedMotion(): boolean {
  const chosen = choice()
  return chosen ? chosen === 'reduce' : deviceReducesMotion()
}

/** The visitor switches motion on or off. What the device already asks for needs no choice, so that clears it. */
export function chooseMotion(on: boolean) {
  const next: Choice | null = on === !deviceReducesMotion() ? null : on ? 'full' : 'reduce'
  unsaved = next
  try {
    if (next) localStorage.setItem(STORAGE_KEY, next)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // kept in `unsaved`
  }
  listeners.forEach((listener) => listener())
}

/** Calls back when the answer may have changed: by choice, by the device, or in another tab. */
export function subscribeMotion(listener: () => void): () => void {
  const query = typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null
  const onStorage = (e: StorageEvent) => { if (e.key === STORAGE_KEY || e.key === null) listener() }
  listeners.add(listener)
  query?.addEventListener('change', listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    query?.removeEventListener('change', listener)
    window.removeEventListener('storage', onStorage)
  }
}

export const useReducedMotion = (): boolean => useSyncExternalStore(subscribeMotion, prefersReducedMotion)

/** Call once at start-up. */
export function applyMotion(): () => void {
  const apply = () => { document.documentElement.dataset.motion = prefersReducedMotion() ? 'reduce' : 'full' }
  apply()
  return subscribeMotion(apply)
}
