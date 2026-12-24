import { useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { AppState } from 'react-native'

let POLL_MS = 3_000
/** Tests shorten the interval; the app keeps 3 s. */
export function setPollInterval(ms: number) {
  POLL_MS = ms
}

/**
 * Runs `tick` again and again while `on`, but only while this screen has focus and the app is in the foreground.
 * The wait starts after the previous answer, so a slow network never gets a queue of requests. Coming back to the
 * app reads at once.
 */
export function usePolling(tick: () => Promise<void>, on: boolean) {
  useFocusEffect(
    useCallback(() => {
      if (!on) return
      let timer: ReturnType<typeof setTimeout> | undefined
      let gone = false
      let paused = AppState.currentState === 'background' || AppState.currentState === 'inactive'
      const plan = () => {
        clearTimeout(timer)
        if (!gone && !paused) timer = setTimeout(() => void run(), POLL_MS)
      }
      const run = async () => {
        await tick()
        plan()
      }
      const subscription = AppState.addEventListener('change', (state) => {
        const wasPaused = paused
        paused = state !== 'active'
        if (paused) clearTimeout(timer)
        else if (wasPaused) void run()
      })
      plan()
      return () => {
        gone = true
        clearTimeout(timer)
        subscription.remove()
      }
    }, [tick, on]),
  )
}
