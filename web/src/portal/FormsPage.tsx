import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { apiFetch } from '../lib/api'
import { FormDetail, STATUS_LABEL } from './FormDetail'
import { Icon } from './icons'
import { Loading, Notice, PageHeader } from './ui'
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
  const list = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)

  // Phone: the pressed row is hidden now, so start at the top of the form. On a desk the focus stays in the list.
  useEffect(() => {
    if (selected === null || !list.current || getComputedStyle(list.current).display !== 'none') return
    window.scrollTo(0, 0)
    back.current?.focus({ preventScroll: true })
  }, [selected])

  useEffect(() => {
    if (search.trim() === q) return // nothing new to look for, so the page stays where it is
    const t = setTimeout(() => { setQ(search.trim()); setPage(1) }, 300)
    return () => clearTimeout(t)
  }, [search, q])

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
      className="pt-chip"
    >
      {label} <span className="font-mono">{counts?.[key] ?? 0}</span>
    </button>
  )

  /** On a phone the form takes the place of the list; this goes back to the row it came from. */
  function close() {
    const id = selected
    flushSync(() => setSelected(null))
    list.current?.querySelector<HTMLElement>(`[data-form="${id}"]`)?.focus()
  }

  return (
    <section>
      <PageHeader label="Klantcontact" title="Formulierinbox" sub="Berichten van het contactformulier en gesprekken die de chatbot overdroeg." />

      <div role="group" aria-label="Statusfilter" className="pt-tabs">
        {STATUSES.map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => pick(() => setStatus(s))}>
            {STATUS_LABEL[s]} <span>{counts?.[s] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {chipButton('mine', 'Mijn formulieren')}
        {chipButton('unassigned', 'Niet toegewezen')}
        <input
          type="search"
          name="q"
          autoComplete="off"
          aria-label="Zoeken"
          placeholder="Zoek op naam, e-mail of bericht…"
          maxLength={100}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="p-input sm:ml-auto sm:w-72"
        />
      </div>

      {error && <Notice tone="danger">Formulieren konden niet laden.</Notice>}
      {!error && !result && <Loading />}
      {/* The detail panel stays visible even when the edited item leaves the current list. */}
      {result && (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
          <div ref={list} className={`gap-3 ${selected !== null ? 'hidden lg:grid' : 'grid'}`}>
            {result.data.length === 0 && <p className="pt-rows pt-empty">Geen formulieren gevonden.</p>}
            {result.data.length > 0 && (
              <div className="pt-rows">
                {result.data.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    data-form={f.id}
                    aria-current={selected === f.id}
                    onClick={() => setSelected(f.id)}
                    className="block w-full px-4 py-3.5 text-left -outline-offset-2 transition-colors hover:bg-raised aria-[current=true]:bg-signal-dim aria-[current=true]:shadow-[inset_2px_0_var(--bd-signal)]"
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-semibold">{f.name}</span>
                      <span className="shrink-0 text-[0.8125rem] text-muted">{relative(f.created_at)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-soft">{firstLine(f.message)}</span>
                    <span className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                      <span>{f.form === 'handoff' ? 'Chat' : 'Contact'} · {STATUS_LABEL[f.status]}</span>
                      <span>{f.assigned_to?.name ?? 'Niet toegewezen'}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between text-sm">
              <button type="button" className="p-button-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Vorige</button>
              <span className="bd-num text-soft">{result.current_page} / {result.last_page}</span>
              <button type="button" className="p-button-ghost" disabled={page >= result.last_page} onClick={() => setPage(page + 1)}>Volgende</button>
            </div>
          </div>
          {selected !== null ? (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-1 lg:sticky lg:top-[calc(var(--pt-bar)+1rem)]">
              <button ref={back} type="button" className="pt-quiet -ml-3 inline-flex items-center gap-2 justify-self-start lg:hidden" onClick={close}>
                <Icon name="back" size={16} />Terug naar de lijst
              </button>
              <FormDetail key={selected} id={selected} onChanged={() => setVersion((v) => v + 1)} />
            </div>
          ) : (
            <p className="pt-rows pt-empty hidden lg:block">Kies een formulier om de details te zien.</p>
          )}
        </div>
      )}
    </section>
  )
}
