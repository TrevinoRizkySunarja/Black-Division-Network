import { useCallback, useEffect, useRef } from 'react'

/** Calls `load` once, and then every `ms` for as long as the page is in sight. With null it stops asking. */
export function usePolling(load: () => Promise<unknown>, ms: number | null) {
  const busy = useRef(false)

  const refresh = useCallback(async () => {
    if (busy.current || document.visibilityState !== 'visible') return
    busy.current = true
    try {
      await load()
    } finally {
      busy.current = false
    }
  }, [load])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    if (ms === null) return
    const again = () => void refresh()
    const timer = setInterval(again, ms)
    document.addEventListener('visibilitychange', again)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', again)
    }
  }, [refresh, ms])
}
