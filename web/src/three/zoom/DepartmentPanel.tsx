import { memo, useId, type ReactNode, type Ref } from 'react'
import type { AgentDot } from '../hq/state'
import { DEPARTMENTS, type DeptKey } from '../layout'

/** An AgentDot works as is; `job` adds the one-line description to the list. */
export type ExplorerAgent = AgentDot & { job?: string }

const STATUS: Record<AgentDot['status'], { label: string; text: string; dot: string }> = {
  running: { label: 'draait', text: 'text-ok', dot: 'bg-status-running' },
  ready: { label: 'workflow klaar', text: 'text-soft', dot: 'bg-status-ready' },
  needs_tool: { label: 'wacht op tool', text: 'text-warn', dot: 'bg-status-needs-tool' },
}
const OFF = { label: 'uitgeschakeld', text: 'text-muted', dot: 'border border-muted' }

type Props = {
  dept: DeptKey
  agents: ExplorerAgent[]
  /** approvals waiting in this department */
  pending?: number
  onClose: () => void
  /** plays the exit; the explorer removes the panel when the floors are shut */
  leaving?: boolean
  /** replaces the agent list; the heading and the way back stay */
  body?: (key: DeptKey) => ReactNode
  ref?: Ref<HTMLElement>
  className?: string
}

/** What is inside the opened department, as text. Fills its parent's width. */
export const DepartmentPanel = memo(function DepartmentPanel({
  dept, agents, pending = 0, onClose, leaving = false, body, ref, className = '',
}: Props) {
  const heading = useId()
  const { name, line } = DEPARTMENTS.find((d) => d.key === dept)!
  return (
    <section
      ref={ref}
      tabIndex={-1}
      inert={leaving}
      aria-labelledby={heading}
      data-leaving={leaving || undefined}
      className={`overflow-y-auto rounded-card data-quiet:outline-none! border border-line-strong bg-panel shadow-elev-3 transition-[opacity,transform] duration-[var(--bd-dur-panel)] ease-bd-out data-leaving:translate-x-3 data-leaving:opacity-0 data-leaving:duration-[var(--bd-dur-panel-exit)] data-leaving:ease-bd-in starting:translate-x-3 starting:opacity-0 ${className}`}
    >
      <div className="sticky top-0 z-10 border-b border-line bg-panel px-2">
        <button
          type="button"
          onClick={onClose}
          aria-keyshortcuts="Escape"
          className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm text-soft outline-offset-[-3px]! transition-colors duration-[var(--bd-dur-hover)] hover:text-text"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M13.5 8h-11m4.5-4.5L2.5 8 7 12.5" />
          </svg>
          Terug naar overzicht
        </button>
      </div>
      <div key={dept} className="p-5 transition-opacity duration-[var(--bd-dur-state)] starting:opacity-0">
        <h3 id={heading} className="bd-heading text-[length:var(--bd-fs-h2)]">{name}</h3>
        <p className="mt-2 text-sm leading-normal text-pretty text-soft">{line}</p>
        {pending > 0 && (
          <p className="mt-3 text-sm font-medium text-warn">
            {pending === 1 ? '1 actie wacht op goedkeuring' : `${pending} acties wachten op goedkeuring`}
          </p>
        )}
        <div className="mt-5">{body ? body(dept) : <AgentList agents={agents} />}</div>
      </div>
    </section>
  )
})

function AgentList({ agents }: { agents: ExplorerAgent[] }) {
  if (!agents.length) return <p className="border-t border-line pt-4 text-sm text-muted">Geen agents in deze afdeling.</p>
  return (
    <ul role="list" className="border-t border-line">
      {agents.map((agent) => {
        const status = agent.enabled ? STATUS[agent.status] : OFF
        return (
          <li key={agent.key} className="border-b border-line py-3 last:border-b-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className={`text-[0.9375rem] font-medium ${agent.enabled ? '' : 'text-muted'}`}>{agent.name}</span>
              <span className={`inline-flex items-center gap-1.5 text-[0.8125rem] ${status.text}`}>
                <span aria-hidden="true" className={`size-1.5 rounded-full ${status.dot}`} />
                {status.label}
                {agent.locked && (
                  <span className="ml-1 inline-flex items-center gap-1 text-muted">
                    <Lock />
                    vergrendeld
                  </span>
                )}
              </span>
            </div>
            {agent.job && <p className="mt-1 text-[0.8125rem] leading-normal text-pretty text-muted">{agent.job}</p>}
          </li>
        )
      })}
    </ul>
  )
}

export const Lock = () => (
  <svg aria-hidden="true" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.25">
    <path d="M2 5.5h8v5H2zM3.8 5.5V3.6a2.2 2.2 0 0 1 4.4 0v1.9" />
  </svg>
)
