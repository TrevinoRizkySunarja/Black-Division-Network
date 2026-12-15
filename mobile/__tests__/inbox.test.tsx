import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { InboxScreen } from '../src/screens/InboxScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }))

const handoff = {
  id: 5, type: 'chat_handoff', status: 'pending', proposed_by: 'commander', reason: 'refund', created_at: '2026-12-15T08:00:00Z',
  payload: { conversation_id: 9, question: 'Ik wil mijn geld terug', suggested_reply: 'Hoi, we regelen het.' },
}
const OWNER = { path: '/api/me', body: { id: 1, name: 'Demo', role: 'owner', abilities: ['approve-actions', 'manage-knowledge', 'generate-reports', 'manage-users'] } }
const VIEWER = { path: '/api/me', body: { id: 2, name: 'Kijker', role: 'viewer', abilities: [] } }
const list = { data: [handoff], total: 1, current_page: 1, last_page: 1 }

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
})

describe('InboxScreen', () => {
  it('renders pending actions with the bearer token', async () => {
    const api = mockFetch([OWNER, { path: '/api/actions', body: list }])
    await renderApp(<InboxScreen />)

    expect(await screen.findByText('Ik wil mijn geld terug')).toBeTruthy()
    const call = api.callsTo('/api/actions')[0]
    expect(call.headers.Authorization).toBe('Bearer 1|abc')
    expect(call.url).toContain('status=pending')
  })

  it('approve calls the endpoint once even on a double tap', async () => {
    const api = mockFetch([
      OWNER,
      { path: '/api/actions', body: list },
      { method: 'POST', path: '/api/actions/5/approve', body: { data: { ...handoff, status: 'done' } }, delay: 50 },
    ])
    await renderApp(<InboxScreen />)
    const approve = await screen.findByRole('button', { name: /goedkeuren/i })

    await act(async () => {
      void fireEvent.press(approve)
      void fireEvent.press(approve)
    })

    await waitFor(() => expect(api.callsTo('/api/actions/5/approve', 'POST')).toHaveLength(1))
    expect(api.callsTo('/api/actions/5/approve', 'POST')[0].body).toEqual({ text: 'Hoi, we regelen het.' })
  })

  it('409 shows already handled', async () => {
    mockFetch([
      OWNER,
      { path: '/api/actions', body: list },
      { method: 'POST', path: '/api/actions/5/approve', status: 409, body: { message: 'This action was already handled.' } },
    ])
    await renderApp(<InboxScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: /goedkeuren/i }))

    expect(await screen.findByText(/al afgehandeld/i)).toBeTruthy()
  })

  it('a 401 clears the stored token', async () => {
    mockFetch([{ path: '/api/actions', status: 401, body: { message: 'Unauthenticated.' } }])
    await renderApp(<InboxScreen />)

    await waitFor(async () => expect(await SecureStore.getItemAsync('bd_token')).toBeNull())
  })

  it('a viewer cannot approve or reject', async () => {
    mockFetch([VIEWER, { path: '/api/actions', body: list }])
    await renderApp(<InboxScreen />)

    expect(await screen.findByText('Ik wil mijn geld terug')).toBeTruthy()
    expect(await screen.findByText(/alleen lezen/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /goedkeuren/i })).toBeNull()
  })
})
