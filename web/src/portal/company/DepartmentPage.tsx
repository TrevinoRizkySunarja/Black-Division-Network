import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError, apiFetch } from '../../lib/api'
import { useAuth } from '../auth'
import { formatTime, type AgentSummary, type DepartmentDetail } from '../types'
import { patchAgent } from './labels'
import { AgentSwitch, ApprovalPill, PaperBanner, StatusPill } from './ui'

/** One department: its agents with job, trigger, status, approval flag and (for manage-agents) the on/off switch. */
export function DepartmentPage() {
  const { key = '' } = useParams()
  // Keyed by the route param: another department mounts fresh state instead of resetting it in an effect.
  return <DepartmentView key={key} departmentKey={key} />
}

function DepartmentView({ departmentKey: key }: { departmentKey: string }) {
  const canManage = useAuth().can('manage-agents')
  const [data, setData] = useState<DepartmentDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    apiFetch<DepartmentDetail>(`/api/departments/${encodeURIComponent(key)}`)
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setLoadError(err instanceof ApiError && err.status === 404 ? 'Afdeling niet gevonden.' : 'Laden lukte niet.'))
    return () => { cancelled = true }
  }, [key])

  async function toggle(agent: AgentSummary, enabled: boolean) {
    setBusy(agent.key)
    setError(null)
    const message = await patchAgent(agent.key, { enabled })
    if (message) setError(message)
    else setData((d) => d && { ...d, agents: d.agents.map((a) => (a.key === agent.key ? { ...a, enabled } : a)) })
    setBusy(null)
  }

  return (
    <section className="space-y-6">
      <header>
        <nav aria-label="Kruimelpad" className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">
          <Link to="/portal/company" className="hover:text-signal">Bedrijf</Link> <span aria-hidden>/</span> {data?.department.name ?? key}
        </nav>
        {data && (
          <>
            <h1 className="mt-1 text-3xl font-bold">{data.department.name}</h1>
            <p className="mt-1 text-sm text-muted">{data.department.mission}</p>
          </>
        )}
      </header>
      {key === 'trading' && <PaperBanner compact />}
      {loadError && <p role="alert" className="text-danger">{loadError}</p>}
      {error && <p role="alert" className="rounded-md border border-danger/50 px-3 py-2 text-sm text-danger">{error}</p>}
      {!data && !loadError && <p className="text-muted">Laden…</p>}
      {data && (
        <ul className="divide-y divide-line rounded-[10px] border border-line bg-panel">
          {data.agents.map((a) => (
            <li key={a.key} aria-labelledby={`agent-${a.slug}`} className="flex items-start justify-between gap-4 p-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link id={`agent-${a.slug}`} to={`/portal/agents/${a.key}`} className="font-semibold hover:text-signal">{a.name}</Link>
                  <StatusPill status={a.status} />
                  {a.needs_approval && <ApprovalPill />}
                </div>
                <p className="text-sm">{a.job}</p>
                <p className="font-mono text-xs text-muted">
                  Trigger: {a.trigger}
                  {a.tools.length > 0 && ` · leest ${a.tools.join(', ')}`}
                  {a.last_run_at && ` · laatst ${formatTime(a.last_run_at)}`}
                </p>
              </div>
              <AgentSwitch
                agentKey={a.key} name={a.name} enabled={a.enabled} locked={a.locked} lockReason={a.locked_reason} canManage={canManage}
                busy={busy === a.key} onToggle={(next) => void toggle(a, next)}
              />
            </li>
          ))}
          {data.agents.length === 0 && <li className="p-4 text-muted">Deze afdeling heeft nog geen agents.</li>}
        </ul>
      )}
    </section>
  )
}
