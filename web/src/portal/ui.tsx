import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from './icons'

/** The v2 building blocks every portal page shares. The classes live in styles/portal.css. */

type HeaderProps = { label: string; title: string; sub?: ReactNode; children?: ReactNode }

/** Page head: `//` label, title, one line of explanation, and the page's action or live state on the right. */
export function PageHeader({ label, title, sub, children }: HeaderProps) {
  return (
    <header className="pt-head">
      <div className="min-w-0">
        <p className="p-label">{label}</p>
        <h1 className="pt-title">{title}</h1>
        {sub && <p className="pt-sub">{sub}</p>}
      </div>
      {children}
    </header>
  )
}

/** The head of one tab in a department's section: the page's own title is above the tabs. */
export function TabHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pt-head">
      <div className="min-w-0">
        <h2 className="text-[length:var(--bd-fs-h2)] leading-tight font-bold">{title}</h2>
        {sub && <p className="pt-sub">{sub}</p>}
      </div>
      {children}
    </header>
  )
}

/** Where a detail page hangs. The last crumb is the page itself. */
export function Crumbs({ trail, here, label = 'Kruimelpad' }: { trail: { to: string; label: string }[]; here?: string; label?: string }) {
  return (
    <nav aria-label={label} className="pt-crumbs">
      {trail.map((c, i) => (
        <span key={c.to}>
          {i === 0 && <Icon name="back" size={16} />}
          <Link to={c.to}>{c.label}</Link>
          <span aria-hidden="true">/</span>
        </span>
      ))}
      {here && <span aria-current="page">{here}</span>}
    </nav>
  )
}

export type Tone = 'ok' | 'warn' | 'danger' | 'signal' | 'soft' | 'muted'

/** A state: a dot plus a word, never colour alone. */
export function Tag({ tone = 'soft', children }: { tone?: Tone; children: ReactNode }) {
  return <span className="pt-tag" data-tone={tone}>{children}</span>
}

const NOTICE = { info: 'status', warn: 'status', danger: 'alert' } as const

export function Notice({ tone = 'info', children }: { tone?: keyof typeof NOTICE; children: ReactNode }) {
  return <p role={NOTICE[tone]} className="pt-notice" data-tone={tone}>{children}</p>
}

/** Holds the room of what is coming, so the page does not jump when it arrives. */
export function Loading({ rows = 4, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div className="pt-loading">
      <p>Laden…</p>
      {Array.from({ length: rows }, (_, i) => <span key={i} aria-hidden="true" data-tall={tall || undefined} />)}
    </div>
  )
}

const clock = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Amsterdam' })

/** When the numbers on this page came in, from the last answer of the API. */
export function LiveState({ at, stale }: { at: Date | null; stale: boolean }) {
  if (!at) return null
  return (
    <p className="pt-live">
      <Tag tone={stale ? 'warn' : 'ok'}>{stale ? 'geen verbinding' : 'live'}</Tag>
      <span>stand van <time dateTime={at.toISOString()} className="bd-num">{clock.format(at)}</time></span>
    </p>
  )
}

/** A labelled control; the error stands outside the label, so the name stays clean. */
export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <label className="pt-field"><span>{label}</span>{children}</label>
      {error && <p role="alert" className="pt-error">{error}</p>}
    </div>
  )
}
