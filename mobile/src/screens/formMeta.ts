export type FormStatus = 'new' | 'in_progress' | 'answered' | 'closed' | 'spam'
export type Form = {
  id: number
  form: 'contact' | 'handoff'
  status: FormStatus
  name: string
  email: string
  message: string
  created_at: string
  updated_at: string
  conversation_id: number | null
  assigned_to: { id: number; name: string } | null
  actions?: { id: number; type: string; status: string }[]
}
export const statusLabel: Record<FormStatus, string> = { new: 'Nieuw', in_progress: 'Bezig', answered: 'Beantwoord', closed: 'Gesloten', spam: 'Spam' }
export const formLabel = { contact: 'Contact', handoff: 'Chat' } as const
