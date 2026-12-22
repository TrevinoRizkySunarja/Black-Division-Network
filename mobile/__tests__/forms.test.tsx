import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { FormDetailScreen } from '../src/screens/FormDetailScreen'
import { FormsScreen } from '../src/screens/FormsScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => {
  const React = require('react')
  return { router: { replace: jest.fn(), push: jest.fn() }, useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) }
})

const MANAGER = { path: '/api/me', body: { id: 3, name: 'Mila', role: 'manager', abilities: ['manage-forms'] } }
const VIEWER = { path: '/api/me', body: { id: 2, name: 'Kijker', role: 'viewer', abilities: [] } }

const form = {
  id: 12, form: 'handoff', status: 'new', name: 'Sam', email: 'sam@example.test', message: 'Ik wil mijn geld terug\nGraag snel',
  created_at: '2026-12-20T08:00:00Z', updated_at: '2026-12-20T08:00:00Z', conversation_id: 7, assigned_to: { id: 5, name: 'Noor' },
}
const contact = { ...form, id: 13, form: 'contact', name: 'Lot', message: 'Offerte graag', assigned_to: null, conversation_id: null }
const counts = { new: 4, in_progress: 1, answered: 9, closed: 0, spam: 2, mine: 1, unassigned: 3 }
const list = { data: [form, contact], current_page: 1, last_page: 1, total: 2, counts }
const detail = { data: { ...form, assigned_to: null, actions: [{ id: 5, type: 'chat_handoff', status: 'pending' }] } }

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
  jest.clearAllMocks()
})

describe('FormsScreen', () => {
  it('renders items with badge, first line, assignee and counts', async () => {
    const api = mockFetch([MANAGER, { path: '/api/forms', body: list }])
    await renderApp(<FormsScreen />)

    expect(await screen.findByText('Ik wil mijn geld terug')).toBeTruthy()
    expect(screen.getByText('Chat')).toBeTruthy()
    expect(screen.getByText('Contact')).toBeTruthy()
    expect(screen.getByText('Noor')).toBeTruthy()
    expect(screen.getByText('Niet toegewezen · 3')).toBeTruthy()
    expect(screen.getByText('Open · 5')).toBeTruthy()
    expect(screen.getByText('Mijn · 1')).toBeTruthy()
    expect(api.callsTo('/api/forms')[0].url).toContain('status=open')
    expect(api.callsTo('/api/forms')[0].headers.Authorization).toBe('Bearer 1|abc')
  })

  it('changes the query string per segment', async () => {
    const api = mockFetch([MANAGER, { path: '/api/forms', body: list }])
    await renderApp(<FormsScreen />)
    await screen.findByText('Ik wil mijn geld terug')

    await fireEvent.press(screen.getByText('Mijn · 1'))
    await waitFor(() => expect(api.callsTo('/api/forms').some((c) => c.url.includes('assigned=me') && c.url.includes('status=open'))).toBe(true))
    await fireEvent.press(screen.getByText('Niet toegewezen · 3'))
    await waitFor(() => expect(api.callsTo('/api/forms').some((c) => c.url.includes('assigned=unassigned') && c.url.includes('status=open'))).toBe(true))
  })

  it('opens the detail on press', async () => {
    mockFetch([MANAGER, { path: '/api/forms', body: list }])
    await renderApp(<FormsScreen />)
    await fireEvent.press(await screen.findByText('Ik wil mijn geld terug'))
    expect(router.push).toHaveBeenCalledWith('/forms/12')
  })

  it('shows an empty state', async () => {
    mockFetch([MANAGER, { path: '/api/forms', body: { ...list, data: [] } }])
    await renderApp(<FormsScreen />)
    expect(await screen.findByText(/geen formulieren/i)).toBeTruthy()
  })

  it('shows an error state', async () => {
    mockFetch([MANAGER, { path: '/api/forms', status: 500, body: { message: 'boom' } }])
    await renderApp(<FormsScreen />)
    expect(await screen.findByText(/kon de formulieren niet laden/i)).toBeTruthy()
  })
})

