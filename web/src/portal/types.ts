export type Paginated<T> = { data: T[]; total: number; current_page: number; last_page: number }
export type Ability = 'approve-actions' | 'manage-knowledge' | 'generate-reports' | 'manage-users' | 'manage-forms' | 'export-data'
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

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat('nl-NL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(new Date(iso))
