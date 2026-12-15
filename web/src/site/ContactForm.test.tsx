import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockFetch } from '../test/fetch'
import { ContactForm } from './ContactForm'

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/naam/i), 'Sam')
  await user.type(screen.getByLabelText(/e-mail/i), 'sam@example.test')
  await user.type(screen.getByLabelText(/bericht/i), 'Kunnen jullie mijn remmen nakijken?')
}

describe('ContactForm', () => {
  it('blocks submit without consent', async () => {
    const api = mockFetch([{ method: 'POST', path: '/api/contact', status: 201, body: { ok: true } }])
    const user = userEvent.setup()
    render(<ContactForm />)
    await fill(user)

    await user.click(screen.getByRole('button', { name: /versturen/i }))

    expect(screen.getByText(/geef toestemming/i)).toBeInTheDocument()
    expect(api.callsTo('/api/contact', 'POST')).toHaveLength(0)
  })

  it('shows success after 201', async () => {
    const api = mockFetch([{ method: 'POST', path: '/api/contact', status: 201, body: { ok: true } }])
    const user = userEvent.setup()
    render(<ContactForm />)
    await fill(user)
    await user.click(screen.getByLabelText(/toestemming/i))
    await user.click(screen.getByRole('button', { name: /versturen/i }))

    expect(await screen.findByText(/we hebben je bericht ontvangen/i)).toBeInTheDocument()
    expect(api.callsTo('/api/contact', 'POST')[0].body).toEqual({
      name: 'Sam', email: 'sam@example.test', message: 'Kunnen jullie mijn remmen nakijken?', consent: true,
    })
  })

  it('shows field errors after 422', async () => {
    mockFetch([{ method: 'POST', path: '/api/contact', status: 422, body: { message: 'invalid', errors: { email: ['Het e-mailadres is ongeldig.'] } } }])
    const user = userEvent.setup()
    render(<ContactForm />)
    await fill(user)
    await user.click(screen.getByLabelText(/toestemming/i))
    await user.click(screen.getByRole('button', { name: /versturen/i }))

    expect(await screen.findByText('Het e-mailadres is ongeldig.')).toBeInTheDocument()
  })
})
