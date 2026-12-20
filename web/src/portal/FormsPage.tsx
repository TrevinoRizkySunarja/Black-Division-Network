import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { FormDetail, STATUS_LABEL } from './FormDetail'
import { formatTime, type FormCounts, type FormItem, type FormStatus, type Paginated } from './types'

type Chip = 'mine' | 'unassigned' | null
type FormsResponse = Paginated<FormItem> & { counts: FormCounts }

const STATUSES = Object.keys(STATUS_LABEL) as FormStatus[]
const firstLine = (text: string) => text.split('\n').find((l) => l.trim() !== '') ?? ''

function relative(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'zojuist'
  if (minutes < 60) return `${minutes} min geleden`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} uur geleden`
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / 1440)} d geleden`
  return formatTime(iso)
}

export function FormsPage() {
  const [status, setStatus] = useState<FormStatus>('new')
  const [chip, setChip] = useState<Chip>(null)
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<FormsResponse | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1) }, 300)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams({ status })
    if (chip === 'mine') params.set('assigned', 'me')
    if (chip === 'unassigned') params.set('assigned', 'unassigned')
    if (q) params.set('q', q)
    if (page > 1) params.set('page', String(page))
    apiFetch<FormsResponse>(`/api/forms?${params}`)
      .then((r) => { if (!cancelled) { setResult(r); setError(false) } })
      .catch(() => { if (!cancelled) setError(true) })
    return () => { cancelled = true }
  }, [status, chip, q, page, version])

  // After a change empties the last page, step back instead of getting stuck past the end.
  useEffect(() => {
    if (result && result.last_page > 0 && page > result.last_page) setPage(result.last_page)
  }, [result, page])

  const counts = result?.counts
  const pick = (next: () => void) => { next(); setPage(1) }
  const chipButton = (key: Exclude<Chip, null>, label: string) => (
    <button
      type="button"
      aria-pressed={chip === key}
      onClick={() => pick(() => setChip(chip === key ? null : key))}
      className={`rounded-full border px-3 py-1 text-sm ${chip === key ? 'border-signal text-signal' : 'border-line text-muted hover:text-text'}`}
    >
      {label} <span className="font-mono">{counts?.[key] ?? 0}</span>
    </button>
  )

  return (
    <section className="space-y-6">
      <header><p className="p-label">Formulieren</p><h1 className="mt-1 text-3xl font-bold">Formulierinbox</h1></header>

      <div role="group" aria-label="Statusfilter" className="flex flex-wrap gap-1 border-b border-line">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => pick(() => setStatus(s))}
            className={`px-3 py-2 text-sm ${status === s ? 'border-b-2 border-signal text-signal' : 'text-muted hover:text-text'}`}
          >
            {STATUS_LABEL[s]} <span className="font-mono">{counts?.[s] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {chipButton('mine', 'Mijn formulieren')}
        {chipButton('unassigned', 'Niet toegewezen')}
        <input
          type="search"
          aria-label="Zoeken"
          placeholder="Zoek op naam, e-mail of bericht"
          maxLength={100}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="p-input ml-auto w-full sm:w-72"
        />
      </div>

      {error && <p role="alert" className="p-card text-danger">Formulieren konden niet laden.</p>}
      {!error && !result && <p className="text-muted">Laden…</p>}
      {/* The detail panel stays visible even when the edited item leaves the current list. */}
      {result && (
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-2">
            {result.data.length === 0 && <p className="p-card text-muted">Geen formulieren gevonden.</p>}
            {result.data.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-current={selected === f.id}
                onClick={() => setSelected(f.id)}
                className={`p-card block w-full text-left ${selected === f.id ? 'border-signal' : ''}`}
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-line px-1.5 font-mono text-[11px] uppercase text-muted">{f.form === 'handoff' ? 'Chat' : 'Contact'}</span>
                  <span className="font-semibold">{f.name}</span>
                  <span className="ml-auto font-mono text-xs text-muted">{relative(f.created_at)}</span>
                </span>
                <span className="mt-1 block truncate text-sm">{firstLine(f.message)}</span>
                <span className="mt-1 flex justify-between font-mono text-xs text-muted">
                  <span className="text-signal">{STATUS_LABEL[f.status]}</span>
                  <span>{f.assigned_to?.name ?? 'Niet toegewezen'}</span>
                </span>
              </button>
            ))}
            <div className="flex items-center justify-between pt-2 text-sm">
              <button type="button" className="p-button-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Vorige</button>
              <span className="font-mono text-muted">{result.current_page} / {result.last_page}</span>
              <button type="button" className="p-button-ghost" disabled={page >= result.last_page} onClick={() => setPage(page + 1)}>Volgende</button>
            </div>
          </div>
          {selected !== null ? (
            <FormDetail key={selected} id={selected} onChanged={() => setVersion((v) => v + 1)} />
          ) : (
            <p className="p-card text-muted">Kies een formulier om de details te zien.</p>
          )}
        </div>
      )}
    </section>
  )
}
