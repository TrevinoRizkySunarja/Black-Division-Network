import { useEffect, useId, useRef, useState } from 'react'
import { googleCalendarUrl, saveIcs, type CalendarEvent } from '../lib/ics'

/** "Voeg toe aan agenda": the phone's own calendar through an .ics file, or Google Calendar. */
export function AgendaButton({ event, className = 'p-button' }: { event: CalendarEvent; className?: string }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const menu = useId()

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', close)
    return () => {
      document.removeEventListener('keydown', close)
      document.removeEventListener('pointerdown', close)
    }
  }, [open])

  const item = 'flex min-h-12 w-full items-center rounded-md px-4 text-left text-sm hover:bg-raised focus-visible:bg-raised'
  return (
    <div ref={root} className="relative">
      <button type="button" className={`${className} min-h-12 w-full sm:w-auto`} aria-expanded={open} aria-controls={menu} onClick={() => setOpen(!open)}>
        Voeg toe aan agenda
      </button>
      {open && (
        <div id={menu} className="absolute bottom-full left-0 z-20 mb-2 w-full min-w-64 rounded-lg border border-line bg-panel p-1 shadow-xl">
          <button type="button" className={item} onClick={() => { saveIcs(event); setOpen(false) }}>Agenda op dit apparaat</button>
          <a className={item} href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>Google Agenda</a>
        </div>
      )}
    </div>
  )
}
