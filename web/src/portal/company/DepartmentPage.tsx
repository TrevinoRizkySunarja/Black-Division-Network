import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ROLES } from '../../worlds/worlds'
import { ApiError, apiFetch } from '../../lib/api'
import { useAuth } from '../auth'
import { formatTime, type AgentSummary, type DepartmentDetail } from '../types'
import { Crumbs, Loading, Notice, PageHeader } from '../ui'
import { accentStyle, patchAgent } from './labels'
import { AgentSwitch, ApprovalPill, PaperBanner, StatusPill } from './ui'
import '../worlds.css'

/** One department: the team of five in the order a job goes round, then the specialists; each with its switch or lock. */
export function DepartmentPage() {
  const { key = '' } = useParams()
  // Keyed by the route param: another department mounts fresh state instead of resetting it in an effect.
  return <DepartmentView key={key} departmentKey={key} />
}

function DepartmentView({ departmentKey: key }: { departmentKey: string }) {
  const { can } = useAuth()
  const canManage = can('manage-agents')
  const canRun = can('run-teams')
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

  const paper = key === 'trading'
  const five = data ? ROLES.flatMap(({ key: role }) => data.agents.filter((a) => a.role === role)) : []
  const others = data?.agents.filter((a) => !five.includes(a)) ?? []
  const off = five.filter((a) => !a.enabled)
  const row = (a: AgentSummary) => (
    <AgentRow
      key={a.key} agent={a} canManage={canManage} busy={busy === a.key} inTeam={five.includes(a)} onToggle={(next) => void toggle(a, next)}
    />
  )

  return (
    <section style={accentStyle(key)}>
      {paper && <PaperBanner />}
      <Crumbs trail={[{ to: '/portal/company', label: 'Bedrijf' }]} here={data?.department.name ?? key} />
      {data && (
        <PageHeader label={paper ? 'Eigen lab, niet te koop' : 'Afdeling'} title={data.department.name} sub={data.department.mission}>
          {paper ? (
            <div className="flex flex-wrap gap-2">
              <Link to="/portal/trading" className="p-button-ghost">Naar de desk</Link>
              <Link to="/portal/trading/lab" className="p-button-ghost">Naar het strategielab</Link>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {canRun && <Link to={`/portal/runs?afdeling=${key}&nieuw=${key}`} className="p-button">Nieuwe opdracht</Link>}
              <Link to={`/portal/runs?afdeling=${key}`} className="p-button-ghost">Alle opdrachten</Link>
            </div>
          )}
        </PageHeader>
      )}
      {loadError && <Notice tone="danger">{loadError}</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}
      {!data && !loadError && <Loading />}
      {data && data.agents.length === 0 && <p className="pt-rows pt-empty">Deze afdeling heeft nog geen agents.</p>}
      {five.length > 0 && (
        <section aria-labelledby="team-title" className="wd-team">
          <header>
            <h2 id="team-title" className="p-label">Het team</h2>
            <p>
              {paper
                ? 'Dit team doet geen opdrachten: het werkt in de desk en het lab. De volgorde is overal gelijk: eerst weten, dan wegen, dan beslissen.'
                : 'Een opdracht gaat in deze volgorde door het team. De Reflector kan het werk één keer met redenen terugsturen naar de Maker. Daarna beslis jij.'}
            </p>
            {off.length > 0 && !paper && (
              <p className="text-warn">{off.length === 1 ? `${off[0].name} staat uit` : `${off.map((a) => a.name).join(' en ')} staan uit`}. Zolang dat zo is, kan er geen opdracht starten.</p>
            )}
          </header>
          <ol role="list" className="wd-chain">{five.map(row)}</ol>
          {!paper && <p aria-hidden="true" className="wd-return"><span>één keer terug, met redenen</span></p>}
        </section>
      )}
      {others.length > 0 && (
        <section aria-labelledby="others-title">
          <h2 id="others-title" className="p-label mb-3">Specialisten</h2>
          <ul role="list" className="pt-rows">{others.map(row)}</ul>
        </section>
      )}
    </section>
  )
}

function AgentRow({ agent: a, canManage, busy, inTeam, onToggle }: { agent: AgentSummary; canManage: boolean; busy: boolean; inTeam: boolean; onToggle: (next: boolean) => void }) {
  return (
    <li aria-labelledby={`agent-${a.slug}`} data-off={!a.enabled || undefined} className={inTeam ? '' : 'flex flex-wrap items-start justify-between gap-x-6 gap-y-2 p-4'}>
      <div className="min-w-0 flex-[1_1_16rem]">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <Link id={`agent-${a.slug}`} to={`/portal/agents/${a.key}`} className="-my-2.5 min-w-11 py-2.5 font-display text-lg font-semibold underline-offset-4 hover:underline">{a.name}</Link>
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
      <AgentSwitch agentKey={a.key} name={a.name} enabled={a.enabled} locked={a.locked} lockReason={a.locked_reason} canManage={canManage} busy={busy} onToggle={onToggle} />
    </li>
  )
}
