import type { CalendarEvent } from './ics'

/** Shapes of the documents API (module 4). Amounts are whole cents. */
export type Totals = { net: number; vat: number; gross: number }
export type PriceItem = { id: number; key: string; name: string; unit: 'once' | 'month'; cents: number; vat_bp: number; is_active: boolean }
export type Client = { id: number; company: string; contact_name: string; email: string; documents_count?: number }
export type DocumentStatus = 'draft' | 'sent' | 'agreed' | 'withdrawn'
export type DocumentRow = {
  uuid: string
  kind: string
  status: DocumentStatus
  client: { id: number; company: string; contact_name: string }
  version: number
  totals: { once: Totals; month: Totals }
  valid_until: string
  kickoff?: Kickoff | null
  agreed: { name: string; company: string; accepted_at: string } | null
  created_at: string
}
export type Kickoff = { at: string; minutes: number }
export type ProposalContent = {
  supplier: string
  client: { company: string; contact_name: string }
  intro: string | null
  lines: { key: string; name: string; unit: 'once' | 'month'; quantity: number; cents: number; vat_bp: number }[]
  totals: { once: Totals; month: Totals }
  valid_until: string
}

/** The same calendar event for the owner and the client. The uid stays the same when the moment moves. */
export function kickoffEvent(uid: string, withWhom: string, kickoff: Kickoff): CalendarEvent {
  const start = new Date(kickoff.at)
  return { uid: `kickoff-${uid}@black-division`, title: `Kickoff met ${withWhom}`, start, end: new Date(start.getTime() + kickoff.minutes * 60_000), reminderMinutes: 60 }
}

export const euro = (cents: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(cents / 100)
export const longDate = (iso: string) => new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' }).format(new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso))
export const moment = (iso: string) => new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(new Date(iso))
