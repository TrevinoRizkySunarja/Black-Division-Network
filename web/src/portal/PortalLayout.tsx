import { Emblem } from '../site/Emblem'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ThemeToggle } from '../theme/ThemeToggle'
import { useAuth } from './auth'
import { Icon, type IconName } from './icons'
import { accentStyle, SHORT_NAME } from './company/labels'
import { WORLDS, type WorldKey } from '../worlds/worlds'
import { ROLE_LABEL } from './roles'
import { usePageTransition } from './usePageTransition'

const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

const staticDemo = import.meta.env.VITE_STATIC_DEMO === '1'

type Section = { to: string; label: string; icon: IconName }
/** On a phone these four are the tab bar; the rest opens with Meer. */
const MAIN: Section[] = [
  { to: '/portal/hub', label: 'Hub', icon: 'hub' },
  { to: '/portal', label: 'Inbox', icon: 'inbox' },
  { to: '/portal/company', label: 'Bedrijf', icon: 'company' },
  { to: '/portal/runs', label: 'Opdrachten', icon: 'runs' },
]
const CUSTOMERS: Section[] = [
  { to: '/portal/conversations', label: 'Gesprekken', icon: 'conversations' },
  { to: '/portal/forms', label: 'Formulieren', icon: 'forms' },
  { to: '/portal/documents', label: 'Voorstellen', icon: 'documents' },
  { to: '/portal/knowledge', label: 'Kennisbank', icon: 'knowledge' },
]
const RECORDS: Section[] = [
  { to: '/portal/reports', label: 'Rapporten', icon: 'reports' },
  { to: '/portal/activity', label: 'Activiteit', icon: 'activity' },
]
const EXPORTS: Section = { to: '/portal/exports', label: 'Exporteren', icon: 'exports' }
const TEAM: Section = { to: '/portal/team', label: 'Team', icon: 'team' }

/** A page belongs to one section: the inbox is not the parent of everything. */
const contains = (to: string, path: string) =>
  to === '/portal' ? path === to : path === to || path.startsWith(`${to}/`) || (to === '/portal/company' && path.startsWith('/portal/agents/'))
const departmentTo = (key: WorldKey) => `/portal/company/${key}`
/** Its section, and the pages of its agents. */
const inDepartment = (key: WorldKey, path: string) => contains(departmentTo(key), path) || path.startsWith(`/portal/agents/${key}.`)

export function PortalLayout() {
  const { user, logout, can, levelAt } = useAuth()
  const { pathname } = useLocation()
  const { page, pageKey, className } = usePageTransition()
  const [open, setOpen] = useState(false)
  const more = useRef<HTMLButtonElement>(null)

  const groups: { title: string; sections: Section[] }[] = [
    { title: 'Klantcontact', sections: CUSTOMERS },
    { title: 'Verslag', sections: can('export-data') ? [...RECORDS, EXPORTS] : RECORDS },
    ...(can('manage-users') ? [{ title: 'Beheer', sections: [TEAM] }] : []),
  ]
  const hidden = groups.flatMap((g) => g.sections)
  const path = pathname.replace(/\/+$/, '')
  const current = [...MAIN, ...hidden].find((s) => contains(s.to, path))
  const departments = WORLDS.filter((w) => levelAt(w.key))
  const department = WORLDS.find((w) => contains(departmentTo(w.key), path))
  const label = department?.name ?? current?.label

  const [before] = useState(() => document.title)
  useEffect(() => () => { document.title = before }, [before])
  // The section of a department names its own tab.
  const title = department ? null : current?.label
  useEffect(() => { if (title) document.title = `${title} · ${brand}` }, [title])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      more.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const link = ({ to, label, icon }: Section) => (
    <li key={to}>
      <Link
        to={to}
        className="pt-nav-link"
        aria-current={path === to ? 'page' : contains(to, path) ? 'true' : undefined}
        onClick={() => setOpen(false)}
      >
        <Icon name={icon} />
        <span>{label}</span>
      </Link>
    </li>
  )

  return (
    <div className="pt bd-night">
      <a href="#inhoud" className="pt-skip">Naar de inhoud</a>
      <aside className="pt-rail">
        <div className="pt-brand">
          <Mark />
          <p translate="no">{brand}</p>
        </div>
        <nav
          aria-label="Hoofdmenu"
          className="pt-nav"
          onBlur={(e) => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
        >
          <ul role="list" className="pt-nav-main">{MAIN.map(link)}</ul>
          <button
            ref={more}
            type="button"
            className="pt-nav-link pt-more"
            aria-expanded={open}
            aria-controls="meer"
            data-active={hidden.some((s) => contains(s.to, path)) || undefined}
            onClick={() => setOpen(!open)}
          >
            <Icon name={open ? 'close' : 'more'} />
            <span>Meer</span>
          </button>
          <div id="meer" className="pt-sheet" data-open={open || undefined}>
            {departments.length > 0 && (
              <div role="group" aria-label="Afdelingen">
                <p className="pt-nav-title" aria-hidden="true">Afdelingen</p>
                <ul role="list" className="pt-nav-departments">
                  {departments.map((w) => (
                    <li key={w.key} style={accentStyle(w.key)}>
                      <Link
                        to={departmentTo(w.key)} className="pt-nav-link" onClick={() => setOpen(false)}
                        aria-current={path === departmentTo(w.key) ? 'page' : inDepartment(w.key, path) ? 'true' : undefined}
                      >
                        <span>{SHORT_NAME[w.key]}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {groups.map((g) => (
              <div key={g.title} role="group" aria-label={g.title}>
                <p className="pt-nav-title" aria-hidden="true">{g.title}</p>
                <ul role="list">{g.sections.map(link)}</ul>
              </div>
            ))}
            <div className="pt-user">
              <p className="min-w-0">
                <span className="block truncate text-sm font-medium">{user?.name}</span>
                {user && <span className="block text-xs text-muted">{ROLE_LABEL[user.role]}</span>}
              </p>
              <button type="button" onClick={logout} className="pt-quiet">Uitloggen</button>
            </div>
          </div>
        </nav>
        {open && <div className="pt-scrim" onClick={() => setOpen(false)} />}
      </aside>
      <div className="min-w-0">
        <header className="pt-bar">
          <span className="pt-bar-mark"><Mark /></span>
          <p className="truncate text-sm font-medium">{label ?? brand}</p>
          <Clock />
          <ThemeToggle className="pt-theme" />
        </header>
        <main id="inhoud" tabIndex={-1} className="pt-main">
          {staticDemo && <p role="note" className="mb-6 rounded-md border border-line bg-raised px-3 py-2 text-sm">Testversie met voorbeeldgegevens. Er wordt niets verstuurd of opgeslagen.</p>}
          <div key={pageKey} className={className}>{page}</div>
        </main>
      </div>
    </div>
  )
}

const day = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' })
const time = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' })

/** Dutch time, because that is when the reports and agents run. */
function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), 60_000 - (Date.now() % 60_000))
    return () => clearTimeout(timer)
  }, [now])
  return (
    <time dateTime={now.toISOString()} className="pt-clock">
      <span>{day.format(now)}</span> {time.format(now)}
    </time>
  )
}

/** The brand mark: the same emblem as the site. */
export function Mark() {
  return <Emblem className="size-6 shrink-0" />
}
