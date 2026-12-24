/** Calendar events for "Voeg toe aan agenda": an .ics file (every phone and desktop) and a Google Calendar link. */
export type CalendarEvent = {
  uid: string
  title: string
  start: Date
  end: Date
  description?: string
  location?: string
  reminderMinutes?: number
}

const ZONE = 'Europe/Amsterdam'
const FOLD = 75 // bytes per line, RFC 5545

/** The moment a clock in the Netherlands shows `date` (YYYY-MM-DD) and `time` (HH:MM), summer time included. */
export function amsterdam(date: string, time: string): Date {
  const wall = Date.parse(`${date}T${time}:00Z`)
  const offset = (at: number) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(at)
        .map((p) => [p.type, p.value]),
    )
    return Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`) - at
  }
  const guess = wall - offset(wall)
  return new Date(wall - offset(guess))
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
const escape = (text: string) => text.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/([,;])/g, '\\$1')
// eslint-disable-next-line no-control-regex
const plain = (text: string) => text.replace(/[\u0000-\u001f\u007f]/g, '')

function fold(line: string): string {
  const encoder = new TextEncoder()
  const out: string[] = []
  let current = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (size + bytes > FOLD) {
      out.push(current)
      current = ' '
      size = 1
    }
    current += char
    size += bytes
  }
  return [...out, current].join('\r\n')
}

export function icsFile(event: CalendarEvent, now: Date = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Black Division//Agenda//NL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${plain(event.uid)}`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(event.start)}`,
    `DTEND:${stamp(event.end)}`,
    `SUMMARY:${escape(event.title)}`,
    ...(event.description ? [`DESCRIPTION:${escape(event.description)}`] : []),
    ...(event.location ? [`LOCATION:${escape(event.location)}`] : []),
    ...(event.reminderMinutes ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(event.title)}`, `TRIGGER:-PT${Math.round(event.reminderMinutes)}M`, 'END:VALARM'] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function googleCalendarUrl(event: CalendarEvent): string {
  const params = new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates: `${stamp(event.start)}/${stamp(event.end)}`, ctz: ZONE })
  if (event.description) params.set('details', event.description)
  if (event.location) params.set('location', event.location)
  return `https://calendar.google.com/calendar/render?${params}`
}

/** Hands the event to the device: a phone opens its calendar app from the file, a desktop its default calendar. */
export function saveIcs(event: CalendarEvent, filename = 'afspraak.ics'): void {
  const url = URL.createObjectURL(new Blob([icsFile(event)], { type: 'text/calendar;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
