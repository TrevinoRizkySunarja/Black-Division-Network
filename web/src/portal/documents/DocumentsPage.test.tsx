import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { DIRECTOR, VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch, type Route } from '../../test/fetch'
import { DocumentsPage } from './DocumentsPage'

const totals = (net: number) => ({ net, vat: 0, gross: net })
const row = (over: object = {}) => ({ uuid: 'u1', kind: 'proposal', status: 'draft', client: { id: 1, company: 'De Spaak', contact_name: 'Jan' }, version: 1, totals: { once: totals(35000), month: totals(7900) }, valid_until: '2027-01-06', agreed: null, created_at: '2026-12-23T10:00:00Z', ...over })
const base = (documents: object[]): Route[] => [
  { path: '/api/documents', body: { data: documents, total: documents.length, current_page: 1, last_page: 1 } },
  { path: '/api/clients', body: { data: [{ id: 1, company: 'De Spaak', contact_name: 'Jan', email: 'jan@example.test' }], total: 1, current_page: 1, last_page: 1 } },
  { path: '/api/prices', body: { data: [{ id: 1, key: 'setup', name: 'Installatie', unit: 'once', cents: 35000, vat_bp: 2100, is_active: true }, { id: 2, key: 'monthly', name: 'Abonnement', unit: 'month', cents: 7900, vat_bp: 2100, is_active: true }] } },
  { path: '/sanctum/csrf-cookie', status: 204 },
]
const page = (documents: object[], role: Route = DIRECTOR, extra: Route[] = []) => {
  const api = mockFetch([role, ...extra, ...base(documents)])
  renderWithAuth(<DocumentsPage />)
  return api
}

it('drafts a proposal from the price book', async () => {
  const user = userEvent.setup()
  const api = page([], DIRECTOR, [{ method: 'POST', path: '/api/clients/1/proposals', status: 201, body: { data: row() } }])
  const form = await screen.findByRole('form', { name: 'Nieuw voorstel' })
  await screen.findByRole('option', { name: 'De Spaak' })
  await user.selectOptions(within(form).getByLabelText('Klant'), '1')
  await user.click(within(form).getByRole('checkbox', { name: /installatie/i }))
  await user.click(within(form).getByRole('button', { name: 'Maak voorstel' }))
  expect(api.callsTo('/api/clients/1/proposals', 'POST')[0].body).toEqual({ items: [{ key: 'setup' }], intro: null, valid_days: 14 })
})

it('asks for a second tap with the amount before a proposal is fixed, then shows the link', async () => {
  const user = userEvent.setup()
  const api = page([row()], DIRECTOR, [{ method: 'POST', path: '/api/documents/u1/send', body: { data: { token: 'tok' } } }])
  await user.click(await screen.findByRole('button', { name: 'Klaarzetten voor klant' }))
  expect(api.callsTo('/api/documents/u1/send', 'POST')).toHaveLength(0)
  expect(screen.getByRole('alertdialog')).toHaveTextContent(/350,00.*79,00/)
  await user.click(screen.getByRole('button', { name: 'Ja, zet vast' }))
  expect(await screen.findByLabelText('Link voor de klant')).toHaveValue(`${window.location.origin}/d#tok`)
  expect(screen.getByText(/maar één keer/i)).toBeInTheDocument()
})

it('shows who agreed and offers nothing that changes it', async () => {
  page([row({ status: 'agreed', agreed: { name: 'Jan de Vries', company: 'De Spaak', accepted_at: '2026-12-23T13:12:00Z' } })])
  expect(await screen.findByText(/akkoord van jan de vries/i)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /intrekken|klaarzetten/i })).not.toBeInTheDocument()
})

it('is read-only for a viewer', async () => {
  page([row()], VIEWER)
  expect(await screen.findByText('De Spaak')).toBeInTheDocument()
  expect(screen.queryByRole('form', { name: 'Nieuw voorstel' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Klaarzetten voor klant' })).not.toBeInTheDocument()
})

const AGREED = { status: 'agreed', agreed: { name: 'Jan de Vries', company: 'De Spaak', accepted_at: '2026-12-23T13:12:00Z' } }

it('plans the kickoff in Dutch time', async () => {
  const user = userEvent.setup()
  const api = page([row(AGREED)], DIRECTOR, [{ method: 'PUT', path: '/api/documents/u1/kickoff', body: { data: row() } }])
  const form = await screen.findByRole('form', { name: /kickoff plannen met de spaak/i })
  await user.type(within(form).getByLabelText('Dag'), '2027-07-05')
  await user.click(within(form).getByRole('button', { name: 'Plan kickoff' }))
  expect(api.callsTo('/api/documents/u1/kickoff', 'PUT')[0].body).toEqual({ at: '2027-07-05T08:00:00.000Z', minutes: 30 })
})

it('puts a planned kickoff in the calendar', async () => {
  const user = userEvent.setup()
  page([row({ ...AGREED, kickoff: { at: '2027-01-05T09:00:00Z', minutes: 30 } })], VIEWER)
  await user.click(await screen.findByRole('button', { name: 'Voeg toe aan agenda' }))
  expect(screen.getByRole('link', { name: /google agenda/i })).toHaveAttribute('href', expect.stringContaining('20270105T090000Z'))
})

it('keeps a subscription monthly when its price changes', async () => {
  const user = userEvent.setup()
  const api = page([], DIRECTOR, [{ method: 'PUT', path: '/api/prices/monthly', body: { data: {} } }])
  const form = await screen.findByRole('form', { name: 'Prijsboek' })
  await screen.findByRole('option', { name: 'De Spaak' })
  await user.type(within(form).getByLabelText('Naam'), 'abonnement')
  await user.type(within(form).getByLabelText('Bedrag (€)'), '89,50')
  await user.click(within(form).getByRole('button', { name: 'Prijs opslaan' }))
  expect(api.callsTo('/api/prices/monthly', 'PUT')[0].body).toMatchObject({ unit: 'month', cents: 8950 })
})

it('never overwrites another price that only looks alike', async () => {
  const user = userEvent.setup()
  const api = page([])
  const form = await screen.findByRole('form', { name: 'Prijsboek' })
  await screen.findByRole('option', { name: 'De Spaak' })
  await user.type(within(form).getByLabelText('Naam'), 'Setup!')
  await user.type(within(form).getByLabelText('Bedrag (€)'), '1')
  await user.click(within(form).getByRole('button', { name: 'Prijs opslaan' }))
  expect(await within(form).findByRole('alert')).toHaveTextContent(/te veel op een bestaande prijs/i)
  expect(api.calls.filter((c) => c.method === 'PUT')).toHaveLength(0)
})

it('does not ask for client details as a viewer', async () => {
  const api = page([row()], VIEWER)
  await screen.findByText('De Spaak')
  expect(api.callsTo('/api/clients')).toHaveLength(0)
})

it('makes a new link when the first one is lost', async () => {
  const user = userEvent.setup()
  page([row({ status: 'sent' })], DIRECTOR, [{ method: 'POST', path: '/api/documents/u1/link', body: { data: { token: 'nieuw' } } }])
  await user.click(await screen.findByRole('button', { name: 'Nieuwe link' }))
  expect(await screen.findByLabelText('Link voor de klant')).toHaveValue(`${window.location.origin}/d#nieuw`)
})
