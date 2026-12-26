import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MANAGER as SOMEONE, VIEWER as NOBODY, renderWithAuth } from '../../test/auth'
import { mockFetch, type Route as Mock } from '../../test/fetch'
import { everywhere } from '../company/fixtures'
import type { Run } from '../types'
import { revised, run, running, step } from './fixtures'
import { RunPage } from './RunPage'

/** Inside a department the level counts, not the role. */
const MANAGER = everywhere(SOMEONE, 'lead')
const VIEWER = everywhere(NOBODY, 'view')

const PATH = '/api/team-runs/aaaa-1'
const get = (data: Run, once = false): Mock => ({ path: PATH, body: { data }, once })
const renderPage = () =>
  renderWithAuth(
    <MemoryRouter initialEntries={['/portal/runs/aaaa-1']}>
      <Routes><Route path="/portal/runs/:uuid" element={<RunPage />} /></Routes>
    </MemoryRouter>,
  )
const setVisible = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
  fireEvent(document, new Event('visibilitychange'))
}
const lost = (match: (url: string, method: string) => boolean, inner = fetch) =>
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if (match(String(input), init?.method ?? 'GET')) throw new TypeError('Failed to fetch')
    return inner(input, init)
  })

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'visibilityState')
  vi.unstubAllGlobals()
})

describe('RunPage, while the team works', () => {
  it('shows who has the job now and keeps asking every 3 seconds until it is done', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = mockFetch([VIEWER, get(running, true), get(run())])
    renderPage()

    expect(await screen.findByText('Stap 2 van 5: de Predictor is bezig.')).toHaveAttribute('role', 'status')
    const team = screen.getByRole('list', { name: 'Het team' })
    expect(within(team).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Trackerklaar', 'Predictorbezig', 'Commanderwacht', 'Makerwacht', 'Reflectorwacht'])
    expect(screen.queryByRole('button', { name: 'Goedkeuren' })).not.toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(3_100))
    expect(await screen.findByText('Het team is klaar. Het resultaat wacht op wie deze afdeling leidt.')).toBeInTheDocument()
    expect(api.callsTo(PATH)).toHaveLength(2)
    await act(() => vi.advanceTimersByTimeAsync(12_000))
    expect(api.callsTo(PATH)).toHaveLength(2)
  })

  it('stops asking while the page is hidden, and looks at once when it is back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = mockFetch([VIEWER, get(running)])
    renderPage()
    await screen.findByText(/Stap 2 van 5/)

    act(() => setVisible('hidden'))
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(api.callsTo(PATH)).toHaveLength(1)
    await act(async () => setVisible('visible'))
    expect(api.callsTo(PATH)).toHaveLength(2)
  })

  it('says when the connection is gone, keeps the last state, and recovers', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = mockFetch([VIEWER, get(running, true), { path: PATH, status: 502, body: {}, once: true }, get(run())])
    renderPage()
    await screen.findByText(/Stap 2 van 5/)

    await act(() => vi.advanceTimersByTimeAsync(3_100))
    expect(await screen.findByText(/geen verbinding\. dit is de laatst bekende stand/i)).toBeInTheDocument()
    expect(screen.getByText(/Stap 2 van 5/)).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(3_100))
    expect(await screen.findByRole('button', { name: 'Kopieer tekst' })).toBeInTheDocument()
    expect(api.callsTo(PATH)).toHaveLength(3)
  })
})

