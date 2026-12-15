import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { apiFetch } from '../lib/api'
import { formatTime, type Conversation, type Paginated } from './types'

export function ConversationsPage() {
  const [list, setList] = useState<Conversation[] | null>(null)
  useEffect(() => {
    apiFetch<Paginated<Conversation>>('/api/conversations').then((r) => setList(r.data)).catch(() => setList([]))
  }, [])

  return (
    <section className="space-y-6">
      <header><p className="p-label">Klantcontact</p><h1 className="mt-1 text-3xl font-bold">Gesprekken</h1></header>
      <div className="overflow-x-auto rounded-[10px] border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-panel text-muted"><tr><th className="p-3">#</th><th className="p-3">Status</th><th className="p-3">Bezoeker</th><th className="p-3">Berichten</th><th className="p-3">Gestart</th></tr></thead>
          <tbody>
            {list?.map((c) => (
              <tr key={c.id} className="border-t border-line hover:bg-raised">
                <td className="p-3 font-mono"><Link className="text-signal hover:underline" to={`/portal/conversations/${c.id}`}>{c.id}</Link></td>
                <td className="p-3"><span className={c.status === 'handoff' ? 'text-warn' : 'text-muted'}>{c.status === 'handoff' ? 'overgedragen' : 'open'}</span></td>
                <td className="p-3">{c.visitor_name ?? <span className="text-muted">anoniem</span>}</td>
                <td className="p-3 font-mono">{c.message_count}</td>
                <td className="p-3 font-mono text-muted">{formatTime(c.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {list?.length === 0 && <p className="p-4 text-muted">Nog geen gesprekken.</p>}
      </div>
    </section>
  )
}

export function ConversationDetailPage() {
  const { id } = useParams()
  const [conversation, setConversation] = useState<Conversation | null>(null)
  useEffect(() => {
    apiFetch<{ data: Conversation }>(`/api/conversations/${id}`).then((r) => setConversation(r.data)).catch(() => setConversation(null))
  }, [id])

  if (!conversation) return <p className="text-muted">Laden…</p>
  return (
    <section className="max-w-2xl space-y-6">
      <header><p className="p-label">Gesprek #{conversation.id}</p><h1 className="mt-1 text-2xl font-bold">{conversation.visitor_name ?? 'Anonieme bezoeker'}</h1>{conversation.visitor_email && <p className="text-sm text-muted">{conversation.visitor_email}</p>}</header>
      <ol className="space-y-3">
        {conversation.messages?.map((m) => (
          <li key={m.id} className={`rounded-lg border p-3 ${m.role === 'visitor' ? 'border-line bg-panel' : m.role === 'owner' ? 'border-signal/40 bg-raised' : 'border-line bg-raised'}`}>
            <p className="p-label">{m.role === 'visitor' ? 'Bezoeker' : m.role === 'owner' ? 'Jij' : 'Agent'} · {formatTime(m.created_at)}</p>
            <p className="mt-1 whitespace-pre-wrap">{m.text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
