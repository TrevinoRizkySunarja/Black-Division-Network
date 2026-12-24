import { useCallback, useState } from 'react'

/** The width a chart really has, so its text keeps its size on a phone. `fallback` until it is measured. */
export function useWidth(fallback: number) {
  const [width, setWidth] = useState(fallback)
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const measure = () => { if (el.clientWidth > 0) setWidth(el.clientWidth) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}
