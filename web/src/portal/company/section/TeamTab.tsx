import { useState } from 'react'
import { Link } from 'react-router'
import { ROLES } from '../../../worlds/worlds'
import { useAuth } from '../../auth'
import { formatTime, type AgentSummary } from '../../types'
import { Notice } from '../../ui'
import { patchAgent } from '../labels'
import { AgentSwitch, ApprovalPill, StatusPill } from '../ui'
import { useSection } from './section'

/** The team of five in the order a job goes round, then the specialists; each with its switch or lock. */
export function TeamTab() {
  const { department, data, update } = useSection()
  const canManage = useAuth().can('manage-agents')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  async function toggle(agent: AgentSummary, enabled: boolean) {
    setBusy(agent.key)
    setError(null)
    const message = await patchAgent(agent.key, { enabled })
    if (message) setError(message)
    else update((d) => ({ ...d, agents: d.agents.map((a) => (a.key === agent.key ? { ...a, enabled } : a)) }))
    setBusy(null)
  }

  const paper = department === 'trading'
  const five = ROLES.flatMap(({ key: role }) => data.agents.filter((a) => a.role === role))
  const others = data.agents.filter((a) => !five.includes(a))
  const off = five.filter((a) => !a.enabled)
  const row = (a: AgentSummary) => (
    <AgentRow
      key={a.key} agent={a} canManage={canManage} busy={busy === a.key} inTeam={five.includes(a)} onToggle={(next) => void toggle(a, next)}
    />
  )

  return (
    <>
      {error && <Notice tone="danger">{error}</Notice>}
      {data.agents.length === 0 && <p className="pt-rows pt-empty">Deze afdeling heeft nog geen agents.</p>}
      {five.length > 0 && (
        <section aria-labelledby="team-title" className="wd-team">
          <header>
            <h2 id="team-title" className="text-xl font-semibold">Het team</h2>
            <p>
              {paper
                ? 'Dit team doet geen opdrachten: het werkt in de desk en het lab. De volgorde is overal gelijk: eerst weten, dan wegen, dan beslissen.'
                : 'Een opdracht gaat in deze volgorde door het team. De Reflector kan het werk één keer met redenen terugsturen naar de Maker. Daarna beslist een mens.'}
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
          <h2 id="others-title" className="mb-3 text-xl font-semibold">Specialisten</h2>
          <ul role="list" className="pt-rows">{others.map(row)}</ul>
        </section>
      )}
    </>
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
