import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { OWNER, VIEWER, renderWithAuth } from '../test/auth'
import { mockFetch } from '../test/fetch'
import { InboxPage } from './InboxPage'

const handoff = {
  id: 5, type: 'chat_handoff', status: 'pending', proposed_by: 'commander', reason: 'refund', created_at: '2026-12-15T08:00:00Z',
  payload: { conversation_id: 9, question: 'Ik wil mijn geld terug', suggested_reply: 'Hoi, we regelen het.' },
}
const list = { data: [handoff], total: 1, current_page: 1, last_page: 1 }

describe('InboxPage', () => {
  it('lists pending actions', async () => {
    const api = mockFetch([OWNER, { path: '/api/actions', body: list }])
    renderWithAuth(<InboxPage />)

    expect(await screen.findByText('Ik wil mijn geld terug')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Hoi, we regelen het.')).toBeInTheDocument()
    expect(api.callsTo('/api/actions')[0].url).toContain('status=pending')
  })

  it('approve sends the edited text', async () => {
    const api = mockFetch([OWNER, 
      { path: '/api/actions', body: list },
      { method: 'POST', path: '/api/actions/5/approve', body: { data: { ...handoff, status: 'done' } } },
    ])
    const user = userEvent.setup()
    renderWithAuth(<InboxPage />)

    const box = await screen.findByDisplayValue('Hoi, we regelen het.')
    await user.clear(box)
    await user.type(box, 'Aangepast antwoord')
    await user.click(screen.getByRole('button', { name: /goedkeuren/i }))

    await waitFor(() => expect(api.callsTo('/api/actions/5/approve', 'POST')).toHaveLength(1))
    expect(api.callsTo('/api/actions/5/approve', 'POST')[0].body).toEqual({ text: 'Aangepast antwoord' })
  })

  it('reject requires a reason', async () => {
    const api = mockFetch([OWNER, 
      { path: '/api/actions', body: list },
      { method: 'POST', path: '/api/actions/5/reject', body: { data: { ...handoff, status: 'rejected' } } },
    ])
    const user = userEvent.setup()
    renderWithAuth(<InboxPage />)

    await user.click(await screen.findByRole('button', { name: /afwijzen/i }))
    const confirm = screen.getByRole('button', { name: /bevestig afwijzen/i })
    expect(confirm).toBeDisabled()
    await user.type(screen.getByLabelText(/reden/i), 'Niet nodig')
    await user.click(confirm)

    await waitFor(() => expect(api.callsTo('/api/actions/5/reject', 'POST')[0]?.body).toEqual({ reason: 'Niet nodig' }))
  })

  it('409 shows already handled and refetches', async () => {
    const api = mockFetch([OWNER, 
      { path: '/api/actions', body: list },
      { method: 'POST', path: '/api/actions/5/approve', status: 409, body: { message: 'This action was already handled.' } },
    ])
    const user = userEvent.setup()
    renderWithAuth(<InboxPage />)

    await user.click(await screen.findByRole('button', { name: /goedkeuren/i }))

    expect(await screen.findByText(/al afgehandeld/i)).toBeInTheDocument()
    await waitFor(() => expect(api.callsTo('/api/actions')).toHaveLength(2))
  })

  it('shows an empty state', async () => {
    mockFetch([OWNER, { path: '/api/actions', body: { data: [], total: 0, current_page: 1, last_page: 1 } }])
    renderWithAuth(<InboxPage />)

    expect(await screen.findByText(/niets te keuren/i)).toBeInTheDocument()
  })

  it('a viewer sees the item but cannot approve or reject', async () => {
    mockFetch([VIEWER, { path: '/api/actions', body: list }])
    renderWithAuth(<InboxPage />)

    expect(await screen.findByText('Ik wil mijn geld terug')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /goedkeuren/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /afwijzen/i })).not.toBeInTheDocument()
    expect(screen.getByText(/alleen lezen/i)).toBeInTheDocument()
  })
})
