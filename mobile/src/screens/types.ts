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
