import { useEffect, type MouseEvent, type RefObject } from 'react'
import { useNavigate } from 'react-router'
import { prefersReducedMotion } from '../three/motion'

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

/**
 * Marks an element with data-away while the visitor scrolls down, and takes the mark off on the way up and at the
 * end of the page. site.css uses it on narrow screens, where a floating button would lie on the text.
 */
export function useAwayWhileReading(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let turned = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      const away = ref.current?.hasAttribute('data-away') ?? false
      const atEnd = y + window.innerHeight > document.documentElement.scrollHeight - 80
      // the highest or lowest point since the last change of direction
      if (away ? y > turned : y < turned) turned = y
      if (!away && y - turned > 24 && !atEnd) {
        ref.current?.setAttribute('data-away', '')
        turned = y
      } else if (away && (turned - y > 24 || atEnd)) {
        ref.current?.removeAttribute('data-away')
        turned = y
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [ref])
}
