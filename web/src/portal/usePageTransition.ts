import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigationType, useOutlet } from 'react-router'
import { prefersReducedMotion } from '../three/webgl'

/** Bedrijf > afdeling > agent (and gesprekken > gesprek) go inwards; the crumbs and the back button go out again. */
const depth = (path: string) => (path.startsWith('/portal/agents/') ? 2 : /^\/portal\/[^/]+\/[^/]+/.test(path) ? 1 : 0)

const canAnimate = () => typeof document.startViewTransition === 'function' && !prefersReducedMotion()

/**
 * The page of the current route. Where the browser has View Transitions the old page stays up until the browser has
 * taken its picture (one frame), then the new one crossfades in. Elsewhere the new page is there at once and
 * `className` fades it in. A change of only the query is not a new page.
 */
export function usePageTransition(): { page: ReactNode; pageKey: string | undefined; className: string | undefined } {
  const { pathname } = useLocation()
  const outlet = useOutlet()
  const arrivedByBack = useNavigationType() === 'POP'
  const animate = canAnimate()
  const [shown, setShown] = useState({ pathname, outlet })
  const latest = useRef({ pathname, outlet })
  const settled = useRef(pathname)
  useLayoutEffect(() => { latest.current = { pathname, outlet } })

  useLayoutEffect(() => {
    if (settled.current === pathname) return
    const from = settled.current
    settled.current = pathname

    const arrive = () => {
      if (!arrivedByBack) window.scrollTo(0, 0)
      // The link that was followed is gone with the old page: continue from the top of the new one.
      if (document.activeElement === document.body) document.getElementById('inhoud')?.focus({ preventScroll: true })
    }
    if (!canAnimate()) {
      setShown(latest.current)
      arrive()
      return
    }
    const step = depth(pathname) - depth(from)
    document.documentElement.dataset.nav = step > 0 ? 'in' : step < 0 ? 'out' : 'flat'
    const view = document.startViewTransition(() => {
      flushSync(() => setShown(latest.current))
      arrive()
    })
    // A skipped transition (hidden tab, or the next click came first) rejects `ready`; the page is swapped anyway.
    view.ready.catch(() => undefined)
    return () => view.skipTransition()
  }, [pathname, arrivedByBack])

  const waiting = animate && shown.pathname !== pathname
  return {
    page: waiting ? shown.outlet : outlet,
    pageKey: animate ? undefined : pathname,
    className: animate ? undefined : 'bd-page-in',
  }
}
