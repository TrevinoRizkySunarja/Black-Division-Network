import { useEffect, useState, type RefObject } from 'react'

/** `near`: worth loading and keeping. `seen`: worth moving. */
export function useNear(el: RefObject<HTMLElement | null>) {
  const [blind] = useState(() => typeof IntersectionObserver !== 'function')
  const [near, setNear] = useState(blind)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (blind) return
    const far = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '70% 0px' })
    const here = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: '-12% 0px' })
    far.observe(el.current!)
    here.observe(el.current!)
    return () => { far.disconnect(); here.disconnect() }
  }, [el, blind])
  return { near, seen }
}
