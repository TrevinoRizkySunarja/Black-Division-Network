export type Paginated<T> = { data: T[]; total: number; current_page: number; last_page: number }
export type Ability = 'approve-actions' | 'manage-knowledge' | 'generate-reports' | 'manage-users' | 'manage-forms' | 'export-data' | 'manage-agents' | 'send-documents'
export type Role = 'viewer' | 'manager' | 'director' | 'owner'
export type User = { id: number; name: string; email: string; role: Role; abilities: Ability[] }

export type Action = {
  id: number
  type: 'chat_handoff' | 'email_reply' | 'kb_suggestion'
  status: 'pending' | 'approved' | 'rejected' | 'done'
  proposed_by: string
  reason: string | null
  created_at: string
  payload: {
    conversation_id?: number
    question?: string
    suggested_reply?: string
    contact_submission_id?: number
    to?: string
    subject?: string
    title?: string
    body?: string
    hint?: string
  }
}

export type ChatMessage = { id: number; role: 'visitor' | 'bot' | 'owner'; text: string; created_at: string }
export type Conversation = { id: number; status: string; visitor_name: string | null; visitor_email: string | null; message_count: number; created_at: string; messages?: ChatMessage[] }
export type FormStatus = 'new' | 'in_progress' | 'answered' | 'closed' | 'spam'
export type Assignee = { id: number; name: string }
export type FormItem = {
  id: number; form: 'contact' | 'handoff'; status: FormStatus; name: string; email: string; message: string
  created_at: string; updated_at: string; conversation_id: number | null; assigned_to: Assignee | null
  actions?: { id: number; type: string; status: string }[]
}
export type FormCounts = Record<FormStatus | 'mine' | 'unassigned', number>
export type Knowledge = { id: number; title: string; body: string; category: string; is_active: boolean }
export type AgentEvent = { id: number; agent: string; type: string; summary: string; created_at: string }
export type Report = { id: number; date: string; body: string }

// Company register (GET /api/company, /api/departments/{key}, /api/agents/{key}).
export type ToolStatus = 'connected' | 'internal' | 'not_connected'
export type AgentStatus = 'running' | 'ready' | 'needs_tool'
export type LockReason = 'veiligheid' | 'wettelijk'
export type KnowledgeKind = 'faq' | 'sop' | 'pricing' | 'brand_voice' | 'policy' | 'contract'
export type CompanyTool = { key: string; name: string; status: ToolStatus; note: string | null }
export type DepartmentSummary = {
  key: string; name: string; mission: string; total: number; enabled: number
  status: Record<AgentStatus, number>; pending_approvals: number
}
export type Company = {
  tools: CompanyTool[]
  claude: { agents_total: number; agents_enabled: number; agents_running: number }
  departments: DepartmentSummary[]
  knowledge: Record<KnowledgeKind, number>
}
export type AgentSummary = {
  key: string; slug: string; name: string; job: string; trigger: string; tools: string[]
  needs_approval: boolean; status: AgentStatus; enabled: boolean; locked: boolean; locked_reason: LockReason | null
  last_run_at: string | null
}
export type DepartmentDetail = { department: { key: string; name: string; mission: string }; agents: AgentSummary[] }
export type AgentDetail = {
  agent: AgentSummary & { department: string; workflow: string; workflow_edited_at: string | null }
  events: { id: number; type: string; summary: string; created_at: string }[]
}

// Paper trading desk (GET /api/trading). Money values are strings with 2 decimals; prices and sizes are strings.
type PositionBase = {
  id: number; pair: string; side: 'long' | 'short'; agent: string; size: string; entry_price: string
  stop_price: string; target_price: string | null; fees: string; open_reason: string; opened_at: string
}
export type OpenPosition = PositionBase & { mark_price: string; unrealised_pnl: string }
export type ClosedPosition = PositionBase & { exit_price: string; pnl: string; close_reason: string; closed_at: string }
export type Trading = {
  account: {
    currency: string; starting_equity: string; cash: string; equity: string
    pnl_today: string; pnl_total: string; halted_until: string | null
  }
  positions_open: OpenPosition[]
  positions_closed: ClosedPosition[]
  equity_curve: { at: string; equity: string }[]
  news: { state: 'quiet' | 'loud'; since: string | null; headlines: { title: string; url: string; at: string }[] } | null
  risk: { daily_loss_used: number; daily_loss_limit: number; exposure: number; exposure_cap: number } | null
  /** The lock fields are optional here: the contract leaves them out of this list, so the page falls back to the spec's locks. */
  agents: { key: string; name: string; enabled: boolean; locked?: boolean; locked_reason?: LockReason | null }[]
  disclaimer: string
  /** Time of the last known prices; stale when an open position has no price from the last 10 minutes. */
  marks_at?: string | null
  marks_stale?: boolean
}

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat('nl-NL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(new Date(iso))
