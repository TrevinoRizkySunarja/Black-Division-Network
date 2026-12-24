import { useEffect, useRef, useState } from 'react'
import { ThemeToggle } from '../theme/ThemeToggle'
import { prefersReducedMotion, useReducedMotion } from '../three/motion'
import { supportsWebGL } from '../three/webgl'
import { Emblem } from './Emblem'
import { PageLink } from './PageLink'
import { useCurrentSection } from './motion'

const LINKS = [
  ['afdelingen', 'Afdelingen'],
  ['goedkeuren', 'Goedkeuren'],
  ['rapport', 'Rapport'],
  ['prijzen', 'Prijzen'],
  ['vragen', 'Vragen'],
] as const
const IDS = LINKS.map(([id]) => id)

export function SiteHeader({ brand }: { brand: string }) {
  const [current, setCurrent] = useState<string | null>(null)
  const overFilm = useOverFilm()
  useCurrentSection(IDS, setCurrent)

  return (
    <header className={`site-header ${overFilm ? 'site-night' : 'is-solid'}`}>
      <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-2 px-[var(--bd-gutter)]">
        <a href="#top" className="mr-auto flex min-h-11 items-center gap-3">
          <Emblem className="size-8 shrink-0" />
          <span className="leading-none">
            <span translate="no" className="block font-display text-[0.9375rem] font-bold tracking-[0.14em] whitespace-nowrap uppercase max-[380px]:tracking-[0.06em]">{brand}</span>
            <span className="mt-1 block text-[0.8125rem] whitespace-nowrap text-soft">AI-klantenservice</span>
          </span>
        </a>
        <nav aria-label="Hoofdmenu" className="hidden items-center lg:flex">
          {LINKS.map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={current === id || undefined} className="site-nav-link">{label}</a>
          ))}
        </nav>
        <PageLink to="/portal" className="site-nav-link mr-2 hidden! lg:inline-flex!">Inloggen</PageLink>
        <a href="#contact" className="p-button mr-2 hidden h-11! lg:inline-flex">Kennismaken</a>
        <ThemeToggle className="shrink-0 border-transparent! bg-transparent! shadow-none!" />
        <Menu current={current} />
      </div>
    </header>
  )
}

function Menu({ current }: { current: string | null }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const { style } = document.documentElement
    style.overflow = 'hidden'
    // the menu only exists below 1024 px; turning a tablet must not leave the page locked behind it
    const wide = window.matchMedia?.('(min-width: 1024px)')
    const close = () => dialog.current?.close()
    wide?.addEventListener('change', close)
    return () => {
      style.overflow = ''
      wide?.removeEventListener('change', close)
    }
  }, [open])

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => { dialog.current?.showModal?.(); setOpen(true) }}
        className="-mr-2 inline-flex min-h-11 items-center gap-2.5 px-2 text-[0.9375rem] font-medium lg:hidden"
      >
        Menu
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 7h16M2 13h16" /></svg>
      </button>
      <dialog
        ref={dialog}
        aria-label="Menu"
        data-lenis-prevent
        className="site-menu"
        onClose={() => setOpen(false)}
        onClick={(e) => { if ((e.target as Element).closest('a')) dialog.current?.close() }}
      >
        {open && (
          <div className="flex min-h-full flex-col px-[var(--bd-gutter)] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="flex h-16 shrink-0 items-center justify-end">
              <button type="button" onClick={() => dialog.current?.close()} className="-mr-2 inline-flex min-h-11 items-center gap-2.5 px-2 text-[0.9375rem] font-medium">
                Sluiten
                <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m4 4 12 12M16 4 4 16" /></svg>
              </button>
            </div>
            <nav aria-label="Menu" className="mt-4 border-t border-line">
              {LINKS.map(([id, label]) => (
                <a key={id} href={`#${id}`} aria-current={current === id || undefined} className="bd-heading flex min-h-14 items-center border-b border-line text-[1.625rem] aria-[current]:text-signal">{label}</a>
              ))}
            </nav>
            <div className="mt-auto grid gap-3 pt-8">
              <a href="#contact" className="p-button h-12!">Plan een kennismaking</a>
              <PageLink to="/portal" className="p-button-ghost h-12!">Inloggen</PageLink>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}

/**
 * True while the header lies over the moving film, which is a night scene in both themes. The still version of the
 * film has text running under the header, so there it stays solid.
 */
function useOverFilm(): boolean {
  const [over, setOver] = useState(() => supportsWebGL() && !prefersReducedMotion())
  const still = useReducedMotion()
  useEffect(() => {
    const film = document.getElementById('film')
    if (!film || typeof IntersectionObserver === 'undefined' || still || !supportsWebGL()) {
      setOver(false)
      return
    }
    // a one pixel line at the bottom edge of the header
    const watch = () => {
      const observer = new IntersectionObserver(([entry]) => setOver(entry.isIntersecting), {
        rootMargin: `-64px 0px ${65 - window.innerHeight}px 0px`,
      })
      observer.observe(film)
      return observer
    }
    let observer = watch()
    const again = () => { observer.disconnect(); observer = watch() }
    window.addEventListener('resize', again)
    return () => { observer.disconnect(); window.removeEventListener('resize', again) }
  }, [still])
  return over
}
