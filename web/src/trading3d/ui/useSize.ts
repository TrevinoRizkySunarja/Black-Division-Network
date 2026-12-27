import { useLayoutEffect, useState, type RefObject } from 'react'

/** The size of an element in pixels, for a drawing that must not be stretched. `on: false` stops measuring. */
export function useSize(el: RefObject<HTMLElement | null>, on = true) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const box = el.current
    if (!on || !box) return
    const read = () => setSize({ w: box.clientWidth || 640, h: box.clientHeight || 420 })
    read()
    if (typeof ResizeObserver !== 'function') return
    const watch = new ResizeObserver(read)
    watch.observe(box)
    return () => watch.disconnect()
  }, [el, on])
  return size
}