describe('FormDetailScreen', () => {
  it('renders message, person, status, assignee and linked actions', async () => {
    mockFetch([MANAGER, { path: '/api/forms/12', body: detail }])
    await renderApp(<FormDetailScreen id="12" />)

    expect(await screen.findByText(/Graag snel/)).toBeTruthy()
    expect(screen.getByText('Sam')).toBeTruthy()
    expect(screen.getByText('sam@example.test')).toBeTruthy()
    expect(screen.getByText('Toegewezen aan: niemand')).toBeTruthy()
    expect(screen.getByText('Status: Nieuw')).toBeTruthy()
    expect(screen.getByText(/Chat-overdracht/)).toBeTruthy()
  })

  it('assign to me sends the PATCH once on a double tap', async () => {
    const api = mockFetch([
      MANAGER,
      { path: '/api/forms/12', body: detail },
      { method: 'PATCH', path: '/api/forms/12', body: { data: { ...detail.data, assigned_to: { id: 3, name: 'Mila' }, actions: [] } }, delay: 50 },
    ])
    await renderApp(<FormDetailScreen id="12" />)
    const btn = await screen.findByRole('button', { name: /neem op mij/i })
    await waitFor(() => expect(api.callsTo('/api/me')).toHaveLength(1))
    await act(async () => {
      void fireEvent.press(btn)
      void fireEvent.press(btn)
    })

    await waitFor(() => expect(api.callsTo('/api/forms/12', 'PATCH')).toHaveLength(1))
    expect(api.callsTo('/api/forms/12', 'PATCH')[0].body).toEqual({ assigned_to: 3 })
  })

  it('status change sends the PATCH once on a double tap', async () => {
    const api = mockFetch([
      MANAGER,
      { path: '/api/forms/12', body: detail },
      { method: 'PATCH', path: '/api/forms/12', body: { data: { ...detail.data, status: 'in_progress' } }, delay: 50 },
    ])
    await renderApp(<FormDetailScreen id="12" />)
    const btn = await screen.findByRole('button', { name: 'Bezig' })
    await act(async () => {
      void fireEvent.press(btn)
      void fireEvent.press(btn)
    })

    await waitFor(() => expect(api.callsTo('/api/forms/12', 'PATCH')).toHaveLength(1))
    expect(api.callsTo('/api/forms/12', 'PATCH')[0].body).toEqual({ status: 'in_progress' })
    expect(await screen.findByText('Status: Bezig')).toBeTruthy()
  })

  it('sends the other statuses', async () => {
    const api = mockFetch([MANAGER, { path: '/api/forms/12', body: detail }, { method: 'PATCH', path: '/api/forms/12', body: detail }])
    await renderApp(<FormDetailScreen id="12" />)
    for (const [label, status] of [['Beantwoord', 'answered'], ['Gesloten', 'closed'], ['Spam', 'spam']]) {
      await fireEvent.press(await screen.findByRole('button', { name: label }))
      await waitFor(() => expect(api.callsTo('/api/forms/12', 'PATCH').at(-1)?.body).toEqual({ status }))
    }
  })

  it('viewers see no buttons', async () => {
    mockFetch([VIEWER, { path: '/api/forms/12', body: detail }])
    await renderApp(<FormDetailScreen id="12" />)

    expect(await screen.findByText(/Graag snel/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /neem op mij/i })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Bezig' })).toBeNull()
    expect(screen.getByText(/alleen lezen/i)).toBeTruthy()
  })

  it('shows an error state', async () => {
    mockFetch([MANAGER, { path: '/api/forms/12', status: 500, body: {} }])
    await renderApp(<FormDetailScreen id="12" />)
    expect(await screen.findByText(/kon het formulier niet laden/i)).toBeTruthy()
  })
})

describe('FormDetailScreen labels', () => {
  it('shows linked actions in Dutch', async () => {
    mockFetch([MANAGER, { path: '/api/forms/12', body: { data: { ...form, actions: [{ id: 5, type: 'chat_handoff', status: 'pending' }] } } }])
    await renderApp(<FormDetailScreen id="12" />)

    expect(await screen.findByText('Chat-overdracht · wacht op goedkeuring')).toBeTruthy()
  })
})

describe('FormDetailScreen when the form is already mine', () => {
  it('does not offer "Neem op mij" again', async () => {
    mockFetch([MANAGER, { path: '/api/forms/12', body: { data: { ...form, assigned_to: { id: 3, name: 'Mila' }, actions: [] } } }])
    await renderApp(<FormDetailScreen id="12" />)

    expect(await screen.findByText(/Toegewezen aan: Mila/)).toBeTruthy()
    await waitFor(() => expect(screen.getByRole('button', { name: /bezig/i })).toBeTruthy())
    expect(screen.queryByRole('button', { name: /neem op mij/i })).toBeNull()
  })
})
