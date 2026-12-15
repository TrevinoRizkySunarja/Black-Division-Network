import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockFetch } from '../test/fetch'
import { ChatWidget } from './ChatWidget'

const config = { business_name: 'Fietsfix Noord', greeting: 'Hoi! Waarmee kan ik je helpen?', primary_color: '#C2410C', language: 'nl' }

function setup(fakeTimers = false) {
  const user = userEvent.setup(fakeTimers ? { advanceTimers: vi.advanceTimersByTime } : {})
  render(<ChatWidget widgetKey="k" defaultOpen />)
  return user
}

afterEach(() => vi.useRealTimers())

describe('ChatWidget', () => {
  it('disables send for blank input', async () => {
    mockFetch([{ path: '/api/widget/config', body: config }])
    const user = setup()
    const send = await screen.findByRole('button', { name: /verstuur/i })
    expect(send).toBeDisabled()
    await user.type(screen.getByLabelText(/bericht/i), '   ')
    expect(send).toBeDisabled()
  })

  it('shows the greeting and the bot reply after send', async () => {
    const api = mockFetch([
      { path: '/api/widget/config', body: config },
      { method: 'POST', path: '/api/chat', body: { conversation_id: 7, status: 'answered', reply: 'We zijn open van 09:00 tot 18:00.', show_handoff_form: false } },
    ])
    const user = setup()
    expect(await screen.findByText('Hoi! Waarmee kan ik je helpen?')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/bericht/i), 'Wanneer open?')
    await user.click(screen.getByRole('button', { name: /verstuur/i }))

    expect(await screen.findByText('We zijn open van 09:00 tot 18:00.')).toBeInTheDocument()
    expect(screen.getByText('Wanneer open?')).toBeInTheDocument()
    const body = api.callsTo('/api/chat', 'POST')[0].body as Record<string, string>
    expect(body).toMatchObject({ key: 'k', message: 'Wanneer open?' })
    expect(body.session_id).toMatch(/^[A-Za-z0-9-]{16,64}$/)
  })

  it('shows the handoff form when the api says show_handoff_form', async () => {
    mockFetch([
      { path: '/api/widget/config', body: config },
      { method: 'POST', path: '/api/chat', body: { conversation_id: 7, status: 'handoff', reply: 'Een collega kijkt mee.', show_handoff_form: true } },
    ])
    const user = setup()
    await user.type(await screen.findByLabelText(/bericht/i), 'geld terug')
    await user.click(screen.getByRole('button', { name: /verstuur/i }))

    expect(await screen.findByRole('form', { name: /gegevens/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/naam/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/e-mail/i)).toBeInTheDocument()
  })

  it('handoff form needs consent before it posts', async () => {
    const api = mockFetch([
      { path: '/api/widget/config', body: config },
      { method: 'POST', path: '/api/chat', body: { conversation_id: 7, status: 'handoff', reply: 'Een collega kijkt mee.', show_handoff_form: true } },
      { method: 'POST', path: '/api/chat/7/contact', body: { ok: true } },
    ])
    const user = setup()
    await user.type(await screen.findByLabelText(/bericht/i), 'geld terug')
    await user.click(screen.getByRole('button', { name: /verstuur/i }))
    await user.type(await screen.findByLabelText(/naam/i), 'Sam')
    await user.type(screen.getByLabelText(/e-mail/i), 'sam@example.test')

    const submit = screen.getByRole('button', { name: /doorsturen/i })
    expect(submit).toBeDisabled()
    await user.click(screen.getByLabelText(/toestemming/i))
    await user.click(submit)

    expect(await screen.findByText(/bedankt/i)).toBeInTheDocument()
    expect(api.callsTo('/api/chat/7/contact', 'POST')[0].body).toMatchObject({ name: 'Sam', email: 'sam@example.test', consent: true, key: 'k' })
  })

  it('polls only while a handoff is pending and shows the owner reply', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = mockFetch([
      { path: '/api/widget/config', body: config },
      { method: 'POST', path: '/api/chat', body: { conversation_id: 7, status: 'handoff', reply: 'Een collega kijkt mee.', show_handoff_form: false } },
      { path: /\/api\/chat\/7\/messages/, body: { data: [{ id: 3, role: 'bot', text: 'Een collega kijkt mee.' }, { id: 4, role: 'owner', text: 'Hoi Sam, we regelen het.' }] } },
    ])
    const user = setup(true)
    await screen.findByText('Hoi! Waarmee kan ik je helpen?')

    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(api.calls.filter((c) => c.url.includes('/messages'))).toHaveLength(0)

    await user.type(screen.getByLabelText(/bericht/i), 'geld terug')
    await user.click(screen.getByRole('button', { name: /verstuur/i }))
    await screen.findByText('Een collega kijkt mee.')

    await act(() => vi.advanceTimersByTimeAsync(10_000))
    await waitFor(() => expect(api.calls.filter((c) => c.url.includes('/messages'))).toHaveLength(1))
    expect(await screen.findByText('Hoi Sam, we regelen het.')).toBeInTheDocument()
    expect(screen.getAllByText('Een collega kijkt mee.')).toHaveLength(1)
  })
})
