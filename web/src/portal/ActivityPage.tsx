import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { formatTime, type AgentEvent, type Paginated } from './types'

const agentColor: Record<string, string> = { tracker: 'text-[#60A5FA]', predictor: 'text-[#A78BFA]', commander: 'text-signal', owner: 'text-ok', api: 'text-muted' }

export function ActivityPage() {
  const [events, setEvents] = useState<AgentEvent[]>([])
  useEffect(() => {
    const load = () => apiFetch<Paginated<AgentEvent>>('/api/events').then((r) => setEvents(r.data)).catch(() => undefined)
    void load()
    const timer = setInterval(load, 15_000)
    return () => clearInterval(timer)
  }, [])

  return (
    <section className="space-y-6">
      <header><p className="p-label">Live</p><h1 className="mt-1 text-3xl font-bold">Agent-activiteit</h1></header>
      <ol className="divide-y divide-line rounded-[10px] border border-line">
        {events.map((e) => (
          <li key={e.id} className="grid grid-cols-[110px_1fr] gap-3 p-3 text-sm md:grid-cols-[150px_120px_1fr]">
            <span className="font-mono text-xs text-muted">{formatTime(e.created_at)}</span>
            <span className={`font-mono text-xs ${agentColor[e.agent] ?? 'text-muted'}`}>{e.agent}</span>
            <span className="col-span-2 md:col-span-1">{e.summary} <span className="font-mono text-xs text-muted">{e.type}</span></span>
          </li>
        ))}
        {events.length === 0 && <li className="p-4 text-muted">Nog geen activiteit.</li>}
      </ol>
    </section>
  )
}
