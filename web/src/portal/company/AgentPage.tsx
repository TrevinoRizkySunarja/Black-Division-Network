import { useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { ApiError, apiFetch } from '../../lib/api'
import { useAuth } from '../auth'
import { Markdown } from '../Markdown'
import { formatTime, type AgentDetail } from '../types'
import { Crumbs, Loading, Notice, PageHeader } from '../ui'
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
      .catch((err) => !cancelled && setLoadError(err instanceof ApiError && err.status === 404 ? 'Agent niet gevonden.' : err instanceof ApiError && err.status === 403 ? 'Deze agent hoort bij een afdeling waar je geen toegang hebt.' : 'Laden lukte niet.'))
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
    <section>
      <Crumbs
        trail={[{ to: '/portal/company', label: 'Bedrijf' }, ...(agent ? [{ to: `/portal/company/${department}`, label: DEPARTMENT_NAME[department] ?? department }] : [])]}
        here={agent?.name}
      />
      {agent && (
        <PageHeader label="Agent" title={agent.name} sub={agent.job}>
          <AgentSwitch
            agentKey={agent.key} name={agent.name} enabled={agent.enabled} locked={agent.locked} lockReason={agent.locked_reason} canManage={canManage}
            busy={busy} onToggle={(enabled) => void save({ enabled })}
          />
        </PageHeader>
      )}

      {department === 'trading' && <PaperBanner compact />}
      {loadError && <Notice tone="danger">{loadError}</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}
      {!data && !loadError && <Loading />}

      {agent && data && (
        <>
          <dl className="pt-cells grid-cols-2 lg:grid-cols-4">
            <Fact label="Status"><StatusPill status={agent.status} /></Fact>
            <Fact label="Trigger"><span className="text-[0.9375rem]">{agent.trigger}</span></Fact>
            <Fact label="Leest"><span className="text-[0.9375rem] break-words">{agent.tools.length > 0 ? agent.tools.join(', ') : 'niets extra'}</span></Fact>
            <Fact label="Goedkeuring">{agent.needs_approval ? <ApprovalPill /> : <span className="text-[0.9375rem] text-soft">niet nodig</span>}</Fact>
          </dl>
          {agent.last_run_at && <p className="-mt-2 text-[0.8125rem] text-muted">Laatst actief: {formatTime(agent.last_run_at)}</p>}

          {costBlocked && (
            <p role="note" aria-label="Kostenbevinding" className="pt-notice" data-tone="warn">
              <span className="font-semibold text-warn">Bevinding: kosten te hoog voor scalpen.</span>{' '}
              De verwachte beweging is kleiner dan drie keer de kosten (2× fee + spread), dus deze agent slaat trades over.
            </p>
          )}

          <section aria-label="Workflow" className="p-card pt-key grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h2 className="p-label">Workflow</h2>
                <span data-testid="workflow-edited" className="text-[0.8125rem] text-muted">
                  {agent.workflow_edited_at ? `aangepast ${formatTime(agent.workflow_edited_at)}` : 'standaardtekst'}
                </span>
              </div>
              {canManage && draft === null && (
                <button type="button" className="p-button-ghost" onClick={() => setDraft(agent.workflow)}>Workflow bewerken</button>
              )}
            </div>
            {draft === null ? (
              <Markdown source={agent.workflow} />
            ) : (
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  void save({ workflow: draft })
                }}
              >
                <textarea
                  aria-label="Workflow" className="p-input min-h-96 font-mono text-sm! leading-relaxed" value={draft}
                  maxLength={WORKFLOW_MAX} onChange={(e) => setDraft(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" className="p-button" disabled={busy}>Opslaan</button>
                  <button type="button" className="p-button-ghost" onClick={() => setDraft(null)}>Annuleer</button>
                  <span className="pt-meta ml-auto">{draft.length} / {WORKFLOW_MAX}</span>
                </div>
                <p className="text-[0.8125rem] text-muted">Kopjes: Doel, Wanneer, Leest, Stappen, Grenzen, Output, Goedkeuring.</p>
              </form>
            )}
          </section>

          <section aria-label="Recente activiteit">
            <h2 className="p-label mb-3">Recente activiteit</h2>
            <ol className="pt-rows pt-log">
              {data.events.map((e) => (
                <li key={e.id}>
                  <time dateTime={e.created_at}>{formatTime(e.created_at)}</time>
                  <span className="min-w-0 break-words">{e.summary} <span className="pt-meta">{e.type}</span></span>
                </li>
              ))}
              {data.events.length === 0 && <li className="text-muted">Nog geen activiteit.</li>}
            </ol>
          </section>
        </>
      )}
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="pt-cap mb-1">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}
