import { useEffect, type MouseEvent, type RefObject } from 'react'
import { useNavigate } from 'react-router'
import { prefersReducedMotion } from '../three/webgl'

/**
 * A film cut: the page crossfades to its next state (View Transitions, timing in styles/tokens.css). Without
 * support, or under reduced motion, the change simply happens.
 */
export function cut(change: () => void | Promise<void>) {
  if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
    void change()
    return
  }
  const transition = document.startViewTransition(change)
  // A skipped transition (hidden tab, a second click) rejects, but the change itself has been made.
  transition.ready.catch(() => {})
  transition.finished.catch(() => {})
}

/** A click that should stay with the browser: new tab, new window, download. */
export const isPlainClick = (e: MouseEvent) =>
  e.button === 0 && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

/** Brings a section to the top and moves the focus there, as following a link would. */
export function goTo(target: HTMLElement) {
  target.scrollIntoView?.({ block: 'start', behavior: 'instant' })
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1
  target.focus({ preventScroll: true })
}

/**
 * Links within the page cut to their section. Scrolling there would race through the whole film.
 * Put the handler on the page's root element.
 */
export function useSectionLinks() {
  const navigate = useNavigate()
  return (e: MouseEvent) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    if (!link || !isPlainClick(e)) return
    const hash = link.getAttribute('href')!
    const target = document.getElementById(hash.slice(1))
    if (!target) return
    e.preventDefault()
    if (window.location.hash !== hash) navigate({ hash }, { preventScrollReset: true })
    cut(() => goTo(target))
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/**
 * Writes the progress of an element through the screen to its CSS variable `--p`: 0 when its top edge enters at
 * `from` (1 = bottom of the screen), 1 when it has reached `to`. The styles use var(--p, 1), so without script,
 * without an observer and under reduced motion everything stands in its final place.
 */
export function useScrollProgress(ref: RefObject<HTMLElement | null>, from = 1, to = 0.35) {
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined' || prefersReducedMotion()) return
    let frame = 0
    const draw = () => {
      frame = 0
      // the parent does not move with the transform of the element itself
      const top = (el.parentElement ?? el).getBoundingClientRect().top / window.innerHeight
      const t = Math.min(1, Math.max(0, (from - top) / (from - to)))
      el.style.setProperty('--p', smooth(t).toFixed(4))
    }
    const request = () => { frame ||= requestAnimationFrame(draw) }
    const observer = new IntersectionObserver(([entry]) => {
      window.removeEventListener('scroll', request)
      if (entry.isIntersecting) window.addEventListener('scroll', request, { passive: true })
      request()
    }, { rootMargin: '20% 0px' })
    observer.observe(el.parentElement ?? el)
    window.addEventListener('resize', request)
    draw()
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      cancelAnimationFrame(frame)
      el.style.removeProperty('--p')
    }
  }, [ref, from, to])
}

/** The id of the section in the middle of the screen. */
export function useCurrentSection(ids: readonly string[], onChange: (id: string | null) => void) {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const inView = new Set<string>()
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) inView.add(target.id)
        else inView.delete(target.id)
      }
      onChange(ids.find((id) => inView.has(id)) ?? null)
    }, { rootMargin: '-45% 0px -54% 0px' })
    ids.forEach((id) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [ids, onChange])
}
