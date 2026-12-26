import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLocation } from 'react-router'
import { WORLDS } from '../worlds/worlds'
import { Emblem } from './Emblem'
import { PageLink } from './PageLink'

const LINKS = [
  ['chatbots', 'Diensten'],
  ['samen', 'Werkwijze'],
  ['contact', 'Contact'],
] as const

/** A link to a part of the home page: a cut on the page itself, a page change from anywhere else. */
function SectionLink({ id, className, children }: { id: string; className: string; children: string }) {
  const home = useLocation().pathname === '/'
  return home
    ? <a href={`#${id}`} className={className}>{children}</a>
    : <PageLink to={`/#${id}`} className={className}>{children}</PageLink>
}

/** Lies over the scene of every page of the site; the scenes are dark, so it needs no bar of its own. */
export function SiteHeader({ brand }: { brand: string }) {
  const home = useLocation().pathname === '/'
  const mark = (
    <>
      <Emblem className="size-8 shrink-0" />
      <span translate="no" className="font-display text-[0.9375rem] font-bold tracking-[0.14em] whitespace-nowrap uppercase max-[380px]:tracking-[0.06em]">{brand}</span>
    </>
  )
  const brandClass = 'mr-auto flex min-h-11 items-center gap-3'
  return (
    <header className="site-header site-night">
      <div className="flex h-16 items-center gap-2 px-[var(--bd-gutter)]">
        {home ? <a href="#top" className={brandClass}>{mark}</a> : <PageLink to="/" className={brandClass}>{mark}</PageLink>}
        <nav aria-label="Hoofdmenu" className="hidden items-center lg:flex">
          {LINKS.map(([id, label]) => <SectionLink key={id} id={id} className="site-nav-link">{label}</SectionLink>)}
          <PageLink to="/portal" className="site-nav-link">Inloggen</PageLink>
        </nav>
        <Menu />
      </div>
    </header>
  )
}

function Menu() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  // the names stay while the menu fades away; without them there is an empty black panel for a moment
  const [filled, setFilled] = useState(false)

  useEffect(() => {
    if (open) return
    const timer = window.setTimeout(() => setFilled(false), 400)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    const { style } = document.documentElement
    style.overflow = 'hidden'
    return () => { style.overflow = '' }
  }, [open])

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => { dialog.current?.showModal?.(); setOpen(true); setFilled(true) }}
        className="-mr-2 inline-flex min-h-11 cursor-pointer items-center gap-2.5 px-2 text-[0.9375rem] font-medium lg:ml-3"
      >
        Menu
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 7h16M2 13h16" /></svg>
      </button>
      <dialog
        ref={dialog}
        aria-label="Menu"
        className="site-menu"
        onClose={() => setOpen(false)}
        onClick={(e) => { if ((e.target as Element).closest('a')) dialog.current?.close() }}
      >
        {(open || filled) && (
          <div className="flex min-h-full flex-col px-[var(--bd-gutter)] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="flex h-16 shrink-0 items-center justify-end">
              <button type="button" onClick={() => dialog.current?.close()} className="-mr-2 inline-flex min-h-11 cursor-pointer items-center gap-2.5 px-2 text-[0.9375rem] font-medium">
                Sluiten
                <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m4 4 12 12M16 4 4 16" /></svg>
              </button>
            </div>
            <nav aria-label="Alle onderdelen" className="site-menu-worlds">
              {WORLDS.map((w) => (
                <PageLink key={w.key} to={`/diensten/${w.key}`} className="site-menu-world" style={{ '--a': w.accent } as CSSProperties}>{w.name}</PageLink>
              ))}
            </nav>
            <nav aria-label="Menu" className="mt-auto -ml-3 flex flex-wrap pt-8">
              {LINKS.slice(1).map(([id, label]) => <SectionLink key={id} id={id} className="site-nav-link">{label}</SectionLink>)}
              <PageLink to="/portal" className="site-nav-link">Inloggen</PageLink>
            </nav>
          </div>
        )}
      </dialog>
    </>
  )
}
