import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { OWNER, renderWithAuth } from '../test/auth'
import { mockFetch } from '../test/fetch'
import { UsersPage } from './UsersPage'

const team = { data: [{ id: 1, name: 'Demo Owner', email: 'owner@example.test', role: 'owner' }] }

describe('UsersPage', () => {
  it('lists the team with roles', async () => {
    mockFetch([OWNER, { path: '/api/users', body: team }])
    renderWithAuth(<UsersPage />)

    expect(await screen.findByText('owner@example.test')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Eigenaar')).toBeInTheDocument()
  })

  it('adds a team member with a role', async () => {
    const api = mockFetch([
      OWNER,
      { path: '/api/users', body: team },
      { method: 'POST', path: '/api/users', status: 201, body: { data: { id: 2, name: 'Mila', email: 'mila@example.test', role: 'manager' } } },
    ])
    const user = userEvent.setup()
    renderWithAuth(<UsersPage />)

    await user.type(await screen.findByLabelText('Naam'), 'Mila')
    await user.type(screen.getByLabelText('E-mail'), 'mila@example.test')
    await user.type(screen.getByLabelText('Tijdelijk wachtwoord'), 'Lange-Wachtzin-2026')
    await user.selectOptions(screen.getByLabelText('Rol'), 'manager')
    await user.click(screen.getByRole('button', { name: /toevoegen/i }))

    await waitFor(() => expect(api.callsTo('/api/users', 'POST')).toHaveLength(1))
    expect(api.callsTo('/api/users', 'POST')[0].body).toEqual({ name: 'Mila', email: 'mila@example.test', password: 'Lange-Wachtzin-2026', role: 'manager' })
  })

  it('changes a role', async () => {
    const api = mockFetch([
      OWNER,
      { path: '/api/users', body: { data: [...team.data, { id: 2, name: 'Mila', email: 'mila@example.test', role: 'viewer' }] } },
      { method: 'PATCH', path: '/api/users/2', body: { data: { id: 2, role: 'director' } } },
    ])
    const user = userEvent.setup()
    renderWithAuth(<UsersPage />)

    await user.selectOptions(await screen.findByLabelText('Rol van mila@example.test'), 'director')

    await waitFor(() => expect(api.callsTo('/api/users/2', 'PATCH')[0]?.body).toEqual({ role: 'director' }))
  })
})
