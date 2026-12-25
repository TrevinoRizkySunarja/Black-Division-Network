import { useEffect, useState } from 'react'
import { opened, shouldOpen } from '../film/visit'

const LENGTH = 1550

/** The emblem drawn as a line of light, then a flood of green that opens the page. Any key, click or scroll skips it. */
export function Opening({ still }: { still: boolean }) {
  const [playing, setPlaying] = useState(() => shouldOpen({ still, hash: window.location.hash, scrollY: window.scrollY }))
  useEffect(() => {
    if (!playing) return
    const end = () => { opened(); setPlaying(false) }
    const timer = window.setTimeout(end, LENGTH)
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const
    events.forEach((e) => window.addEventListener(e, end, { passive: true, once: true }))
    return () => {
      window.clearTimeout(timer)
      events.forEach((e) => window.removeEventListener(e, end))
    }
  }, [playing])
  if (!playing) return null
  return (
    <div className="w-opening" aria-hidden="true" data-testid="opening">
      <div className="w-opening-flood" />
      <svg viewBox="0 0 200 200" fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path pathLength="1" d="M100 14 176 50l-8 84-68 52-68-52-8-84Z" strokeWidth="3" />
        <path pathLength="1" d="m50 84 43 13-2 13-35-9ZM150 84l-43 13 2 13 35-9Z" strokeWidth="3" />
        <path pathLength="1" d="M100 116v44" strokeWidth="3" />
      </svg>
    </div>
  )
}
