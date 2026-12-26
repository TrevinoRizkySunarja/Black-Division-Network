import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { DEPARTMENTS, type DeptKey } from '../../three/layout'
import { DepartmentExplorer } from '../../three/zoom/DepartmentExplorer'
import type { ExplorerAgent } from '../../three/zoom/DepartmentPanel'
import { apiFetch } from '../../lib/api'
import { Icon } from '../icons'
import type { Company, DepartmentDetail } from '../types'
import { Tag } from '../ui'
import { HeadquartersWait } from './HeadquartersWait'
import { STATUS_LABEL, STATUS_TONE } from './labels'
import { PaperBanner } from './ui'

type Agents = Partial<Record<DeptKey, ExplorerAgent[]>>
const isDept = (key: string | null): key is DeptKey => DEPARTMENTS.some((d) => d.key === key)

/** The opened department lives in the address (?afdeling=ads), so back from an agent page returns to it. */
const PARAM = 'afdeling'

/**
 * The headquarters on live data: one request per department, because the map itself only carries counts. This file
 * is a lazy chunk; three.js sits in a second one behind it.
 */
export default function CompanyExplorer({ departments }: { departments: Company['departments'] }) {
  const [agents, setAgents] = useState<Agents | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [params, setParams] = useSearchParams()

  const keys = departments.filter((d) => d.access).map((d) => d.key).filter(isDept).join()
  const locked = departments.filter((d) => !d.access).map((d) => d.key).join()
  const shut = useMemo(() => locked.split(',').filter(isDept), [locked])
  useEffect(() => {
    let cancelled = false
    Promise.all(
      keys.split(',').filter(Boolean).map(async (key) => {
        const { agents: list } = await apiFetch<DepartmentDetail>(`/api/departments/${key}`)
        return [key, list.map(({ key: agent, name, status, enabled, locked, job }): ExplorerAgent => ({ key: agent, name, status, enabled, locked, job }))] as const
      }),
    )
      .then((all) => !cancelled && setAgents(Object.fromEntries(all) as Agents))
      .catch(() => !cancelled && setFailed(true))
    return () => { cancelled = true }
  }, [keys, attempt])

  const pending = useMemo(
    () => Object.fromEntries(departments.flatMap((d) => (d.access && d.pending_approvals > 0 ? [[d.key, d.pending_approvals]] : []))) as Partial<Record<DeptKey, number>>,
    [departments],
  )

  const asked = params.get(PARAM)
  const onChange = useCallback(
    (key: DeptKey | null) =>
      setParams((now) => {
        const next = new URLSearchParams(now)
        if (key) next.set(PARAM, key)
        else next.delete(PARAM)
        return next
      }),
    [setParams],
  )
  const panel = useCallback(
    (key: DeptKey) => (locked.split(',').includes(key) ? <Shut dept={key} /> : <Inside dept={key} agents={agents?.[key] ?? []} pending={pending[key] ?? 0} />),
    [agents, pending, locked],
  )

  // Never a map with guessed states: without all departments the list below is the honest picture.
  if (failed) {
    return (
      <div role="status" className="pt-rows flex flex-wrap items-center justify-between gap-4 p-4">
        <p className="text-[0.9375rem]">De kaart kon niet laden. De lijst hieronder werkt gewoon.</p>
        <button type="button" className="p-button-ghost" onClick={() => { setFailed(false); setAttempt((n) => n + 1) }}>Opnieuw proberen</button>
      </div>
    )
  }
  if (!agents) return <HeadquartersWait />
  return <DepartmentExplorer agents={agents} pending={pending} locked={shut} initial={isDept(asked) ? asked : null} onChange={onChange} renderPanel={panel} className="pt-hq" />
}

/** A department this person has no level for. */
function Shut({ dept }: { dept: DeptKey }) {
  return (
    <div className="grid gap-4">
      <p className="flex items-center gap-2 font-medium"><Icon name="lock" size={18} />Op slot</p>
      <p className="text-sm text-pretty text-soft">Je hebt hier geen toegang. De eigenaar of de directie kan die geven.</p>
      <Link to={`/portal/company/${dept}`} className="p-button-ghost">Meer hierover</Link>
    </div>
  )
}

function Inside({ dept, agents, pending }: { dept: DeptKey; agents: ExplorerAgent[]; pending: number }) {
  return (
    <div className="grid gap-4">
      {dept === 'trading' && <PaperBanner compact />}
      <div className="grid gap-2">
        {pending > 0 && <Link to="/portal" className="p-button">Naar de inbox</Link>}
        <Link to={`/portal/company/${dept}`} className="p-button-ghost">Open afdeling</Link>
      </div>
      {agents.length === 0 && <p className="text-sm text-muted">Geen agents in deze afdeling.</p>}
      <ul role="list" className="border-t border-line empty:hidden">
        {agents.map((a) => (
          <li key={a.key} className="relative -mx-2 border-b border-line px-2 py-3 transition-colors last:border-b-0 hover:bg-raised">
            <div className="flex items-baseline justify-between gap-3">
              <Link to={`/portal/agents/${a.key}`} className={`pt-stretch font-medium ${a.enabled ? '' : 'text-muted'}`}>{a.name}</Link>
              {a.enabled ? <Tag tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Tag> : <Tag tone="muted">uitgeschakeld</Tag>}
            </div>
            {a.job && <p className="mt-0.5 text-[0.8125rem] leading-normal text-pretty text-soft">{a.job}</p>}
            {a.locked && <p className="mt-1 flex items-center gap-1.5 text-[0.8125rem] text-muted"><Icon name="lock" size={14} />vergrendeld</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}
