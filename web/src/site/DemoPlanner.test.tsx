import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { DemoPlanner, demoDays } from './DemoPlanner'
import * as ics from '../lib/ics'

const NOW = new Date('2026-12-23T09:00:00Z')

it('offers working days only, from two days ahead, without Dutch holidays', () => {
  expect(demoDays(NOW, 5)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04'])
})

it('puts the chosen moment in the calendar and reports it', async () => {
  const save = vi.spyOn(ics, 'saveIcs').mockImplementation(() => undefined)
  const onPick = vi.fn()
  render(<DemoPlanner now={NOW} onPick={onPick} />)
  expect(screen.queryByRole('button', { name: 'Voeg toe aan agenda' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('radio', { name: /maandag 28 december/i }))
  expect(onPick).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('radio', { name: '13:30' }))
  expect(onPick).toHaveBeenLastCalledWith('maandag 28 december om 13:30')
  await userEvent.click(screen.getByRole('button', { name: 'Voeg toe aan agenda' }))
  await userEvent.click(screen.getByRole('button', { name: /agenda op dit apparaat/i }))
  const event = save.mock.calls[0][0]
  expect(event.start.toISOString()).toBe('2026-12-28T12:30:00.000Z')
  expect(event.end.toISOString()).toBe('2026-12-28T13:00:00.000Z')
  await userEvent.click(screen.getByRole('button', { name: 'Voeg toe aan agenda' }))
  expect(screen.getByRole('link', { name: /google agenda/i })).toHaveAttribute('href', expect.stringContaining('20261228T123000Z'))
})

it('says that the appointment still has to be confirmed', () => {
  render(<DemoPlanner now={NOW} />)
  expect(screen.getByText(/staat pas vast als wij hem bevestigen/i)).toBeInTheDocument()
})
