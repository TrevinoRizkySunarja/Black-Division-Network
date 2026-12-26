import { useEffect, useRef, useState, type RefObject } from 'react'
import { createFilm, type Film } from '../film/store'
import { FILM_LENGTH, WORLD_LENGTH } from '../film/timeline'

export type Controls = {
  film: Film
  /** Go to a moment, in screens. Near: the page scrolls there. Far: a cut, so nobody races past seven worlds. */
  go: (unit: number) => void
}

/** The page's clock: native scroll in, one frame of film out. `draw` runs after the picture, in the same frame. */
export function useFilm(track: RefObject<HTMLElement | null>, draw: (film: Film) => void, from: number | null): Controls {
  const [film] = useState(createFilm)
  const paint = useRef(draw)
  const glide = useRef<{ from: number; to: number; t: number } | null>(null)
  const size = useRef({ top: 0, unit: 1 })
  useEffect(() => { paint.current = draw })

  useEffect(() => {
    const el = track.current
    if (!el) return
    const measure = () => {
      film.fold = el.querySelector<HTMLElement>('.w-frame')?.offsetHeight ?? window.innerHeight
      size.current = { top: el.getBoundingClientRect().top + window.scrollY, unit: Math.max(1, el.offsetHeight / FILM_LENGTH) }
    }
    const read = () => film.scrollTo((window.scrollY - size.current.top) / size.current.unit)
    measure()
    if (from !== null) window.scrollTo({ top: size.current.top + from * size.current.unit, behavior: 'instant' })
    film.start((window.scrollY - size.current.top) / size.current.unit)

    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      const passed = (now - last) / 1000
      const dt = Math.min(0.05, Math.max(0.001, passed))
      last = now
      const g = glide.current
      if (g) {
        g.t = Math.min(1, g.t + dt / 1.5)
        const e = g.t < 0.5 ? 4 * g.t ** 3 : 1 - (-2 * g.t + 2) ** 3 / 2
        window.scrollTo({ top: g.from + (g.to - g.from) * e, behavior: 'instant' })
        if (g.t >= 1) glide.current = null
      }
      film.step(dt, Math.min(0.25, Math.max(dt, passed)))
      film.render?.(film.time)
      paint.current(film)
    }
    const run = () => {
      cancelAnimationFrame(frame)
      if (document.visibilityState === 'hidden') return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    // the visitor's own hand always wins from a gliding page
    const stop = () => { glide.current = null }
    const resize = () => { const at = film.goal; measure(); if (Math.abs(at - (window.scrollY - size.current.top) / size.current.unit) > 0.4) read() }
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('touchstart', stop, { passive: true })
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', run)
    run()
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', read)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchstart', stop)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', run)
    }
    // `from` only counts for the first position
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [film, track])

  const [go] = useState(() => (unit: number) => {
    const to = size.current.top + unit * size.current.unit
    if (Math.abs(unit - film.unit) <= WORLD_LENGTH + 0.8) {
      glide.current = { from: window.scrollY, to, t: 0 }
      return
    }
    glide.current = null
    film.cutTo(unit)
    window.scrollTo({ top: to, behavior: 'instant' })
  })
  return { film, go }
}
