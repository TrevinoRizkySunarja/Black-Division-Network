import type { AgentStatus, LockReason } from '../types'
import { Icon } from '../icons'
import { Tag } from '../ui'
import { DISCLAIMER, STATUS_LABEL, STATUS_TONE, lockLabel } from './labels'

export function StatusPill({ status }: { status: AgentStatus }) {
  return <Tag tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Tag>
}

export function ApprovalPill() {
  return <Tag tone="warn">goedkeuring nodig</Tag>
}

type SwitchProps = {
  agentKey: string
  name: string
  enabled: boolean
  locked: boolean
  lockReason?: LockReason | null
  canManage: boolean
  busy?: boolean
  onToggle: (next: boolean) => void
}

/** On/off for one agent. Without manage-agents it is text only; locked agents get a switch that cannot move. */
export function AgentSwitch({ agentKey, name, enabled, locked, lockReason, canManage, busy = false, onToggle }: SwitchProps) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-4 sm:flex-col sm:items-end">
      <div className="flex items-center gap-1">
        <span className={`min-w-6 text-right text-sm ${enabled ? 'text-text' : 'text-muted'}`}>{enabled ? 'aan' : 'uit'}</span>
        {canManage && (
          <button
            type="button" role="switch" aria-checked={enabled} aria-label={`${name} aan of uit`}
            disabled={locked || busy} onClick={() => onToggle(!enabled)} className="pt-switch -mr-1"
          >
            <span aria-hidden="true" />
          </button>
        )}
      </div>
      {locked && (
        <span className="flex items-center gap-1.5 text-[0.8125rem] whitespace-nowrap text-muted">
          <Icon name="lock" size={14} />
          <span>{lockLabel(agentKey, lockReason)}</span>
        </span>
      )}
    </div>
  )
}

/** The red-bordered paper banner. Always rendered on trading screens, and it stays in sight while scrolling. */
export function PaperBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div role="note" aria-label="Papier" className="pt-paper">
      <strong>PAPIER</strong>
      <span>{DISCLAIMER}</span>
      {!compact && <span className="hidden text-muted sm:inline">Nepgeld; shorts zijn gesimuleerd.</span>}
    </div>
  )
}
