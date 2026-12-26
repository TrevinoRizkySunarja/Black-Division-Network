import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MANAGER, OWNER, VIEWER, renderWithAuth } from '../test/auth'
import { mockFetch, type Route } from '../test/fetch'
import { FormsPage } from './FormsPage'

const counts = { new: 4, in_progress: 1, answered: 9, closed: 0, spam: 2, mine: 1, unassigned: 3 }
const item = {
  id: 12, form: 'handoff', status: 'new', name: 'Sam', email: 'sam@example.test', message: 'Ik wil mijn geld terug\nGraag snel',
  created_at: '2026-12-15T08:00:00Z', updated_at: '2026-12-15T08:00:00Z', conversation_id: 7, assigned_to: { id: 3, name: 'Mila' },
}
const list = { data: [item], current_page: 1, last_page: 1, total: 1, counts }
const detail = { data: { ...item, actions: [{ id: 5, type: 'chat_handoff', status: 'pending' }] } }
const assignees = { data: [{ id: 1, name: 'Demo' }, { id: 3, name: 'Mila' }] }

const base = (): Route[] => [
  { path: '/api/forms', body: list },
  { path: '/api/forms/12', body: detail },
  { path: '/api/forms/assignees', body: assignees },
]
const setup = () => renderWithAuth(<MemoryRouter><FormsPage /></MemoryRouter>)

afterEach(() => vi.useRealTimers())

