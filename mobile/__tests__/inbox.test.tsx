import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as Haptics from 'expo-haptics'
import * as SecureStore from 'expo-secure-store'
import { InboxScreen } from '../src/screens/InboxScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }))

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}))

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

  it('announces the outcome and errors to screen readers', async () => {
    mockFetch([OWNER, { path: '/api/actions', body: list }, { method: 'POST', path: '/api/actions/5/approve', status: 500, body: {} }])
    const first = await renderApp(<InboxScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: /goedkeuren/i }))
    expect((await screen.findByText('Dat lukte niet.')).props.accessibilityLiveRegion).toBe('polite')
    await first.unmount()

    mockFetch([OWNER, { path: '/api/actions', body: list }, { method: 'POST', path: '/api/actions/5/approve', status: 409, body: {} }])
    await renderApp(<InboxScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: /goedkeuren/i }))
    expect((await screen.findByText(/al afgehandeld/i)).props.accessibilityLiveRegion).toBe('polite')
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

  it('shows who an email goes to before approving', async () => {
    const email = { id: 9, type: 'email_reply', status: 'pending', proposed_by: 'commander', reason: null, created_at: '2026-12-15T08:00:00Z',
      payload: { to: 'klant@example.test', subject: 'Re: je bericht', suggested_reply: 'Dag!' } }
    mockFetch([OWNER, { path: '/api/actions', body: { data: [email], total: 1 } }])
    await renderApp(<InboxScreen />)

    expect(await screen.findByText(/aan: klant@example.test/i)).toBeTruthy()
  })

  it('a FAQ suggestion starts empty with the hint as placeholder', async () => {
    const kb = { id: 8, type: 'kb_suggestion', status: 'pending', proposed_by: 'commander', reason: 'asked 3 times', created_at: '2026-12-15T08:00:00Z',
      payload: { title: 'Weekend?', body: '', hint: 'Deze vraag kwam 3 keer binnen zonder antwoord.' } }
    mockFetch([OWNER, { path: '/api/actions', body: { data: [kb], total: 1 } }])
    await renderApp(<InboxScreen />)

    const input = await screen.findByLabelText('Antwoord')
    expect(input.props.value).toBe('')
    expect(input.props.placeholder).toBe('Deze vraag kwam 3 keer binnen zonder antwoord.')
  })
})

describe('InboxScreen nav row', () => {
  it('links Bedrijf and Trading in a row that scrolls horizontally', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } }
    router.push.mockClear()
    mockFetch([VIEWER, { path: '/api/actions', body: list }])
    await renderApp(<InboxScreen />)

    // Eight links do not fit a 1080-px (about 411 dp) phone; the row must scroll instead of wrapping or clipping.
    expect(screen.getByTestId('nav-row').props.horizontal).toBe(true)
    for (const [name, href] of [['Rapport', '/report'], ['Opdrachten', '/runs'], ['Hub', '/hub'], ['Activiteit', '/activity'], ['Formulieren', '/forms'], ['Voorstellen', '/documents'], ['Bedrijf', '/company'], ['Trading', '/trading']]) {
      await fireEvent.press(screen.getByRole('link', { name }))
      expect(router.push).toHaveBeenLastCalledWith(href)
    }
    expect(await screen.findByText('Ik wil mijn geld terug')).toBeTruthy()
  })
})

describe('InboxScreen haptics', () => {
  beforeEach(() => jest.mocked(Haptics.notificationAsync).mockClear())
  const approveRoute = { method: 'POST', path: '/api/actions/5/approve', body: { data: { ...handoff, status: 'done' } } }

  it('confirms an approval once it went through', async () => {
    mockFetch([OWNER, { path: '/api/actions', body: list }, approveRoute])
    await renderApp(<InboxScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: /goedkeuren/i }))

    expect(await screen.findByText('Goedgekeurd en verstuurd.')).toBeTruthy()
    expect(jest.mocked(Haptics.notificationAsync).mock.calls).toEqual([['success']])
  })

  it('gives a different signal for a rejection, and none before it is confirmed', async () => {
    mockFetch([OWNER, { path: '/api/actions', body: list }, { method: 'POST', path: '/api/actions/5/reject', body: { data: { ...handoff, status: 'rejected' } } }])
    await renderApp(<InboxScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Afwijzen' }))
    await fireEvent.changeText(screen.getByLabelText('Reden'), 'Klopt niet')
    expect(Haptics.notificationAsync).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole('button', { name: 'Bevestig afwijzen' }))

    expect(await screen.findByText('Afgewezen.')).toBeTruthy()
    expect(jest.mocked(Haptics.notificationAsync).mock.calls).toEqual([['warning']])
  })

  it('stays still when the server refuses, and still approves on a phone without a vibration motor', async () => {
    mockFetch([OWNER, { path: '/api/actions', body: list }, { ...approveRoute, status: 500, body: {} }])
    const first = await renderApp(<InboxScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: /goedkeuren/i }))
    expect(await screen.findByText('Dat lukte niet.')).toBeTruthy()
    expect(Haptics.notificationAsync).not.toHaveBeenCalled()
    await first.unmount()

    jest.mocked(Haptics.notificationAsync).mockRejectedValueOnce(new Error('unavailable'))
    mockFetch([OWNER, { path: '/api/actions', body: list }, approveRoute])
    await renderApp(<InboxScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: /goedkeuren/i }))
    expect(await screen.findByText('Goedgekeurd en verstuurd.')).toBeTruthy()
  })
})
