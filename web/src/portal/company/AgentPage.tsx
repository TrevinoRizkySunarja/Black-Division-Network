import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError, apiFetch } from '../../lib/api'
import { useAuth } from '../auth'
import { Markdown } from '../Markdown'
import { formatTime, type AgentDetail } from '../types'
import { DEPARTMENT_NAME, patchAgent } from './labels'
import { AgentSwitch, ApprovalPill, PaperBanner, StatusPill } from './ui'

const WORKFLOW_MAX = 5000

/** One agent: what it does, its written workflow (editable for manage-agents) and its last events. */
export function AgentPage() {
  const { key = '' } = useParams()
  // Keyed by the route param: another agent mounts fresh state (and drops an open draft).
  return <AgentView key={key} agentKey={key} />
}

function AgentView({ agentKey: key }: { agentKey: string }) {
  const canManage = useAuth().can('manage-agents')
  const [data, setData] = useState<AgentDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    apiFetch<AgentDetail>(`/api/agents/${encodeURIComponent(key)}`)
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setLoadError(err instanceof ApiError && err.status === 404 ? 'Agent niet gevonden.' : 'Laden lukte niet.'))
    return () => { cancelled = true }
  }, [key])

  async function save(json: { enabled: boolean } | { workflow: string }) {
    if (!data) return
    setBusy(true)
    setError(null)
    const message = await patchAgent(data.agent.key, json)
    if (message) setError(message)
    else {
      // The API stamps workflow_edited_at only when the text changed; mirror that until the next load.
      const edited = 'workflow' in json && json.workflow !== data.agent.workflow ? { workflow_edited_at: new Date().toISOString() } : {}
      setData((d) => d && { ...d, agent: { ...d.agent, ...json, ...edited } })
      if ('workflow' in json) setDraft(null)
    }
    setBusy(false)
  }

  const agent = data?.agent
  const department = agent?.department ?? ''
  const costBlocked = data?.events.some((e) => e.type === 'trading.scalper_blocked') ?? false

  return (
    <section className="space-y-6">
      <header>
        <nav aria-label="Kruimelpad" className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">
          <Link to="/portal/company" className="hover:text-signal">Bedrijf</Link>
          {agent && (
            <>
              {' '}<span aria-hidden>/</span>{' '}
              <Link to={`/portal/company/${department}`} className="hover:text-signal">{DEPARTMENT_NAME[department] ?? department}</Link>
            </>
          )}
        </nav>
        {agent && (
          <div className="mt-1 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold">{agent.name}</h1>
              <p className="mt-1 text-sm">{agent.job}</p>
            </div>
            <AgentSwitch
              agentKey={agent.key} name={agent.name} enabled={agent.enabled} locked={agent.locked} lockReason={agent.locked_reason} canManage={canManage}
              busy={busy} onToggle={(enabled) => void save({ enabled })}
            />
          </div>
        )}
      </header>

      {department === 'trading' && <PaperBanner compact />}
      {loadError && <p role="alert" className="text-danger">{loadError}</p>}
      {error && <p role="alert" className="rounded-md border border-danger/50 px-3 py-2 text-sm text-danger">{error}</p>}
      {!data && !loadError && <p className="text-muted">Laden…</p>}

      {agent && data && (
        <>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Fact label="Status"><StatusPill status={agent.status} /></Fact>
            <Fact label="Trigger"><span className="text-sm">{agent.trigger}</span></Fact>
            <Fact label="Leest"><span className="font-mono text-xs">{agent.tools.length > 0 ? agent.tools.join(', ') : 'niets extra'}</span></Fact>
            <Fact label="Goedkeuring">{agent.needs_approval ? <ApprovalPill /> : <span className="text-sm text-muted">niet nodig</span>}</Fact>
          </dl>
          {agent.last_run_at && <p className="font-mono text-xs text-muted">Laatst actief: {formatTime(agent.last_run_at)}</p>}

          {costBlocked && (
            <p role="note" aria-label="Kostenbevinding" className="rounded-md border border-warn/50 bg-warn/10 px-3 py-2 text-sm">
              <span className="font-semibold text-warn">Bevinding: kosten te hoog voor scalpen.</span>{' '}
              De verwachte beweging is kleiner dan drie keer de kosten (2× fee + spread), dus deze agent slaat trades over.
            </p>
          )}

          <section aria-label="Workflow" className="p-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h2 className="p-label">Workflow</h2>
                <span data-testid="workflow-edited" className="font-mono text-[11px] text-muted">
                  {agent.workflow_edited_at ? `aangepast ${formatTime(agent.workflow_edited_at)}` : 'standaardtekst'}
                </span>
              </div>
              {canManage && draft === null && (
                <button type="button" className="p-button-ghost h-8 text-xs" onClick={() => setDraft(agent.workflow)}>Workflow bewerken</button>
              )}
            </div>
            {draft === null ? (
              <Markdown source={agent.workflow} />
            ) : (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void save({ workflow: draft })
                }}
              >
                <textarea
                  aria-label="Workflow" className="p-input min-h-80 font-mono text-xs leading-relaxed" value={draft}
                  maxLength={WORKFLOW_MAX} onChange={(e) => setDraft(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" className="p-button" disabled={busy}>Opslaan</button>
                  <button type="button" className="p-button-ghost" onClick={() => setDraft(null)}>Annuleer</button>
                  <span className="ml-auto font-mono text-xs text-muted">{draft.length} / {WORKFLOW_MAX}</span>
                </div>
                <p className="text-xs text-muted">Kopjes: Doel, Wanneer, Leest, Stappen, Grenzen, Output, Goedkeuring.</p>
              </form>
            )}
          </section>

          <section aria-label="Recente activiteit" className="space-y-2">
            <h2 className="p-label">Recente activiteit</h2>
            <ol className="divide-y divide-line rounded-[10px] border border-line">
              {data.events.map((e) => (
                <li key={e.id} className="grid grid-cols-[110px_1fr] gap-3 p-3 text-sm md:grid-cols-[150px_1fr]">
                  <span className="font-mono text-xs text-muted">{formatTime(e.created_at)}</span>
                  <span>{e.summary} <span className="font-mono text-xs text-muted">{e.type}</span></span>
                </li>
              ))}
              {data.events.length === 0 && <li className="p-4 text-sm text-muted">Nog geen activiteit.</li>}
            </ol>
          </section>
        </>
      )}
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-line bg-panel px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}
