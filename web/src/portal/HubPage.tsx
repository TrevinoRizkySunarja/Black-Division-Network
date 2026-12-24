import { reasonLabel } from './reasons'
import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Ring } from './charts/Ring'
import { StackedColumns, type DayStat } from './charts/StackedColumns'
import { Ticker } from './Ticker'
import { LiveState, Loading, Notice, PageHeader } from './ui'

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
  const [at, setAt] = useState<Date | null>(null)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    try {
      setStats(await apiFetch<Stats>('/api/stats'))
      setAt(new Date())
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
    <section>
      <PageHeader label="Overzicht" title="Hub" sub="Hoe de agents er nu voor staan. Ververst elke 30 seconden.">
        <LiveState at={at} stale={error} />
      </PageHeader>
      {error && <Notice tone="danger">Laden lukte niet.</Notice>}
      {!stats && !error && <Loading rows={3} tall />}
      {stats && <Board stats={stats} />}
    </section>
  )
}

function Board({ stats }: { stats: Stats }) {
  const { today, rates } = stats
  const tiles: { key: keyof Stats['today']; label: string }[] = [
    { key: 'chats', label: 'Gesprekken' },
    { key: 'answered', label: 'Beantwoord' },
    { key: 'handed_off', label: 'Overgedragen' },
    { key: 'contact_forms', label: 'Formulieren' },
  ]
  return (
    <>
      <div>
        <h2 className="p-label mb-3">Vandaag</h2>
        <div className="pt-cells grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.5fr)]">
          {tiles.map((t) => (
            <div key={t.key} data-testid={`kpi-${t.key}`}>
              <p className="pt-cap">{t.label}</p>
              <p className="mt-2"><Ticker value={today[t.key]} className="pt-num pt-num-xl" /></p>
            </div>
          ))}
          {/* What waits for the owner is the one number here that asks for something. */}
          <div data-testid="kpi-pending_actions" className="pt-go col-span-2 lg:col-span-1">
            <p className="pt-cap">Wacht op akkoord</p>
            <p className="mt-2"><Ticker value={today.pending_actions} className={`pt-num pt-num-xl ${today.pending_actions > 0 ? 'text-warn' : ''}`} /></p>
            <p className={`mt-1 text-[0.8125rem] ${today.pending_older_than_24h > 0 ? 'text-warn' : 'text-muted'}`}>{`${today.pending_older_than_24h} ouder dan 24 uur`}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="p-card">
          <h2 className="p-label mb-4">Gesprekken per dag</h2>
          <StackedColumns days={stats.daily} />
        </div>
        <div className="p-card flex flex-col">
          <h2 className="p-label mb-4">Afgelopen 7 dagen</h2>
          <div className="my-auto grid grid-cols-3 gap-3">
            <RingTile label="Automatisch beantwoord" value={rates.auto_answer} />
            <RingTile label="Binnen 1 uur goedgekeurd" value={rates.approved_within_1h} />
            <RingTile label="Afgehandelde overdrachten" value={rates.handoffs_resolved} />
          </div>
        </div>
      </div>

      <div className="pt-cells md:grid-cols-3">
        <Column title="Wacht" items={stats.actions.pending} />
        <Column title="Gedaan" items={stats.actions.done} />
        <Column title="Afgewezen" items={stats.actions.rejected} />
      </div>

      <div>
        <h2 className="p-label mb-3">Top onbeantwoorde vragen</h2>
        {stats.top_unanswered.length === 0 ? (
          <p className="pt-rows pt-empty">Geen onbeantwoorde vragen. Mooi.</p>
        ) : (
          <ol className="pt-rows">
            {stats.top_unanswered.map((q, i) => (
              <li key={`${q.question}-${q.count}-${i}`} className="flex items-baseline justify-between gap-4 px-4 py-3 text-[0.9375rem]">
                <span className="min-w-0 break-words">{q.question}</span>
                <span className="bd-num text-sm text-soft">{q.count}×</span>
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
      <p aria-hidden="true" className="mt-3 text-[0.8125rem] leading-snug text-balance text-soft">{label}</p>
    </div>
  )
}

function Column({ title, items }: { title: string; items: StatAction[] }) {
  return (
    <section aria-label={title}>
      <h3 className="flex items-baseline justify-between gap-2 font-semibold">{title} <span className="bd-num text-sm font-normal text-muted">({items.length})</span></h3>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Niets in deze kolom.</p>
      ) : (
        <ul className="mt-2">
          {items.map((a) => (
            <li key={a.id} className="border-t border-line py-3 text-sm last:pb-0">
              <p className="font-medium">{TYPE_LABEL[a.type] ?? a.type}</p>
              {a.reason && <p className="mt-0.5 text-soft">{reasonLabel(a.reason)}</p>}
              <time dateTime={a.created_at} className="mt-1 block text-[0.8125rem] text-muted">{relativeTime(a.created_at)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
