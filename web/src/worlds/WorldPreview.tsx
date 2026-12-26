import { useLayoutEffect, useRef, useState } from 'react'
import type { Text } from './text'
import { WorldPage } from './WorldPage'
import type { WorldKey } from './worlds'

/**
 * The page of a world as it will look with this text, for the editor in the portal. It is laid out at the width of the
 * window, like the real page, and then scaled to the room it gets. Nothing in it moves or can be clicked.
 */
export function WorldPreview({ worldKey, text }: { worldKey: WorldKey; text: Text }) {
  const box = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setZoom(Math.min(1, el.clientWidth / window.innerWidth) || 1)
    fit()
    window.addEventListener('resize', fit)
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null
    watch?.observe(el)
    return () => { window.removeEventListener('resize', fit); watch?.disconnect() }
  }, [])

  return (
    <div ref={box} className="w-full overflow-x-clip" inert>
      <div style={{ width: '100vw', zoom }}>
        <WorldPage worldKey={worldKey} text={text} />
      </div>
    </div>
  )
}
