import { useEffect, useState, type RefObject } from 'react'
import { MOUSE, usesPhone } from '../film/cover'

/** The furthest the picture goes, in shares of its own size. It is 3% larger than the window, so no edge ever shows. */
const FAR = { x: 0.0115, y: 0.0115 }

/** With a mouse the picture at the top of a page follows it a little, slowly. It is moved, never scaled: it stays sharp. */
export function useFollow(layer: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = layer.current
    if (!on || !el || typeof window.matchMedia !== 'function' || !window.matchMedia(MOUSE).matches) return
    const goal = { x: 0, y: 0 }
    const now = { x: 0, y: 0 }
    let frame = 0
    let last = 0
    const step = (time: number) => {
      const k = 1 - Math.exp(-4.5 * Math.min(0.05, (time - last) / 1000))
      last = time
      now.x += (goal.x - now.x) * k
      now.y += (goal.y - now.y) * k
      const there = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) < 0.002
      if (there) Object.assign(now, goal)
      el.style.transform = `translate3d(${(-now.x * FAR.x * 100).toFixed(4)}%, ${(-now.y * FAR.y * 100).toFixed(4)}%, 0)`
      frame = there ? 0 : requestAnimationFrame(step)
    }
    const move = (e: PointerEvent) => {
      // the way in ends on the picture as it is; and below the picture there is nothing to move
      if (e.pointerType !== 'mouse' || document.documentElement.hasAttribute('data-passage') || window.scrollY > window.innerHeight) return
      goal.x = (e.clientX / window.innerWidth) * 2 - 1
      goal.y = (e.clientY / window.innerHeight) * 2 - 1
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(step) }
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => { window.removeEventListener('pointermove', move); cancelAnimationFrame(frame); el.style.transform = '' }
  }, [layer, on])
}

/** The moving picture is a few megabytes: only in a wide window, not for who saves data, and after everything else. */
export function useLoop(on: boolean): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (!on || saving || usesPhone(window.innerWidth, window.innerHeight)) return
    let timer = 0
    const look = () => {
      const still = document.readyState === 'complete' && !document.documentElement.hasAttribute('data-passage')
      if (still) setReady(true)
      else timer = window.setTimeout(look, 200)
    }
    timer = window.setTimeout(look, 500)
    return () => window.clearTimeout(timer)
  }, [on])
  return on && ready
}

/** A film nobody sees does not run. */
export function useRest(video: RefObject<HTMLVideoElement | null>, on: boolean) {
  useEffect(() => {
    const el = video.current
    if (!on || !el || typeof IntersectionObserver !== 'function') return
    const watch = new IntersectionObserver(([entry]) => {
      // a play that is cut short by a pause is no problem
      if (entry.isIntersecting) el.play().catch(() => {})
      else el.pause()
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [video, on])
}
