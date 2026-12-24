export type Action = {
  id: number
  type: 'chat_handoff' | 'email_reply' | 'kb_suggestion'
  status: string
  proposed_by: string
  reason: string | null
  created_at: string
  payload: { question?: string; suggested_reply?: string; title?: string; body?: string; hint?: string; subject?: string; to?: string }
}
export type Paginated<T> = { data: T[]; total: number }
export type Report = { id: number; date: string; body: string }
export type AgentEvent = { id: number; agent: string; type: string; summary: string; created_at: string }

// Company register (GET /api/company, /api/departments/{key}, /api/agents/{key}).
export type ToolStatus = 'connected' | 'internal' | 'not_connected'
export type AgentStatus = 'running' | 'ready' | 'needs_tool'
export type LockReason = 'veiligheid' | 'wettelijk'
export type CompanyTool = { key: string; name: string; status: ToolStatus; note: string | null }
export type DepartmentSummary = {
  key: string
  name: string
  mission: string
  total: number
  enabled: number
  status: Record<AgentStatus, number>
  pending_approvals: number
}
export type Company = {
  tools: CompanyTool[]
  claude: { agents_total: number; agents_enabled: number; agents_running: number }
  departments: DepartmentSummary[]
  knowledge: Record<string, number>
}
export type AgentSummary = {
  key: string
  slug: string
  name: string
  job: string
  trigger: string
  tools: string[]
  needs_approval: boolean
  status: AgentStatus
  enabled: boolean
  /** Locked agents cannot be switched off (spec decision 5). */
  locked: boolean
  locked_reason: LockReason | null
  last_run_at: string | null
}
export type DepartmentDetail = { department: { key: string; name: string; mission: string }; agents: AgentSummary[] }
export type AgentDetail = {
  agent: AgentSummary & { department: string; workflow: string; workflow_edited_at: string | null }
  events: { id: number; type: string; summary: string; created_at: string }[]
}

// Paper trading desk (GET /api/trading). Money, prices and sizes arrive as decimal strings.
export type OpenPosition = {
  id: number
  pair: string
  side: 'long' | 'short'
  agent: string
  size: string
  entry_price: string
  stop_price: string
  target_price: string | null
  mark_price: string
  unrealised_pnl: string
  fees: string
  open_reason: string
  opened_at: string
}
export type ClosedPosition = Omit<OpenPosition, 'mark_price' | 'unrealised_pnl'> & {
  exit_price: string
  pnl: string
  close_reason: string
  closed_at: string
}
export type Trading = {
  account: { currency: string; starting_equity: string; cash: string; equity: string; pnl_today: string; pnl_total: string; halted_until: string | null }
  positions_open: OpenPosition[]
  positions_closed: ClosedPosition[]
  equity_curve: { at: string; equity: string }[]
  news: { state: 'quiet' | 'loud'; since: string | null; headlines: { title: string; url: string; at: string }[] } | null
  risk: { daily_loss_used: number; daily_loss_limit: number; exposure: number; exposure_cap: number } | null
  agents: { key: string; name: string; enabled: boolean }[]
  disclaimer: string
  /** Time of the last live price; null when there never was one. Older servers send neither field. */
  marks_at?: string | null
  /** True: a price is an old quote or the entry price, so equity and open results are not current. */
  marks_stale?: boolean
}
