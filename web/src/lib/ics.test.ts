import { describe, expect, it } from 'vitest'
import { amsterdam, googleCalendarUrl, icsFile, type CalendarEvent } from './ics'

const event: CalendarEvent = {
  uid: 'demo-1@black-division',
  title: 'Kennismaking; Black Division, demo',
  start: amsterdam('2027-01-05', '10:00'),
  end: amsterdam('2027-01-05', '10:30'),
  description: 'Regel één\nRegel twee \\ einde',
  reminderMinutes: 30,
}
const NOW = new Date('2026-12-23T01:02:03Z')
const unfold = (ics: string) => ics.replace(/\r\n /g, '')

describe('amsterdam', () => {
  it('uses winter and summer time', () => {
    expect(amsterdam('2027-01-05', '10:00').toISOString()).toBe('2027-01-05T09:00:00.000Z')
    expect(amsterdam('2027-07-05', '10:00').toISOString()).toBe('2027-07-05T08:00:00.000Z')
  })

  it('is right on both sides of the clock change of 28 March 2027', () => {
    expect(amsterdam('2027-03-28', '01:30').toISOString()).toBe('2027-03-28T00:30:00.000Z')
    expect(amsterdam('2027-03-28', '03:30').toISOString()).toBe('2027-03-28T01:30:00.000Z')
  })
})

describe('icsFile', () => {
  it('writes a valid event with CRLF line ends, UTC times and a reminder', () => {
    const ics = icsFile(event, NOW)
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    for (const line of ['DTSTAMP:20261223T010203Z', 'DTSTART:20270105T090000Z', 'DTEND:20270105T093000Z', 'UID:demo-1@black-division', 'TRIGGER:-PT30M'])
      expect(ics).toContain(`${line}\r\n`)
  })

  it('escapes commas, semicolons, backslashes and new lines', () => {
    const ics = unfold(icsFile(event, NOW))
    expect(ics).toContain('SUMMARY:Kennismaking\\; Black Division\\, demo\r\n')
    expect(ics).toContain('DESCRIPTION:Regel één\\nRegel twee \\\\ einde\r\n')
  })

  it('cannot be made to add its own calendar lines', () => {
    const ics = unfold(icsFile({ ...event, title: 'x\r\nATTENDEE:mailto:a@b.test', uid: 'a\r\nMETHOD:CANCEL' }, NOW))
    expect(ics).not.toMatch(/^(ATTENDEE|METHOD:CANCEL)/m)
  })

  it('folds long lines at 75 bytes without breaking a character', () => {
    const ics = icsFile({ ...event, description: 'é'.repeat(200) }, NOW)
    const bytes = new TextEncoder()
    for (const line of ics.split('\r\n')) expect(bytes.encode(line).length).toBeLessThanOrEqual(75)
    expect(unfold(ics)).toContain('é'.repeat(200))
  })
})

it('builds a Google Calendar link with the same times', () => {
  const url = new URL(googleCalendarUrl(event))
  expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render')
  expect(url.searchParams.get('dates')).toBe('20270105T090000Z/20270105T093000Z')
  expect(url.searchParams.get('text')).toBe(event.title)
})
