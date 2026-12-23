import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { setRequestTimeout } from '../src/lib/api'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { LoginScreen } from '../src/screens/LoginScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }))

describe('LoginScreen', () => {
  it('stores the token and navigates to the inbox', async () => {
    const api = mockFetch([{ method: 'POST', path: '/api/auth/token', body: { token: '1|abc' } }])
    await renderApp(<LoginScreen />)

    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'owner@example.test')
    await fireEvent.changeText(screen.getByLabelText('Wachtwoord'), 'password')
    await fireEvent.press(screen.getByRole('button', { name: /inloggen/i }))

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'))
    expect(await SecureStore.getItemAsync('bd_token')).toBe('1|abc')
    expect(api.callsTo('/api/auth/token', 'POST')[0].body).toEqual({ email: 'owner@example.test', password: 'password', device_name: 'expo' })
  })

  it('shows an error on 422', async () => {
    mockFetch([{ method: 'POST', path: '/api/auth/token', status: 422, body: { message: 'x', errors: { email: ['Deze gegevens kloppen niet.'] } } }])
    await renderApp(<LoginScreen />)

    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'owner@example.test')
    await fireEvent.changeText(screen.getByLabelText('Wachtwoord'), 'fout')
    await fireEvent.press(screen.getByRole('button', { name: /inloggen/i }))

    expect(await screen.findByText('Deze gegevens kloppen niet.')).toBeTruthy()
    expect(await SecureStore.getItemAsync('bd_token')).toBeNull()
  })
})

const abortError = () => Object.assign(new Error('aborted'), { name: 'AbortError' })

async function logIn() {
  await renderApp(<LoginScreen />)
  await fireEvent.changeText(screen.getByLabelText('E-mail'), 'owner@example.test')
  await fireEvent.changeText(screen.getByLabelText('Wachtwoord'), 'password')
  await fireEvent.press(screen.getByRole('button', { name: /inloggen/i }))
}

describe('network time-out', () => {
  // The app waits 15 s; the tests shorten that to 50 ms and always put it back, also when a test fails.
  beforeEach(() => setRequestTimeout(50))
  afterEach(() => setRequestTimeout(15_000))

  it('stops waiting when the server does not answer and says it is unreachable', async () => {
    global.fetch = jest.fn(
      (_url: string, init: RequestInit = {}) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(abortError()))
        }),
    ) as unknown as typeof fetch

    await logIn()

    expect(await screen.findByText('Server niet bereikbaar.')).toBeTruthy()
  })

  it('also stops waiting when the server sends headers and then stalls', async () => {
    global.fetch = jest.fn(async (_url: string, init: RequestInit = {}) => ({
      status: 200,
      ok: true,
      text: () => new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(abortError()))),
    })) as unknown as typeof fetch

    await logIn()

    expect(await screen.findByText('Server niet bereikbaar.')).toBeTruthy()
  })
})

describe('keyboard', () => {
  it('logs in with the enter key on the password field', async () => {
    const api = mockFetch([{ method: 'POST', path: '/api/auth/token', body: { token: '1|abc' } }])
    await renderApp(<LoginScreen />)
    await fireEvent(screen.getByLabelText('Wachtwoord'), 'submitEditing')
    expect(api.callsTo('/api/auth/token', 'POST')).toHaveLength(0) // nothing filled in yet

    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'owner@example.test')
    await fireEvent.changeText(screen.getByLabelText('Wachtwoord'), 'password')
    await fireEvent(screen.getByLabelText('Wachtwoord'), 'submitEditing')
    await waitFor(() => expect(api.callsTo('/api/auth/token', 'POST')).toHaveLength(1))
  })
})
