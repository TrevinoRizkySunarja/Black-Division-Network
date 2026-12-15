import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { mockFetch } from '../test/fetch'
import { AuthProvider } from './auth'
import { LoginPage } from './LoginPage'

function renderLogin() {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/portal/login']}>
        <Routes>
          <Route path="/portal/login" element={<LoginPage />} />
          <Route path="/portal" element={<p>INBOX</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

describe('LoginPage', () => {
  it('redirects to the inbox on success', async () => {
    mockFetch([
      { path: '/api/me', status: 401, body: { message: 'Unauthenticated.' }, once: true },
      { path: '/api/me', body: { id: 1, name: 'Demo Owner', email: 'owner@example.test' } },
      { path: '/sanctum/csrf-cookie', status: 204 },
      { method: 'POST', path: '/login', status: 204 },
    ])
    const user = userEvent.setup()
    renderLogin()

    await user.type(await screen.findByLabelText(/e-mail/i), 'owner@example.test')
    await user.type(screen.getByLabelText(/wachtwoord/i), 'password')
    await user.click(screen.getByRole('button', { name: /inloggen/i }))

    expect(await screen.findByText('INBOX')).toBeInTheDocument()
  })

  it('shows an error on 422', async () => {
    mockFetch([
      { path: '/api/me', status: 401, body: { message: 'Unauthenticated.' } },
      { path: '/sanctum/csrf-cookie', status: 204 },
      { method: 'POST', path: '/login', status: 422, body: { message: 'x', errors: { email: ['Deze gegevens kloppen niet.'] } } },
    ])
    const user = userEvent.setup()
    renderLogin()

    await user.type(await screen.findByLabelText(/e-mail/i), 'owner@example.test')
    await user.type(screen.getByLabelText(/wachtwoord/i), 'fout')
    await user.click(screen.getByRole('button', { name: /inloggen/i }))

    expect(await screen.findByText('Deze gegevens kloppen niet.')).toBeInTheDocument()
  })
})