describe('FormsPage', () => {
  it('shows tabs with counts and lists the forms', async () => {
    const api = mockFetch([OWNER, ...base()])
    setup()

    expect(await screen.findByText('Ik wil mijn geld terug')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Statusfilter' })).getByRole('button', { name: /nieuw/i })).toHaveTextContent('4')
    expect(within(screen.getByRole('group', { name: 'Statusfilter' })).getByRole('button', { name: /bezig/i })).toHaveTextContent('1')
    expect(within(screen.getByRole('group', { name: 'Statusfilter' })).getByRole('button', { name: /beantwoord/i })).toHaveTextContent('9')
    expect(within(screen.getByRole('group', { name: 'Statusfilter' })).getByRole('button', { name: /spam/i })).toHaveTextContent('2')
    expect(api.callsTo('/api/forms')[0].url).toContain('status=new')
  })

  it('a tab requests that status', async () => {
    const api = mockFetch([OWNER, ...base()])
    const user = userEvent.setup()
    setup()
    await screen.findByText('Ik wil mijn geld terug')

    await user.click(screen.getByRole('button', { name: /beantwoord/i }))

    await waitFor(() => expect(api.callsTo('/api/forms').at(-1)!.url).toContain('status=answered'))
  })

  it('mine and unassigned chips filter and show counts', async () => {
    const api = mockFetch([OWNER, ...base()])
    const user = userEvent.setup()
    setup()
    await screen.findByText('Ik wil mijn geld terug')

    const mine = screen.getByRole('button', { name: /mijn formulieren/i })
    const unassigned = screen.getByRole('button', { name: /niet toegewezen/i })
    expect(mine).toHaveTextContent('1')
    expect(unassigned).toHaveTextContent('3')

    await user.click(mine)
    await waitFor(() => expect(api.callsTo('/api/forms').at(-1)!.url).toContain('assigned=me'))
    await user.click(unassigned)
    await waitFor(() => expect(api.callsTo('/api/forms').at(-1)!.url).toContain('assigned=unassigned'))
    expect(api.callsTo('/api/forms').at(-1)!.url).not.toContain('assigned=me')
  })

  it('search sends q after the debounce', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = mockFetch([OWNER, ...base()])
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    setup()
    await screen.findByText('Ik wil mijn geld terug')
    const before = api.callsTo('/api/forms').length

    await user.type(screen.getByRole('searchbox'), 'geld')
    expect(api.callsTo('/api/forms')).toHaveLength(before)
    await act(async () => { await vi.advanceTimersByTimeAsync(350) })

    await waitFor(() => expect(api.callsTo('/api/forms').at(-1)!.url).toContain('q=geld'))
    expect(api.callsTo('/api/forms').length).toBe(before + 1)
  })

  it('detail shows the message, the person, the conversation link and actions', async () => {
    mockFetch([OWNER, ...base()])
    const user = userEvent.setup()
    setup()

    await user.click(await screen.findByRole('button', { name: /sam/i }))

    const panel = await screen.findByRole('region', { name: /details/i })
    expect(within(panel).getByText(/Graag snel/)).toBeInTheDocument()
    expect(within(panel).getByText(/sam@example.test/)).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: /gesprek/i })).toHaveAttribute('href', '/portal/conversations/7')
    expect(await within(panel).findByText(/chat_handoff|chat-overdracht/i)).toBeInTheDocument()
  })

  it('changing status sends a PATCH', async () => {
    const api = mockFetch([OWNER, ...base(), { method: 'PATCH', path: '/api/forms/12', body: { data: { ...item, status: 'in_progress' } } }])
    const user = userEvent.setup()
    setup()
    await user.click(await screen.findByRole('button', { name: /sam/i }))

    await user.selectOptions(await screen.findByLabelText(/^status$/i), 'in_progress')

    await waitFor(() => expect(api.callsTo('/api/forms/12', 'PATCH')).toHaveLength(1))
    expect(api.callsTo('/api/forms/12', 'PATCH')[0].body).toEqual({ status: 'in_progress' })
  })

  it('"Neem op mij" assigns the current user id', async () => {
    const api = mockFetch([MANAGER, ...base(), { method: 'PATCH', path: '/api/forms/12', body: { data: { ...item, assigned_to: { id: 1, name: 'Demo' } } } }])
    const user = userEvent.setup()
    setup()
    await user.click(await screen.findByRole('button', { name: /sam/i }))

    await user.click(await screen.findByRole('button', { name: /neem op mij/i }))

    await waitFor(() => expect(api.callsTo('/api/forms/12', 'PATCH')).toHaveLength(1))
    expect(api.callsTo('/api/forms/12', 'PATCH')[0].body).toEqual({ assigned_to: 1 })
  })

  it('the assignee select can unassign', async () => {
    const api = mockFetch([OWNER, ...base(), { method: 'PATCH', path: '/api/forms/12', body: { data: { ...item, assigned_to: null } } }])
    const user = userEvent.setup()
    setup()
    await user.click(await screen.findByRole('button', { name: /sam/i }))

    await user.selectOptions(await screen.findByLabelText(/toegewezen aan/i), '')

    await waitFor(() => expect(api.callsTo('/api/forms/12', 'PATCH')[0]?.body).toEqual({ assigned_to: null }))
  })

  it('a viewer sees read-only text and never requests assignees', async () => {
    const api = mockFetch([VIEWER, ...base()])
    const user = userEvent.setup()
    setup()
    await user.click(await screen.findByRole('button', { name: /sam/i }))

    const panel = await screen.findByRole('region', { name: /details/i })
    expect(within(panel).getByText('Mila')).toBeInTheDocument()
    expect(screen.queryByLabelText(/^status$/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /neem op mij/i })).not.toBeInTheDocument()
    expect(api.callsTo('/api/forms/assignees')).toHaveLength(0)
  })

  it('shows an empty state', async () => {
    mockFetch([OWNER, { path: '/api/forms', body: { ...list, data: [], total: 0 } }])
    setup()
    expect(await screen.findByText(/geen formulieren/i)).toBeInTheDocument()
  })

  it('shows an error state', async () => {
    mockFetch([OWNER, { path: '/api/forms', status: 500, body: { message: 'boom' } }])
    setup()
    expect(await screen.findByRole('alert')).toHaveTextContent(/niet laden/i)
  })

  it('paginates with Volgende and Vorige', async () => {
    const api = mockFetch([OWNER, ...base().map((r) => (r.path === '/api/forms' ? { ...r, body: { ...list, last_page: 2 } } : r))])
    const user = userEvent.setup()
    setup()
    await screen.findByText('Ik wil mijn geld terug')
    expect(screen.getByRole('button', { name: /vorige/i })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /volgende/i }))

    await waitFor(() => expect(api.callsTo('/api/forms').at(-1)!.url).toContain('page=2'))
    // The empty search field does not bring the first page back.
    await new Promise((done) => setTimeout(done, 400))
    expect(api.callsTo('/api/forms').at(-1)!.url).toContain('page=2')
  })

  it('goes back from a form to the list, with the focus on that form (phone)', async () => {
    mockFetch([OWNER, ...base()])
    const user = userEvent.setup()
    setup()

    await user.click(await screen.findByRole('button', { name: /sam/i }))
    await screen.findByRole('region', { name: /details/i })
    await user.click(screen.getByRole('button', { name: 'Terug naar de lijst' }))

    expect(screen.queryByRole('region', { name: /details/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sam/i })).toHaveFocus()
  })
})
