import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { Notice, Tag } from '../ui'
import type { Problem } from './api'
import { JOB_STATUS, JOB_TONE } from './names'
import type { Job } from './types'
import './trading.css'

/** The menu inside a tab. `''` is its first page. */
export function SubNav({ label, base, items }: { label: string; base: string; items: { path: string; label: string }[] }) {
  const { pathname } = useLocation()
  const here = pathname.replace(/\/+$/, '').slice(base.length + 1)
  const current = items.find((i) => (i.path === '' ? here === '' : here === i.path || here.startsWith(`${i.path}/`)))
  const row = useRef<HTMLUListElement>(null)
  // On a phone the row is wider than the screen: the open one is always in sight.
  useEffect(() => {
    const list = row.current
    const chip = list?.querySelector<HTMLElement>('[aria-current]')
    if (list && chip) list.scrollLeft = chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2
  }, [current?.path])
  return (
    <nav aria-label={label} className="tr-nav">
      <ul ref={row} role="list">
        {items.map((i) => (
          <li key={i.path}><Link to={i.path ? `${base}/${i.path}` : base} className="pt-chip" aria-current={i === current ? (here === i.path ? 'page' : 'true') : undefined}>{i.label}</Link></li>
        ))}
      </ul>
    </nav>
  )
}

/** Not there: either it does not exist yet, or the answer did not come. */
export function Gone({ problem, missing, onRetry }: { problem: Problem; missing: string; onRetry?: () => void }) {
  if (problem === 'missing') return <p className="pt-rows pt-empty">{missing}</p>
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Notice tone="danger">Laden lukte niet.</Notice>
      {onRetry && <button type="button" className="p-button-ghost" onClick={onRetry}>Opnieuw proberen</button>}
    </div>
  )
}

/** A table on a desk, one block per row on a phone. `right` holds the columns with numbers. */
export function Table({ label, columns, right = [], children }: { label: string; columns: string[]; right?: string[]; children: ReactNode }) {
  return (
    <div className="pt-rows">
      <table role="table" aria-label={label} className="pt-table pt-wide">
        <thead role="rowgroup"><tr role="row">{columns.map((c) => <th key={c} role="columnheader" className={right.includes(c) ? 'right' : ''}>{c}</th>)}</tr></thead>
        <tbody role="rowgroup">{children}</tbody>
      </table>
    </div>
  )
}
export function Td({ label, num = false, wide = false, children }: { label: string; num?: boolean; wide?: boolean; children: ReactNode }) {
  return <td role="cell" data-label={label} className={`${num ? 'num right' : ''} ${wide ? 'wide' : ''}`}>{children}</td>
}

export function Cell({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return (
    <div>
      <dt className="pt-cap">{label}</dt>
      <dd className="pt-num mt-1 text-xl!">{value}</dd>
      {children && <dd className="mt-1 text-[0.8125rem] text-pretty text-muted">{children}</dd>}
    </div>
  )
}

/** A question before something that cannot be taken back. The focus starts on the way out. */
export function Confirm({ title, children, yes, busy, onYes, onNo }: { title: string; children: ReactNode; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  const no = useRef<HTMLButtonElement>(null)
  useEffect(() => { no.current?.focus() }, [])
  return (
    <div role="alertdialog" aria-label={title} className="bd-page-in grid gap-3 rounded-card border border-danger bg-panel p-4" onKeyDown={(e) => { if (e.key === 'Escape') onNo() }}>
      <h4 className="text-lg font-semibold">{title}</h4>
      <div className="max-w-2xl text-[0.9375rem] text-pretty text-soft">{children}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="p-button-danger" disabled={busy} onClick={onYes}>{busy ? 'Bezig…' : yes}</button>
        <button ref={no} type="button" className="p-button-ghost" disabled={busy} onClick={onNo}>Annuleer</button>
      </div>
    </div>
  )
}

export function CopyButton({ text, children }: { text: string; children: ReactNode }) {
  const [said, setSaid] = useState<'yes' | 'no' | null>(null)
  async function copy() {
    setSaid(null)
    try {
      await navigator.clipboard.writeText(text)
      setSaid('yes')
    } catch {
      setSaid('no')
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button type="button" className="p-button-ghost" onClick={() => void copy()}>{children}</button>
      <span role="status" className={`text-[0.8125rem] ${said === 'no' ? 'text-danger' : 'text-soft'}`}>{said === 'yes' ? 'Gekopieerd' : said === 'no' ? 'Kopiëren lukte niet. Selecteer de tekst zelf.' : ''}</span>
    </span>
  )
}

export const JobTag = ({ status }: { status: Job['status'] }) => <Tag tone={JOB_TONE[status]}>{JOB_STATUS[status]}</Tag>
