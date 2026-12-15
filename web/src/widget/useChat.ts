import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'

export type ChatRole = 'visitor' | 'bot' | 'owner'
export type ChatMessage = { id: string; role: ChatRole; text: string }
export type WidgetConfig = { business_name: string; greeting: string; primary_color: string; language: string }
type ChatResponse = { conversation_id: number; status: 'answered' | 'handoff'; reply: string; show_handoff_form: boolean }

const POLL_MS = 10_000
const SESSION_KEY = 'bd_session'

function sessionId(): string {
  let id = sessionStorage.getItem(SESSION_KEY)
  if (!id) {
    id = crypto.randomUUID()
    sessionStorage.setItem(SESSION_KEY, id)
  }
  return id
}

let localId = 0
const nextId = () => `local-${++localId}`

export function useChat(widgetKey: string) {
  const [config, setConfig] = useState<WidgetConfig | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [status, setStatus] = useState<'idle' | 'handoff'>('idle')
  const [showHandoffForm, setShowHandoffForm] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const conversationId = useRef<number | null>(null)
  const seenOwnerIds = useRef(new Set<number>())

  useEffect(() => {
    apiFetch<WidgetConfig>(`/api/widget/config?key=${encodeURIComponent(widgetKey)}`)
      .then((c) => {
        setConfig(c)
        setMessages([{ id: 'greeting', role: 'bot', text: c.greeting }])
      })
      .catch(() => setError('De chat is nu niet beschikbaar.'))
  }, [widgetKey])

  const send = useCallback(
    async (text: string) => {
      const message = text.trim()
      if (!message || sending) return
      setSending(true)
      setError(null)
      setMessages((m) => [...m, { id: nextId(), role: 'visitor', text: message }])
      try {
        const res = await apiFetch<ChatResponse>('/api/chat', { method: 'POST', json: { key: widgetKey, session_id: sessionId(), message } })
        conversationId.current = res.conversation_id
        setMessages((m) => [...m, { id: nextId(), role: 'bot', text: res.reply }])
        setStatus(res.status === 'handoff' ? 'handoff' : 'idle')
        setShowHandoffForm(res.show_handoff_form)
      } catch {
        setError('Versturen lukte niet. Probeer het zo nog eens.')
      } finally {
        setSending(false)
      }
    },
    [sending, widgetKey],
  )

  const submitHandoff = useCallback(
    async (name: string, email: string, consent: boolean) => {
      if (conversationId.current === null) return
      await apiFetch(`/api/chat/${conversationId.current}/contact`, {
        method: 'POST',
        json: { key: widgetKey, session_id: sessionId(), name, email, consent },
      })
      setShowHandoffForm(false)
    },
    [widgetKey],
  )

  // Poll for the owner's reply, only while a handoff is pending.
  useEffect(() => {
    if (status !== 'handoff') return
    const timer = setInterval(async () => {
      if (conversationId.current === null) return
      const query = new URLSearchParams({ key: widgetKey, session_id: sessionId() })
      try {
        const res = await apiFetch<{ data: { id: number; role: ChatRole; text: string }[] }>(
          `/api/chat/${conversationId.current}/messages?${query}`,
        )
        const fresh = res.data.filter((m) => m.role === 'owner' && !seenOwnerIds.current.has(m.id))
        if (fresh.length === 0) return
        fresh.forEach((m) => seenOwnerIds.current.add(m.id))
        setMessages((all) => [...all, ...fresh.map((m) => ({ id: `owner-${m.id}`, role: m.role, text: m.text }))])
        setStatus('idle')
      } catch {
        // try again on the next tick
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [status, widgetKey])

  return { config, messages, status, showHandoffForm, sending, error, send, submitHandoff }
}
