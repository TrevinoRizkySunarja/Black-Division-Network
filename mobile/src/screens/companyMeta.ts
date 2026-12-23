import type { AgentStatus, LockReason, ToolStatus } from './types'

export const AGENT_STATUS: Record<AgentStatus, string> = { running: 'draait', ready: 'workflow klaar', needs_tool: 'wacht op tool' }
export const AGENT_STATUSES: AgentStatus[] = ['running', 'ready', 'needs_tool']

export const TOOL_STATUS: Record<ToolStatus, string> = { connected: 'gekoppeld', internal: 'eigen bouw', not_connected: 'niet gekoppeld' }

// Same Dutch names as the portal's knowledge page, plus contracts.
export const KNOWLEDGE: [string, string][] = [
  ['faq', 'FAQ'],
  ['pricing', 'Prijzen'],
  ['policy', 'Beleid'],
  ['sop', 'Werkwijze'],
  ['brand_voice', 'Toon'],
  ['contract', 'Contracten'],
]

/** Why a locked agent stays on, as the API says it (spec decision 5): "vergrendeld: veiligheid" or "vergrendeld: wettelijk". */
export const lockLabel = (reason: LockReason | null) => (reason ? `vergrendeld: ${reason}` : 'vergrendeld')
