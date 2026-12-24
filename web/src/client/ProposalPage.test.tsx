import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { mockFetch, type Route } from '../test/fetch'
import { ProposalPage } from './ProposalPage'

const TOKEN = 'x'.repeat(43)
const totals = (net: number) => ({ net, vat: Math.round(net * 0.21), gross: Math.round(net * 1.21) })
const content = {
  supplier: 'Black Division', client: { company: 'De Spaak', contact_name: 'Jan' }, intro: 'Zoals besproken.',
  lines: [{ key: 'setup', name: 'Installatie', unit: 'once', quantity: 1, cents: 35000, vat_bp: 2100 }, { key: 'monthly', name: 'Abonnement', unit: 'month', quantity: 1, cents: 7900, vat_bp: 2100 }],
  totals: { once: totals(35000), month: totals(7900) }, valid_until: '2027-01-06',
}
const open = (data: object): Route => ({ path: '/api/public/document', body: { data } })
const sent = open({ status: 'sent', content, sha256: 'a'.repeat(64), agreed: null })

function show(...routes: Route[]) {
  window.location.hash = `#${TOKEN}`
  const api = mockFetch([{ path: '/sanctum/csrf-cookie', status: 204 }, ...routes])
  render(<ProposalPage />)
  return api
}
afterEach(() => { window.location.hash = '' })

it('shows the price and the end date, and keeps the token out of the address', async () => {
  const api = show(sent)
  expect(await screen.findByRole('heading', { name: /voorstel voor de spaak/i })).toBeInTheDocument()
  expect(screen.getAllByText(/350,00/).length).toBeGreaterThan(0)
  expect(screen.getAllByText(/79,00/).length).toBeGreaterThan(0)
  expect(screen.getByText(/geldig tot en met 6 januari 2027/i)).toBeInTheDocument()
  expect(api.calls.every((c) => !c.url.includes(TOKEN))).toBe(true)
  const headers = api.fn.mock.calls.find(([url]) => String(url).endsWith('/api/public/document'))?.[1]?.headers as Headers
  expect(headers.get('X-Document-Token')).toBe(TOKEN)
})

it('agrees once, with the name, the tick and the exact version', async () => {
  const user = userEvent.setup()
  const api = show(sent, { method: 'POST', path: '/api/public/document/agree', body: { data: { name: 'Jan de Vries', company: 'De Spaak', accepted_at: '2026-12-23T13:12:00Z' } } })
  await user.click(await screen.findByRole('button', { name: 'Akkoord geven' }))
  const confirm = screen.getByRole('button', { name: 'Bevestig akkoord' })
  expect(confirm).toBeDisabled()
  await user.type(screen.getByLabelText('Je naam'), 'Jan de Vries')
  await user.click(screen.getByRole('checkbox', { name: /namens de spaak/i }))
  await user.click(confirm)
  expect(await screen.findByRole('heading', { name: /dank je/i })).toBeInTheDocument()
  expect(screen.getByText(/23 december om 14:12/i)).toBeInTheDocument()
  const calls = api.callsTo('/api/public/document/agree', 'POST')
  expect(calls).toHaveLength(1)
  expect(calls[0].body).toEqual({ name: 'Jan de Vries', company: 'De Spaak', sha256: 'a'.repeat(64), confirm: true })
})

it('shows an earlier agreement instead of the button', async () => {
  show(open({ status: 'agreed', content, sha256: 'a'.repeat(64), agreed: { name: 'Jan de Vries', accepted_at: '2026-12-23T13:12:00Z' } }))
  expect(await screen.findByText(/akkoord van jan de vries/i)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Akkoord geven' })).not.toBeInTheDocument()
})

it('explains a newer version and a dead link', async () => {
  show(open({ status: 'superseded' }))
  expect(await screen.findByText(/er is een nieuwere versie/i)).toBeInTheDocument()
})

it('explains a link that does not work', async () => {
  show({ path: '/api/public/document', status: 404, body: { message: 'Deze link werkt niet (meer).' } })
  expect(await screen.findByRole('alert')).toHaveTextContent(/deze link werkt niet/i)
})

it('shows why agreeing was refused', async () => {
  const user = userEvent.setup()
  show(sent, { method: 'POST', path: '/api/public/document/agree', status: 410, body: { message: 'Dit voorstel is verlopen. Vraag een nieuw voorstel aan.' } })
  await user.click(await screen.findByRole('button', { name: 'Akkoord geven' }))
  await user.type(screen.getByLabelText('Je naam'), 'Jan')
  await user.click(screen.getByRole('checkbox', { name: /namens/i }))
  await user.click(screen.getByRole('button', { name: 'Bevestig akkoord' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/verlopen/i)
})

it('offers the planned kickoff for the client calendar', async () => {
  show(open({ status: 'agreed', content, sha256: 'a'.repeat(64), agreed: { name: 'Jan', accepted_at: '2026-12-23T13:12:00Z' }, kickoff: { at: '2027-01-05T09:00:00Z', minutes: 30 } }))
  expect(await screen.findByText(/5 januari om 10:00, 30 minuten/i)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Voeg toe aan agenda' })).toBeInTheDocument()
})

async function sendAgreement(...routes: Route[]) {
  const user = userEvent.setup()
  show(...routes)
  await user.click(await screen.findByRole('button', { name: 'Akkoord geven' }))
  await user.type(screen.getByLabelText('Je naam'), 'Jan de Vries')
  await user.click(screen.getByRole('checkbox', { name: /namens/i }))
  await user.click(screen.getByRole('button', { name: 'Bevestig akkoord' }))
}

it('finds the agreement back when only the answer got lost', async () => {
  await sendAgreement({ ...sent, once: true }, { method: 'POST', path: '/api/public/document/agree', status: 502, body: {} },
    open({ status: 'agreed', content, sha256: 'a'.repeat(64), agreed: { name: 'Jan de Vries', accepted_at: '2026-12-23T13:12:00Z' } }))
  expect(await screen.findByRole('heading', { name: /dank je/i })).toBeInTheDocument()
})

it('does not claim to know when it cannot check', async () => {
  await sendAgreement({ ...sent, once: true }, { method: 'POST', path: '/api/public/document/agree', status: 502, body: {} }, { path: '/api/public/document', status: 502, body: {} })
  expect(await screen.findByRole('alert')).toHaveTextContent(/we weten niet zeker/i)
})

it('downloads the pdf with the token in a header', async () => {
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  const api = show(sent, { path: '/api/public/document/pdf', blob: new Blob(['%PDF-']), headers: { 'Content-Disposition': 'attachment; filename="voorstel-3f2a9c1e.pdf"' } })
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Download pdf' }))
  await waitFor(() => expect(click).toHaveBeenCalled())
  expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('voorstel-3f2a9c1e.pdf')
  const init = api.fn.mock.calls.find(([url]) => String(url).endsWith('/pdf'))?.[1]
  expect((init?.headers as Record<string, string>)['X-Document-Token']).toBe(TOKEN)
})
