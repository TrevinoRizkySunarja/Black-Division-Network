import { useMemo, useState } from 'react'
import { amsterdam } from '../lib/ics'
import { AgendaButton } from './AgendaButton'

const TIMES = ['10:00', '13:30', '16:00']
const HOLIDAYS = new Set(['01-01', '04-27', '12-25', '12-26']) // fixed Dutch holidays
const DAY = 86_400_000
const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

/** The next `count` working days, starting two days from now so there is time to confirm. */
export function demoDays(now: Date, count: number): string[] {
  const out: string[] = []
  for (let n = 2; out.length < count; n++) {
    const iso = new Date(now.getTime() + n * DAY).toISOString().slice(0, 10)
    const weekday = new Date(`${iso}T12:00:00Z`).getUTCDay()
    if (weekday !== 0 && weekday !== 6 && !HOLIDAYS.has(iso.slice(5))) out.push(iso)
  }
  return out
}

const format = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('nl-NL', { timeZone: 'UTC', ...options }).format(new Date(`${iso}T12:00:00Z`))

/** Pick a moment for an introduction call and put it in your own calendar. */
export function DemoPlanner({ now, onPick }: { now?: Date; onPick?: (label: string) => void }) {
  const days = useMemo(() => demoDays(now ?? new Date(), 5), [now])
  const [day, setDay] = useState<string>()
  const [time, setTime] = useState<string>()
  const long = (iso: string) => format(iso, { weekday: 'long', day: 'numeric', month: 'long' })

  function pick(nextDay?: string, nextTime?: string) {
    setDay(nextDay)
    setTime(nextTime)
    if (nextDay && nextTime) onPick?.(`${long(nextDay)} om ${nextTime}`)
  }

  const start = day && time ? amsterdam(day, time) : null
  const chip = 'flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-lg border border-line px-3 py-2 text-sm transition-colors has-checked:border-signal has-checked:bg-raised has-checked:text-signal has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal'
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Kies een dag</legend>
        <div className="grid grid-cols-5 gap-2">
          {days.map((iso) => (
            <label key={iso} className={chip}>
              <input type="radio" name="demo-dag" className="sr-only" aria-label={long(iso)} checked={iso === day} onChange={() => pick(iso, time)} />
              <span aria-hidden="true" className="text-xs">{format(iso, { weekday: 'short' })}</span>
              <span aria-hidden="true" className="font-mono text-lg">{format(iso, { day: 'numeric' })}</span>
              <span aria-hidden="true" className="text-xs">{format(iso, { month: 'short' })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Kies een tijd</legend>
        <div className="grid grid-cols-3 gap-2">
          {TIMES.map((t) => (
            <label key={t} className={chip}>
              <input type="radio" name="demo-tijd" className="sr-only" checked={t === time} onChange={() => pick(day, t)} />
              <span className="font-mono">{t}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p aria-live="polite" className="text-sm">{start ? `Kennismaking van 30 minuten op ${long(day!)} om ${time}.` : 'Kies een dag en een tijd voor een kennismaking van 30 minuten.'}</p>
      {start && <AgendaButton
        event={{
          uid: `kennismaking-${day}-${time!.replace(':', '')}@black-division`,
          title: `Kennismaking met ${brand}`,
          start,
          end: new Date(start.getTime() + 30 * 60_000),
          description: 'Voorgesteld moment voor een kennismaking van 30 minuten. De afspraak staat pas vast als wij hem bevestigen.',
          reminderMinutes: 30,
        }}
      />}
      <p className="text-xs text-muted">Dit zet het moment in je eigen agenda. De afspraak staat pas vast als wij hem bevestigen.</p>
    </div>
  )
}
