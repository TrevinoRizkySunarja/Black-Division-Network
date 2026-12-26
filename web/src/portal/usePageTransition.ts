import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigationType, useOutlet } from 'react-router'
import { useReducedMotion } from '../three/motion'

/** Bedrijf > afdeling > agent (and gesprekken > gesprek) go inwards; the crumbs and the back button go out again. */
const depth = (path: string) => (path.startsWith('/portal/agents/') ? 2 : /^\/portal\/[^/]+\/[^/]+/.test(path) ? 1 : 0)

/** The tabs of a department are one place: its head stays, and only DepartmentSection's own part changes. */
const placeOf = (path: string) => /^\/portal\/company\/[^/]+/.exec(path)?.[0] ?? path

const hasViewTransitions = () => typeof document.startViewTransition === 'function'

/**
 * The page of the current route. Where the browser has View Transitions the old page stays up until the browser has
 * taken its picture (one frame), then the new one crossfades in. Elsewhere the new page is there at once and
 * `className` fades it in. A change of only the query is not a new page.
 */
export function usePageTransition(): { page: ReactNode; pageKey: string | undefined; className: string | undefined } {
  const pathname = placeOf(useLocation().pathname)
  const outlet = useOutlet()
  const arrivedByBack = useNavigationType() === 'POP'
  const supported = hasViewTransitions()
  const animate = !useReducedMotion() && supported
  const [shown, setShown] = useState({ pathname, outlet })
  const latest = useRef({ pathname, outlet })
  const settled = useRef(pathname)
  useLayoutEffect(() => { latest.current = { pathname, outlet } })

  useLayoutEffect(() => {
    if (settled.current === pathname) return
    const from = settled.current
    settled.current = pathname

    const arrive = () => {
      const main = document.getElementById('inhoud')
      // Back leaves the scroll position to the browser. The focus goes to the body, as after a normal page load;
      // from there Escape also closes the department that Bedrijf opens again.
      if (arrivedByBack) {
        if (document.activeElement === main) main?.blur()
        return
      }
      window.scrollTo(0, 0)
      // The link that was followed is gone with the old page: continue from the top of the new one.
      if (document.activeElement === document.body) main?.focus({ preventScroll: true })
    }
    if (!animate) {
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
  }, [pathname, arrivedByBack, animate])

  const waiting = animate && shown.pathname !== pathname
  return {
    page: waiting ? shown.outlet : outlet,
    // Not tied to `animate`: a new key would throw away what is typed on the page when motion is switched.
    pageKey: supported ? undefined : pathname,
    className: supported ? undefined : 'bd-page-in',
  }
}
