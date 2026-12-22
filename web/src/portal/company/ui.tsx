import type { AgentStatus, LockReason } from '../types'
import { DISCLAIMER, STATUS_LABEL, STATUS_STYLE, lockLabel } from './labels'

export function StatusPill({ status }: { status: AgentStatus }) {
  return <span className={`rounded-full border px-2 py-0.5 font-mono text-xs ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>
}

export function ApprovalPill() {
  return <span className="rounded-full border border-warn/50 px-2 py-0.5 font-mono text-xs text-warn">goedkeuring nodig</span>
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

/** On/off for one agent. Without manage-agents it is text only; locked agents get a greyed-out switch. */
export function AgentSwitch({ agentKey, name, enabled, locked, lockReason, canManage, busy = false, onToggle }: SwitchProps) {
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {canManage && (
          <button
            type="button" role="switch" aria-checked={enabled} aria-label={`${name} aan of uit`}
            disabled={locked || busy} onClick={() => onToggle(!enabled)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-40 ${enabled ? 'border-signal bg-signal/20' : 'border-line bg-raised'}`}
          >
            <span aria-hidden className={`inline-block size-4 rounded-full transition-transform ${enabled ? 'translate-x-6 bg-signal' : 'translate-x-1 bg-muted'}`} />
          </button>
        )}
        <span className={`font-mono text-xs ${enabled ? 'text-text' : 'text-muted'}`}>{enabled ? 'aan' : 'uit'}</span>
      </div>
      {locked && <span className="font-mono text-[11px] text-muted">{lockLabel(agentKey, lockReason)}</span>}
    </div>
  )
}

/** The red-bordered paper banner. Always rendered on trading screens, independent of the API response. */
export function PaperBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div role="note" aria-label="Papier" className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[10px] border-2 border-danger bg-danger/10 ${compact ? 'px-3 py-2' : 'px-4 py-3'}`}>
      <span className={`font-mono font-semibold tracking-[0.3em] text-danger ${compact ? 'text-sm' : 'text-xl'}`}>PAPIER</span>
      <span className="text-sm">{DISCLAIMER}</span>
      {!compact && <span className="text-xs text-muted">Nepgeld; shorts zijn gesimuleerd.</span>}
    </div>
  )
}