describe('RunPage, the result', () => {
  it('shows the result as text, every step, the verdict and the revision', async () => {
    mockFetch([MANAGER, get(revised)])
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole('heading', { level: 3, name: 'Drie advertenties' })).toBeInTheDocument()
    expect(screen.getByText('De Reflector stuurde het werk één keer terug naar de Maker.')).toBeInTheDocument()
    expect(within(screen.getByRole('listitem', { name: 'Reflector' })).getByText('stuurt terug')).toBeInTheDocument()
    expect(within(screen.getByRole('listitem', { name: 'Reflector, tweede controle' })).getByText('akkoord')).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: 'Maker, herziening' })).toBeInTheDocument()

    const tracker = screen.getByRole('listitem', { name: 'Tracker' })
    await user.click(within(tracker).getAllByText('Uitkomst van stap 1.')[0])
    expect(within(tracker).getByRole('group')).toHaveAttribute('open')
  })

  it('copies the text of the result, and says so when that fails', async () => {
    mockFetch([MANAGER, get(run())])
    const user = userEvent.setup()
    renderPage()
    const button = await screen.findByRole('button', { name: 'Kopieer tekst' })
    await user.click(button)
    expect(await screen.findByText('Gekopieerd')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(run().result)

    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    await user.click(button)
    expect(await screen.findByText(/Kopiëren lukte niet/)).toBeInTheDocument()
  })

  it('approves, says that nothing was sent, and shows the state of the server', async () => {
    const api = mockFetch([MANAGER, get(run(), true), { method: 'POST', path: `${PATH}/approve`, body: { data: {} } }, get(run({ status: 'approved' }))])
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText(/Goedkeuren verstuurt en publiceert niets/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Goedkeuren' }))
    expect(await screen.findByText(/Er is niets verstuurd: het resultaat staat hieronder klaar/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Goedkeuren' })).not.toBeInTheDocument()
    expect(api.callsTo(`${PATH}/approve`, 'POST')).toHaveLength(1)
  })

  it('rejects only with a reason', async () => {
    const api = mockFetch([MANAGER, get(run(), true), { method: 'POST', path: `${PATH}/reject`, body: { data: {} } }, get(run({ status: 'rejected', decision_note: 'Te schreeuwerig' }))])
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Afwijzen' }))
    expect(screen.getByLabelText('Waarom niet?')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Bevestig afwijzen' })).toBeDisabled()
    await user.type(screen.getByLabelText('Waarom niet?'), 'Te schreeuwerig')
    await user.click(screen.getByRole('button', { name: 'Bevestig afwijzen' }))
    expect(await screen.findByText('Afgewezen. Je reden is bewaard.')).toBeInTheDocument()
    expect(screen.getByText('Reden: Te schreeuwerig')).toBeInTheDocument()
    expect(api.callsTo(`${PATH}/reject`, 'POST')[0].body).toEqual({ reason: 'Te schreeuwerig' })
  })

  it('reads the true state again after a 409', async () => {
    mockFetch([MANAGER, get(run(), true), { method: 'POST', path: `${PATH}/approve`, status: 409, body: { message: 'x' } }, get(run({ status: 'rejected' }))])
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Goedkeuren' }))
    expect(await screen.findByText('Deze opdracht wachtte niet meer op jou. De stand is nu: afgewezen.')).toBeInTheDocument()
  })

  it.each([
    ['approved', /maar je keuze is aangekomen/],
    ['review', /Je keuze is niet aangekomen/],
  ] as const)('after a lost connection it tells what the server has: %s', async (status, text) => {
    mockFetch([MANAGER, get(run(), true), get(run({ status }))])
    lost((_, method) => method === 'POST')
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Goedkeuren' }))
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('admits that it does not know when the state cannot be read either', async () => {
    mockFetch([MANAGER, get(run(), true)])
    lost((_, method) => method === 'POST')
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Goedkeuren' }))
    expect(await screen.findByText(/We weten niet of je keuze is aangekomen/)).toBeInTheDocument()
  })

  it('warns when the Reflector is still not satisfied', async () => {
    mockFetch([MANAGER, get(run({ steps: [step(1), step(2), step(3), step(4), step(5, 'done', { verdict: 'revise' }), step(6, 'done', { role: 'maker' }), step(7, 'done', { role: 'reflector', verdict: 'revise' })] }))])
    renderPage()
    expect(await screen.findByText(/ook na de herziening niet tevreden/)).toBeInTheDocument()
  })

  it('leaves the choice to those who may make it', async () => {
    mockFetch([VIEWER, get(run())])
    renderPage()
    expect(await screen.findByText(/goedkeuren of afwijzen doet wie deze afdeling leidt/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Goedkeuren' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'De keuze' })).toBeInTheDocument()
    expect(screen.getByText('wacht op een keuze')).toBeInTheDocument()
    expect(screen.queryByText(/wacht op jou/)).not.toBeInTheDocument()
  })

  it('shows why it failed and offers a new try with the same text', async () => {
    mockFetch([MANAGER, get(run({ status: 'failed', result: null, error: 'Het team gaf 15 minuten geen antwoord.', steps: [step(1), step(2, 'running')] }))])
    renderPage()
    expect(await screen.findByText('Het team gaf 15 minuten geen antwoord.')).toBeInTheDocument()
    expect(within(screen.getByRole('listitem', { name: 'Predictor' })).getByText('gestopt')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nieuwe opdracht met deze tekst' })).toHaveAttribute('href', '/portal/company/ads/runs?nieuw')
  })

  it('says so when the assignment does not exist', async () => {
    mockFetch([VIEWER])
    renderPage()
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Deze opdracht bestaat niet'))
  })
})
