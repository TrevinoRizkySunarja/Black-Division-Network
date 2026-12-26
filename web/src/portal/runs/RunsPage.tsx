import { useCallback, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { WORLDS } from '../../worlds/worlds'
import { apiFetch } from '../../lib/api'
import { useAuth } from '../auth'
import { DEPARTMENT_NAME, accentStyle } from '../company/labels'
import { formatTime, type Paginated, type RunRow } from '../types'
import { Loading, Notice, PageHeader, Tag } from '../ui'
import { usePolling } from '../usePolling'
import { NewRun } from './NewRun'
import { NEW, labelFor, RUN_TONE, RUN_WORLDS, isActive } from './runs'
import '../worlds.css'

const POLL_MS = 10_000
/** In the address: filters the list. */
const FILTER = 'afdeling'

/** The assignments: start one, see which team has it, and which wait for a yes or no. */
export function RunsPage() {
  const { may } = useAuth()
  const canRun = RUN_WORLDS.some((w) => may(w.key, 'edit'))
  const [params, setParams] = useSearchParams()
  const asked = params.get(FILTER)
  const department = RUN_WORLDS.some((w) => w.key === asked) ? asked : null
  const chosen = params.get(NEW)
  const open = chosen !== null && canRun

  const change = (key: string, value: string | null) =>
    setParams((now) => {
      const next = new URLSearchParams(now)
      if (value === null) next.delete(key)
      else next.set(key, value)
      return next
    })

  return (
    <section>
      <PageHeader label="Teams" title="Opdrachten" sub="Geef een afdeling een opdracht. Vijf agents werken hem na elkaar uit en jij keurt het resultaat. Er wordt niets verstuurd.">
        {canRun && !open && <button type="button" className="p-button" onClick={() => change(NEW, department ?? '')}>Nieuwe opdracht</button>}
      </PageHeader>
      {open && <NewRun key={chosen} department={chosen} onClose={() => change(NEW, null)} />}
      <div role="group" aria-label="Afdeling" className="wd-chips">
        <button type="button" className="pt-chip" aria-pressed={department === null} onClick={() => change(FILTER, null)}>Alle</button>
        {RUN_WORLDS.filter((w) => may(w.key, 'view')).map((w) => (
          <button key={w.key} type="button" className="pt-chip wd-dot" style={accentStyle(w.key)} aria-pressed={department === w.key} onClick={() => change(FILTER, w.key)}>{w.name}</button>
        ))}
      </div>
      <RunList key={department ?? ''} department={department} canRun={canRun} decides={RUN_WORLDS.some((w) => may(w.key, 'lead'))} />
    </section>
  )
}

type ListProps = {
  department: string | null
  canRun: boolean
  /** May this person approve? Otherwise the same assignment waits for somebody else. */
  decides: boolean
  /** Off where every row would name the same department. */
  named?: boolean
}

export function RunList({ department, canRun, decides, named = true }: ListProps) {
  const [runs, setRuns] = useState<RunRow[] | null>(null)
  const [error, setError] = useState(false)
  const [pages, setPages] = useState(1)
  const [more, setMore] = useState(false)
  const turn = useRef(0)

  const load = useCallback(async () => {
    const mine = ++turn.current
    const query = department ? `department=${department}&` : ''
    try {
      const all = await Promise.all(Array.from({ length: pages }, (_, i) => apiFetch<Paginated<RunRow>>(`/api/team-runs?${query}page=${i + 1}`)))
      if (mine !== turn.current) return
      // A run that starts between two requests moves one along: never show it twice.
      const seen = new Set<string>()
      setRuns(all.flatMap((p) => p.data).filter((r) => !seen.has(r.uuid) && seen.add(r.uuid)))
      setMore(all[0].last_page > pages)
      setError(false)
    } catch {
      if (mine === turn.current) setError(true)
    }
  }, [department, pages])

  usePolling(load, error || runs?.some(isActive) ? POLL_MS : null)

  const waiting = runs?.filter((r) => r.status === 'review').length ?? 0
  return (
    <div className="grid gap-3">
      {error && <Notice tone="danger">{runs ? 'Geen verbinding. Dit is de laatst bekende stand; we blijven het proberen.' : 'Laden lukte niet. We proberen het zo opnieuw.'}</Notice>}
      {!runs && !error && <Loading />}
      {waiting > 0 && <p role="status" className="text-sm text-warn">{waiting === 1 ? '1 opdracht wacht' : `${waiting} opdrachten wachten`} op {decides ? 'jou' : 'een keuze'}.</p>}
      {runs && (
        <ul role="list" aria-label="Opdrachten" className="pt-rows">
          {runs.map((r) => (
            <li key={r.uuid} className="wd-run" style={accentStyle(r.department)}>
              <div className="min-w-0">
                <Link to={`/portal/runs/${r.uuid}`} className="pt-stretch font-medium [overflow-wrap:anywhere]">{r.title}</Link>
                {named && <p className="mt-0.5 text-[0.8125rem] text-muted"><span className="wd-name">{DEPARTMENT_NAME[r.department] ?? r.department}</span></p>}
              </div>
              <Tag tone={RUN_TONE[r.status]}>{labelFor(r.status, decides)}</Tag>
              <time dateTime={r.created_at} className="pt-meta">{formatTime(r.created_at)}</time>
            </li>
          ))}
          {runs.length === 0 && (
            <li className="pt-empty">
              {department ? `Nog geen opdrachten voor ${WORLDS.find((w) => w.key === department)?.name}.` : 'Nog geen opdrachten.'}
              {canRun && ' Begin met Nieuwe opdracht: het team schrijft een concept en jij beslist.'}
            </li>
          )}
        </ul>
      )}
      {more && <p><button type="button" className="p-button-ghost" onClick={() => setPages((n) => n + 1)}>Oudere opdrachten</button></p>}
    </div>
  )
}
