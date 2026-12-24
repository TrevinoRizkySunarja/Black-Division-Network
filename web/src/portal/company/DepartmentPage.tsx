import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError, apiFetch } from '../../lib/api'
import { useAuth } from '../auth'
import { formatTime, type AgentSummary, type DepartmentDetail } from '../types'
import { Crumbs, Loading, Notice, PageHeader } from '../ui'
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
    <section>
      <Crumbs trail={[{ to: '/portal/company', label: 'Bedrijf' }]} here={data?.department.name ?? key} />
      {data && <PageHeader label="Afdeling" title={data.department.name} sub={data.department.mission} />}
      {key === 'trading' && <PaperBanner compact />}
      {loadError && <Notice tone="danger">{loadError}</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}
      {!data && !loadError && <Loading />}
      {data && (
        <ul className="pt-rows">
          {data.agents.map((a) => (
            <li key={a.key} aria-labelledby={`agent-${a.slug}`} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 p-4">
              <div className="min-w-0 flex-[1_1_16rem]">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <Link id={`agent-${a.slug}`} to={`/portal/agents/${a.key}`} className="-my-2.5 min-w-11 py-2.5 text-lg font-semibold underline-offset-4 hover:underline">{a.name}</Link>
                  <StatusPill status={a.status} />
                  {a.needs_approval && <ApprovalPill />}
                </div>
                <p className="mt-1 text-[0.9375rem] text-pretty text-soft">{a.job}</p>
                <p className="mt-1.5 text-[0.8125rem] text-muted">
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
          {data.agents.length === 0 && <li className="pt-empty">Deze afdeling heeft nog geen agents.</li>}
        </ul>
      )}
    </section>
  )
}
