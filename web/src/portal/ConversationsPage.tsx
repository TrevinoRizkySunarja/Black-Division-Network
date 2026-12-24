import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { apiFetch } from '../lib/api'
import { formatTime, type Conversation, type Paginated } from './types'
import { Crumbs, Loading, PageHeader, Tag } from './ui'

export function ConversationsPage() {
  const [list, setList] = useState<Conversation[] | null>(null)
  useEffect(() => {
    apiFetch<Paginated<Conversation>>('/api/conversations').then((r) => setList(r.data)).catch(() => setList([]))
  }, [])

  return (
    <section>
      <PageHeader label="Klantcontact" title="Gesprekken" sub="Elke chat op de website, met wat de agent antwoordde." />
      {list === null && <Loading />}
      {list?.length === 0 && <p className="pt-rows pt-empty">Nog geen gesprekken.</p>}
      {list && list.length > 0 && (
        <div className="pt-rows">
          <table role="table" className="pt-table">
            <thead role="rowgroup"><tr role="row"><th role="columnheader">#</th><th role="columnheader">Bezoeker</th><th role="columnheader">Status</th><th role="columnheader" className="right">Berichten</th><th role="columnheader" className="right">Gestart</th></tr></thead>
            <tbody role="rowgroup">
              {list.map((c) => (
                <tr key={c.id} role="row" className="pt-go">
                  <td role="cell" data-label="Nummer" className="num"><Link className="pt-stretch text-signal" aria-label={`Gesprek ${c.id} openen`} to={`/portal/conversations/${c.id}`}>{c.id}</Link></td>
                  <td role="cell" data-label="Bezoeker">{c.visitor_name ?? <span className="text-muted">anoniem</span>}</td>
                  <td role="cell" data-label="Status"><Tag tone={c.status === 'handoff' ? 'warn' : 'soft'}>{c.status === 'handoff' ? 'overgedragen' : 'open'}</Tag></td>
                  <td role="cell" data-label="Berichten" className="num right">{c.message_count}</td>
                  <td role="cell" data-label="Gestart" className="num right text-muted">{formatTime(c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

const WHO = { visitor: 'Bezoeker', owner: 'Jij', bot: 'Agent' } as const

export function ConversationDetailPage() {
  const { id } = useParams()
  const [conversation, setConversation] = useState<Conversation | null>(null)
  useEffect(() => {
    apiFetch<{ data: Conversation }>(`/api/conversations/${id}`).then((r) => setConversation(r.data)).catch(() => setConversation(null))
  }, [id])

  const trail = <Crumbs trail={[{ to: '/portal/conversations', label: 'Gesprekken' }]} here={`#${id}`} />
  if (!conversation) return <section>{trail}<Loading /></section>
  return (
    <section className="max-w-3xl">
      {trail}
      <PageHeader label={`Gesprek #${conversation.id}`} title={conversation.visitor_name ?? 'Anonieme bezoeker'} sub={conversation.visitor_email} />
      <ol className="grid gap-3">
        {conversation.messages?.map((m) => (
          <li
            key={m.id}
            className={`max-w-[88%] rounded-card border px-4 py-3 ${m.role === 'visitor' ? 'justify-self-start border-line bg-panel' : m.role === 'owner' ? 'justify-self-end border-signal-line bg-signal-dim' : 'justify-self-end border-line-strong bg-raised'}`}
          >
            <p className="flex flex-wrap items-baseline justify-between gap-x-6 text-[0.8125rem] text-soft">{WHO[m.role]} <time dateTime={m.created_at} className="pt-meta">{formatTime(m.created_at)}</time></p>
            <p className="mt-1 break-words whitespace-pre-wrap">{m.text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
