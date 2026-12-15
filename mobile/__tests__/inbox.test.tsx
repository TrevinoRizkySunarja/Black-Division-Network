import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { InboxScreen } from '../src/screens/InboxScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }))

const handoff = {
  id: 5, type: 'chat_handoff', status: 'pending', proposed_by: 'commander', reason: 'refund', created_at: '2026-12-15T08:00:00Z',
  payload: { conversation_id: 9, question: 'Ik wil mijn geld terug', suggested_reply: 'Hoi, we regelen het.' },
}
const list = { data: [handoff], total: 1, current_page: 1, last_page: 1 }

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
})

describe('InboxScreen', () => {
  it('renders pending actions with the bearer token', async () => {
    const api = mockFetch([{ path: '/api/actions', body: list }])
    await renderApp(<InboxScreen />)

    expect(await screen.findByText('Ik wil mijn geld terug')).toBeTruthy()
    expect(api.calls[0].headers.Authorization).toBe('Bearer 1|abc')
    expect(api.calls[0].url).toContain('status=pending')
  })

  it('approve calls the endpoint once even on a double tap', async () => {
    const api = mockFetch([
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
})
