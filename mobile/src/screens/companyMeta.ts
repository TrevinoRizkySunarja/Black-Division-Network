import type { Palette } from '../lib/theme'
import type { AgentStatus, LockReason, ToolStatus } from './types'
import type { Tone } from './ui'

export const AGENT_STATUS: Record<AgentStatus, string> = { running: 'draait', ready: 'workflow klaar', needs_tool: 'wacht op tool' }
export const AGENT_STATUSES: AgentStatus[] = ['running', 'ready', 'needs_tool']
/** Text tone and lamp colour of a status; the map and the lists use the same ones. */
export const STATUS_TONE: Record<AgentStatus, Tone> = { running: 'ok', ready: 'soft', needs_tool: 'warn' }
export const statusColor = (c: Palette): Record<AgentStatus, string> => ({ running: c.statusRunning, ready: c.statusReady, needs_tool: c.statusNeedsTool })

export const TOOL_STATUS: Record<ToolStatus, string> = { connected: 'gekoppeld', internal: 'eigen bouw', not_connected: 'niet gekoppeld' }

/** An agent only carries tool keys; these are the register's names (api/database/seeders/data/company.php). */
const TOOL_NAME: Record<string, string> = {
  inbox: 'Inbox',
  crm: 'CRM',
  calendar: 'Agenda',
  chat: 'Teamchat',
  payments: 'Betalingen',
  books: 'Boekhouding',
  files: 'Bestanden',
  calls: 'Telefonie',
}
export const toolName = (key: string) => TOOL_NAME[key] ?? key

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
