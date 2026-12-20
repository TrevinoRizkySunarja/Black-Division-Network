import { reasonLabel } from './reasons'
import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Ring } from './charts/Ring'
import { StackedColumns, type DayStat } from './charts/StackedColumns'

type StatAction = { id: number; type: string; reason: string | null; created_at: string; decided_at: string | null }
export type Stats = {
  generated_at: string
  today: { chats: number; answered: number; handed_off: number; contact_forms: number; pending_actions: number; pending_older_than_24h: number }
  rates: { auto_answer: number | null; approved_within_1h: number | null; handoffs_resolved: number | null }
  daily: DayStat[]
  actions: { pending: StatAction[]; done: StatAction[]; rejected: StatAction[] }
  top_unanswered: { question: string; count: number }[]
}

const POLL_MS = 30_000

const TYPE_LABEL: Record<string, string> = {
  chat_handoff: 'Chat overgedragen',
  email_reply: 'E-mailantwoord',
  kb_suggestion: 'Nieuwe FAQ voorgesteld',
}

const rtf = new Intl.RelativeTimeFormat('nl-NL', { numeric: 'auto' })
function relativeTime(iso: string, now = Date.now()) {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000)
  if (Math.abs(minutes) < 60) return rtf.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return rtf.format(hours, 'hour')
  return rtf.format(Math.round(hours / 24), 'day')
}

export function HubPage() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    try {
      setStats(await apiFetch<Stats>('/api/stats'))
      setError(false)
    } catch {
      setError(true)
    }
  }, [])

  useEffect(() => {
    let inFlight = false
    const refresh = async () => {
      if (inFlight || document.visibilityState !== 'visible') return
      inFlight = true
      try {
        await load()
      } finally {
        inFlight = false
      }
    }
    void refresh()
    const timer = setInterval(() => void refresh(), POLL_MS)
    // Coming back to the tab shows fresh numbers right away instead of up to 30 s old ones.
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [load])

  return (
    <section className="space-y-6">
      <header>
        <p className="p-label">Overzicht</p>
        <h1 className="mt-1 text-3xl font-bold">Hub</h1>
        <p className="mt-1 text-sm text-muted">Hoe de agents er nu voor staan. Ververst elke 30 seconden.</p>
      </header>
      {error && <p role="alert" className="text-danger">Laden lukte niet.</p>}
      {!stats && !error && <p className="text-muted">Laden…</p>}
      {stats && <Board stats={stats} />}
    </section>
  )
}

function Board({ stats }: { stats: Stats }) {
  const { today, rates } = stats
  const tiles: { key: keyof Stats['today']; label: string; note?: string }[] = [
    { key: 'chats', label: 'Gesprekken' },
    { key: 'answered', label: 'Beantwoord' },
    { key: 'handed_off', label: 'Overgedragen' },
    { key: 'contact_forms', label: 'Formulieren' },
    { key: 'pending_actions', label: 'Wacht op akkoord', note: `${today.pending_older_than_24h} ouder dan 24 uur` },
  ]
  return (
    <>
      <div>
        <h2 className="p-label mb-2">Vandaag</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {tiles.map((t) => (
            <div key={t.key} data-testid={`kpi-${t.key}`} className="p-card !p-4">
              <p className="text-xs text-muted">{t.label}</p>
              <p className="mt-1 font-mono text-3xl font-semibold">{today[t.key]}</p>
              {t.note && (
                <p className={`mt-1 text-xs ${today.pending_older_than_24h > 0 ? 'text-warn' : 'text-muted'}`}>{t.note}</p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="p-card">
        <h2 className="p-label mb-3">Afgelopen 7 dagen</h2>
        <div className="grid grid-cols-3 gap-4">
          <RingTile label="Automatisch beantwoord" value={rates.auto_answer} />
          <RingTile label="Binnen 1 uur goedgekeurd" value={rates.approved_within_1h} />
          <RingTile label="Afgehandelde overdrachten" value={rates.handoffs_resolved} />
        </div>
      </div>

      <div className="p-card">
        <h2 className="p-label mb-3">Gesprekken per dag</h2>
        <StackedColumns days={stats.daily} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Column title="Wacht" items={stats.actions.pending} />
        <Column title="Gedaan" items={stats.actions.done} />
        <Column title="Afgewezen" items={stats.actions.rejected} />
      </div>

      <div className="p-card">
        <h2 className="p-label mb-3">Top onbeantwoorde vragen</h2>
        {stats.top_unanswered.length === 0 ? (
          <p className="text-sm text-muted">Geen onbeantwoorde vragen. Mooi.</p>
        ) : (
          <ol className="space-y-2">
            {stats.top_unanswered.map((q, i) => (
              <li key={`${q.question}-${q.count}-${i}`} className="flex items-baseline justify-between gap-4 text-sm">
                <span>{q.question}</span>
                <span className="font-mono text-muted">{q.count}×</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  )
}

function RingTile({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="text-center">
      <Ring label={label} value={value} />
      <p aria-hidden="true" className="mt-2 text-xs text-muted">{label}</p>
    </div>
  )
}

function Column({ title, items }: { title: string; items: StatAction[] }) {
  return (
    <section aria-label={title} className="rounded-[10px] border border-line bg-panel p-3">
      <h3 className="p-label mb-3">{title} <span className="font-mono">({items.length})</span></h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Niets in deze kolom.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((a) => (
            <li key={a.id} className="rounded-md border border-line bg-raised p-3 text-sm">
              <p className="font-medium">{TYPE_LABEL[a.type] ?? a.type}</p>
              {a.reason && <p className="mt-0.5 text-muted">{reasonLabel(a.reason)}</p>}
              <p className="mt-1 font-mono text-[11px] text-muted">{relativeTime(a.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
