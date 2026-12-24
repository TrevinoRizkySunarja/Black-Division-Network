import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { formatTime, type AgentEvent, type Paginated } from './types'
import { PageHeader } from './ui'

export function ActivityPage() {
  const [events, setEvents] = useState<AgentEvent[]>([])
  useEffect(() => {
    const load = () => apiFetch<Paginated<AgentEvent>>('/api/events').then((r) => setEvents(r.data)).catch(() => undefined)
    void load()
    const timer = setInterval(load, 15_000)
    return () => clearInterval(timer)
  }, [])

  return (
    <section>
      <PageHeader label="Live" title="Agent-activiteit" sub="Alles wat de agents en jij deden, nieuwste eerst. Ververst elke 15 seconden." />
      <ol className="pt-rows pt-log">
        {events.map((e) => (
          <li key={e.id}>
            <time dateTime={e.created_at}>{formatTime(e.created_at)}</time>
            <div className="min-w-0">
              <p className="break-words">{e.summary}</p>
              <p className="pt-meta mt-1 break-words"><span className={e.agent === 'owner' ? 'text-text' : 'text-soft'}>{e.agent}</span> · {e.type}</p>
            </div>
          </li>
        ))}
        {events.length === 0 && <li className="text-muted">Nog geen activiteit.</li>}
      </ol>
    </section>
  )
}
