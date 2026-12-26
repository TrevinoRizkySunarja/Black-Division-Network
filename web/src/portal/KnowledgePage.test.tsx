import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OWNER, renderWithAuth } from '../test/auth'
import { mockFetch } from '../test/fetch'
import { KnowledgePage } from './KnowledgePage'
import { forgetKeptWork } from './useLeaveGuard'

const entry = (id: number, title: string) => ({ id, title, body: 'Tekst.', category: 'faq', is_active: true, department: null })
const LIST = { path: '/api/knowledge', body: { data: [entry(1, 'Een'), entry(2, 'Twee')], total: 2 } }
const show = () => renderWithAuth(<MemoryRouter><KnowledgePage /></MemoryRouter>)

beforeEach(forgetKeptWork)
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('KnowledgePage', () => {
  it('offers every knowledge category of the API, contracts included', async () => {
    mockFetch([OWNER, { path: '/api/knowledge', body: { data: [], total: 0 } }])
    renderWithAuth(<MemoryRouter><KnowledgePage /></MemoryRouter>)
    const options = await screen.findAllByRole('option')
    const labels = options.map((o) => o.textContent)
    for (const label of ['FAQ', 'Prijzen', 'Beleid', 'Werkwijze', 'Toon', 'Contract']) expect(labels).toContain(label)
  })

  it('asks before typed text makes room for another entry or is cancelled', async () => {
    mockFetch([OWNER, LIST])
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: 'Bewerk Een' }))
    expect(ask).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('Titel'), ' en meer')
    await user.click(screen.getByRole('button', { name: 'Bewerk Twee' }))
    await user.click(screen.getByRole('button', { name: 'Annuleer' }))
    expect(ask).toHaveBeenCalledTimes(2)
    expect(screen.getByLabelText('Titel')).toHaveValue('Een en meer')
    ask.mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Bewerk Twee' }))
    expect(screen.getByLabelText('Titel')).toHaveValue('Twee')
  })

  it('has unsaved text again on return', async () => {
    mockFetch([OWNER, LIST])
    const user = userEvent.setup()
    const { unmount } = show()
    await user.click(await screen.findByRole('button', { name: 'Bewerk Een' }))
    await user.type(screen.getByLabelText('Tekst'), ' Half af')
    unmount()
    show()
    expect(await screen.findByLabelText('Tekst')).toHaveValue('Tekst. Half af')
    expect(screen.getByRole('heading', { name: 'Bewerk #1' })).toBeInTheDocument()
    expect(screen.getByText(/Het staat er weer/)).toBeInTheDocument()
  })

  it('keeps what is typed while it saves, on the entry that was just made', async () => {
    const api = mockFetch([
      OWNER, LIST, { method: 'POST', path: '/api/knowledge', status: 201, body: { data: { ...entry(3, 'Drie'), body: 'Begin' } } },
      { method: 'PUT', path: '/api/knowledge/3', body: { data: entry(3, 'Drie') } },
    ])
    const answer = fetch
    let go = () => {}
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      if (init?.method === 'POST') await new Promise<void>((done) => { go = done })
      return answer(input, init)
    })
    const user = userEvent.setup()
    show()
    await screen.findByText('Een')
    await user.type(screen.getByLabelText('Titel'), 'Drie')
    await user.type(screen.getByLabelText('Tekst'), 'Begin')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    await user.type(screen.getByLabelText('Tekst'), ' en verder')
    go()
    expect(await screen.findByRole('heading', { name: 'Bewerk #3' })).toBeInTheDocument()
    expect(screen.getByLabelText('Tekst')).toHaveValue('Begin en verder')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    await waitFor(() => expect(api.callsTo('/api/knowledge/3', 'PUT')[0]?.body).toMatchObject({ title: 'Drie', body: 'Begin en verder' }))
    await waitFor(() => expect(screen.getByLabelText('Tekst')).toHaveValue(''))
  })
})
