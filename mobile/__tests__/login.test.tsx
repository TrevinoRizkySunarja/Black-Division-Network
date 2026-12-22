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

describe('network time-out', () => {
  it('stops waiting after 15 s and says the server is unreachable', async () => {
    setRequestTimeout(50)
    global.fetch = jest.fn(
      (_url: string, init: RequestInit = {}) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
        }),
    ) as unknown as typeof fetch
    await renderApp(<LoginScreen />)

    await fireEvent.changeText(screen.getByLabelText('E-mail'), 'owner@example.test')
    await fireEvent.changeText(screen.getByLabelText('Wachtwoord'), 'password')
    await fireEvent.press(screen.getByRole('button', { name: /inloggen/i }))

    expect(await screen.findByText('Server niet bereikbaar.')).toBeTruthy()
    setRequestTimeout(15_000)
  })
})
