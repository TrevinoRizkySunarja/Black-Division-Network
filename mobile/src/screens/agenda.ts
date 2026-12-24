const utc = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')

/** Google Calendar's "new event" page. On Android it opens the calendar app, elsewhere the browser. */
export function agendaLink(title: string, event: { at: string; minutes: number }): string {
  const start = new Date(event.at)
  const end = new Date(start.getTime() + event.minutes * 60_000)
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${utc(start)}/${utc(end)}&ctz=Europe/Amsterdam`
}
