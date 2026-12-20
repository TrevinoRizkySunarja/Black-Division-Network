import { screen } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { HubScreen } from '../src/screens/HubScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }))

const stats = {
  generated_at: '2026-12-20T09:00:00+00:00',
  today: { chats: 12, answered: 8, handed_off: 4, contact_forms: 2, pending_actions: 3, pending_older_than_24h: 1 },
  rates: { auto_answer: 0.67, approved_within_1h: 0.5, handoffs_resolved: null },
  daily: [],
  actions: { pending: [], done: [], rejected: [] },
  top_unanswered: [],
}

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
})

describe('HubScreen', () => {
  it('renders the KPI numbers and sends the bearer token', async () => {
    const api = mockFetch([{ path: '/api/stats', body: stats }])
    await renderApp(<HubScreen />)

    expect(await screen.findByLabelText('Chats vandaag: 12')).toBeTruthy()
    expect(screen.getByLabelText('Beantwoord: 8')).toBeTruthy()
    expect(screen.getByLabelText('Doorgezet: 4')).toBeTruthy()
    expect(screen.getByLabelText('Contactformulieren: 2')).toBeTruthy()
    expect(screen.getByLabelText('Wacht op goedkeuring: 3')).toBeTruthy()
    expect(screen.getByText(/1 ouder dan 24 uur/i)).toBeTruthy()
    expect(api.callsTo('/api/stats')[0].headers.Authorization).toBe('Bearer 1|abc')
  })

  it('shows rings as percentages and a dash for null', async () => {
    mockFetch([{ path: '/api/stats', body: stats }])
    await renderApp(<HubScreen />)

    expect(await screen.findByLabelText('Automatisch beantwoord: 67%')).toBeTruthy()
    expect(screen.getByLabelText('Binnen 1 uur goedgekeurd: 50%')).toBeTruthy()
    expect(screen.getByLabelText('Doorzettingen opgelost: geen gegevens')).toBeTruthy()
    expect(screen.getByText('—')).toBeTruthy()
  })

  it('shows an error state', async () => {
    mockFetch([{ path: '/api/stats', status: 500, body: { message: 'boom' } }])
    await renderApp(<HubScreen />)

    expect(await screen.findByText(/kon de cijfers niet laden/i)).toBeTruthy()
  })
})
