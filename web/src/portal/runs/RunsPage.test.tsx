import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MANAGER as SOMEONE, VIEWER as NOBODY, renderWithAuth } from '../../test/auth'
import { mockFetch, type Route as Mock } from '../../test/fetch'
import { everywhere, withLevels } from '../company/fixtures'
import { page, run, running } from './fixtures'
import { RunsPage } from './RunsPage'
import { HINTS, RUN_WORLDS } from './runs'

/** Inside a department the level counts, not the role. */
const MANAGER = everywhere(SOMEONE, 'lead')
const VIEWER = everywhere(NOBODY, 'view')

const LIST = '/api/team-runs'
const list: Mock = { path: LIST, body: page([running, run({ uuid: 'bbbb-2', department: 'books', title: 'Opzet kookboek' })]) }
const Where = () => { const { pathname, search } = useLocation(); return <output data-testid="url">{pathname + search}</output> }
const renderPage = (entry = '/portal/runs') =>
  renderWithAuth(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/portal/runs" element={<RunsPage />} />
        <Route path="/portal/runs/:uuid" element={<p>pagina opdracht</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )

async function fill(user: ReturnType<typeof userEvent.setup>, department = 'Advertising') {
  await user.click(await screen.findByRole('radio', { name: department }))
  await user.type(screen.getByLabelText('Titel'), 'Winteractie')
  await user.type(screen.getByLabelText('Wat moet het team doen?'), 'Drie advertenties.')
}

afterEach(() => vi.unstubAllGlobals())

describe('RunsPage, the list', () => {
  it('shows every assignment with its department and state in words', async () => {
    mockFetch([MANAGER, list])
    renderPage()
    const rows = within(await screen.findByRole('list', { name: 'Opdrachten' })).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Advertising')
    expect(rows[0]).toHaveTextContent('bezig')
    expect(rows[1]).toHaveTextContent('wacht op jou')
    expect(within(rows[1]).getByRole('link', { name: 'Opzet kookboek' })).toHaveAttribute('href', '/portal/runs/bbbb-2')
    expect(screen.getByText('1 opdracht wacht op jou.')).toBeInTheDocument()
  })

  it('offers only the departments this person can open, and starts only where they may', async () => {
    const api = mockFetch([withLevels(SOMEONE, { ads: 'edit', books: 'view' }), list, { method: 'POST', path: LIST, status: 201, body: { data: run() } }])
    renderPage('/portal/runs?nieuw=books')
    const filter = await screen.findByRole('group', { name: 'Afdeling' })
    expect(within(filter).getAllByRole('button').map((b) => b.textContent)).toEqual(['Alle', 'Advertising', 'Boekverkoop'])
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('value') ?? (r as HTMLInputElement).value)).toHaveLength(1)
    expect(screen.getByText('1 opdracht wacht op een keuze.')).toBeInTheDocument()
    expect(api.callsTo(LIST, 'POST')).toHaveLength(0)
  })

  it('filters by department through the address', async () => {
    const api = mockFetch([MANAGER, list])
    const user = userEvent.setup()
    renderPage('/portal/runs?afdeling=books')
    expect(await screen.findByRole('button', { name: 'Boekverkoop' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(api.callsTo(LIST).at(-1)?.url).toBe(`${LIST}?department=books&page=1`))
    await user.click(screen.getByRole('button', { name: 'Alle' }))
    await waitFor(() => expect(api.callsTo(LIST).at(-1)?.url).toBe(`${LIST}?page=1`))
    expect(screen.getByTestId('url')).toHaveTextContent('/portal/runs')
  })

  it('has older pages, an empty state and an error state', async () => {
    const api = mockFetch([MANAGER, { path: /page=1/, body: page([run()], { last_page: 2 }) }, { path: /page=2/, body: page([run(), run({ uuid: 'cccc-3', title: 'Oud werk' })], { last_page: 2, current_page: 2 }) }])
    const user = userEvent.setup()
    const { unmount } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Oudere opdrachten' }))
    expect(await screen.findByRole('link', { name: 'Oud werk' })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Opdrachten' })).getAllByRole('listitem')).toHaveLength(2)
    expect(api.callsTo(LIST).length).toBeGreaterThan(1)
    unmount()

    mockFetch([VIEWER, { path: LIST, body: page([]) }])
    const second = renderPage('/portal/runs?afdeling=data')
    expect(await screen.findByText('Nog geen opdrachten voor Data-analyse en data science.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nieuwe opdracht' })).not.toBeInTheDocument()
    second.unmount()

    mockFetch([VIEWER, { path: LIST, status: 500, body: {} }])
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Laden lukte niet')
  })
})

describe('RunsPage, a new assignment', () => {
  it('helps with the brief per department, starts the team and goes to the page of the run', async () => {
    const api = mockFetch([MANAGER, list, { method: 'POST', path: LIST, status: 201, body: { data: run({ uuid: 'dddd-4', status: 'queued' }) } }])
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Nieuwe opdracht' }))
    expect(screen.getByRole('heading', { name: 'Nieuwe opdracht' })).toHaveFocus()
    expect(screen.getAllByRole('radio')).toHaveLength(8)
    expect(screen.queryByRole('radio', { name: /trading/i })).not.toBeInTheDocument()
    expect(screen.getByText(/Het kan niet op internet/)).toBeInTheDocument()

    await fill(user)
    expect(screen.getByText('bewijs voor elke claim die erin moet')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start het team' }))
    expect(await screen.findByText('pagina opdracht')).toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent('/portal/runs/dddd-4')
    expect(api.callsTo(LIST, 'POST')[0].body).toEqual({ department: 'ads', title: 'Winteractie', brief: 'Drie advertenties.' })
  })

  it('has a hint for every department that takes assignments', () => {
    for (const w of RUN_WORLDS) expect(HINTS[w.key as keyof typeof HINTS]).toHaveLength(3)
  })

  it('opens with the department from the address and names what is missing', async () => {
    const api = mockFetch([MANAGER, list])
    const user = userEvent.setup()
    renderPage('/portal/runs?nieuw=books')
    expect(await screen.findByRole('radio', { name: 'Boekverkoop' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Start het team' }))
    expect(screen.getByText('Geef de opdracht een titel.')).toBeInTheDocument()
    expect(screen.getByText('Schrijf wat het team moet doen.')).toBeInTheDocument()
    expect(screen.getByLabelText('Titel')).toHaveFocus()
    expect(api.callsTo(LIST, 'POST')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Sluiten' }))
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('shows that an agent is off, with the way to the team', async () => {
    mockFetch([MANAGER, list, { method: 'POST', path: LIST, status: 422, body: { message: 'x', errors: { department: ['De Maker van Advertising staat uit.'] } } }])
    const user = userEvent.setup()
    renderPage('/portal/runs?nieuw=')
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Start het team' }))
    expect(await screen.findByText(/De Maker van Advertising staat uit\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bekijk het team' })).toHaveAttribute('href', '/portal/company/ads/team')
    expect(screen.getByLabelText('Titel')).toHaveValue('Winteractie')
  })

  it('names the hourly limit', async () => {
    mockFetch([MANAGER, list, { method: 'POST', path: LIST, status: 429, body: { message: 'Too Many Attempts.' } }])
    const user = userEvent.setup()
    renderPage('/portal/runs?nieuw=')
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Start het team' }))
    expect(await screen.findByText(/10 opdrachten per uur/)).toBeInTheDocument()
  })

  const mine = { title: 'Winteractie', brief: 'Drie advertenties.' }
  it.each([
    ['arrived', [], [{ ...running, ...mine }], true],
    ['arrived and already failed', [], [{ ...running, ...mine, status: 'failed' as const }], true],
    ['did not arrive', [], [], false],
    ['did not arrive, next to an older one with the same text', [{ ...running, ...mine }], [{ ...running, ...mine }], false],
    ['did not arrive, next to a new one with another text', [], [{ ...running, title: mine.title }], false],
  ])('after a lost connection it sees that the assignment %s', async (_, before, after, arrived) => {
    const current: Mock = { path: LIST, body: page(before) }
    mockFetch([MANAGER, current])
    const inner = fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST') {
        current.body = page(after)
        throw new TypeError('Failed to fetch')
      }
      return inner(input, init)
    })
    const user = userEvent.setup()
    renderPage('/portal/runs?nieuw=')
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Start het team' }))
    if (arrived) expect(await screen.findByText('pagina opdracht')).toBeInTheDocument()
    else expect(await screen.findByText(/Er is niets gestart/)).toBeInTheDocument()
  })

  it('starts nothing when the server is already unreachable', async () => {
    const api = mockFetch([MANAGER, list])
    const user = userEvent.setup()
    renderPage('/portal/runs?nieuw=')
    await fill(user)
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    await user.click(screen.getByRole('button', { name: 'Start het team' }))
    expect(await screen.findByText(/Geen verbinding met de server\. Er is niets gestart/)).toBeInTheDocument()
    expect(api.callsTo(LIST, 'POST')).toHaveLength(0)
  })
})
