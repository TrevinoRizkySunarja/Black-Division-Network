import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DIRECTOR, MANAGER, OWNER, VIEWER } from '../../../test/auth'
import { mockFetch, type Route } from '../../../test/fetch'
import { page, run } from '../../runs/fixtures'
import { forgetKeptWork } from '../../useLeaveGuard'
import { DISCLAIMER } from '../labels'
import { admin, ads, chatbots, company, inside, trading, tradingTeam } from '../fixtures'
import { renderPortal, withLevels } from './testing'

const editor = withLevels(MANAGER, { ads: 'edit', books: 'view' })
const reader = withLevels(VIEWER, { ads: 'view' })
const detail = (extra: object = {}): Route => ({ path: '/api/departments/ads', body: { ...ads, ...extra } })
const RUNS: Route = { path: '/api/team-runs', body: page([run({ uuid: 'r1', title: 'Winteractie' })]) }
const COMPANY: Route = { path: '/api/company', body: company }

const tabs = () => within(screen.getByRole('navigation', { name: 'Onderdelen van Advertising' })).getAllByRole('link').map((l) => l.textContent?.replace(/\d.*$/, '').trim())
const row = (name: string) => screen.getByRole('listitem', { name })

vi.setConfig({ testTimeout: 20_000 }) // whole pages with a lot of typing: slow on a busy computer
beforeEach(() => { vi.stubGlobal('scrollTo', vi.fn()); forgetKeptWork() })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('the section of a department', () => {
  it('has its tabs as addresses, with Toegang only for who hands out levels', async () => {
    mockFetch([OWNER, detail(), RUNS, COMPANY])
    const { unmount } = renderPortal('/portal/company/ads')
    expect(await screen.findByRole('heading', { level: 1, name: 'Advertising' })).toBeInTheDocument()
    await screen.findByRole('heading', { name: 'Handboek' })
    expect(tabs()).toEqual(['Overzicht', 'Team', 'Opdrachten', 'Bord', 'Kennis', 'Website', 'Toegang'])
    const nav = screen.getByRole('navigation', { name: 'Onderdelen van Advertising' })
    expect(within(nav).getByRole('link', { name: 'Overzicht' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Bord' })).toHaveAttribute('href', '/portal/company/ads/board')
    unmount()

    mockFetch([editor, detail({ access: 'edit' }), RUNS, COMPANY])
    renderPortal('/portal/company/ads')
    await screen.findByRole('heading', { name: 'Handboek' })
    expect(tabs()).not.toContain('Toegang')
  })

  it('goes from tab to tab without asking for the department again, and names the tab in the title', async () => {
    const api = mockFetch([OWNER, detail(), RUNS, COMPANY])
    const user = userEvent.setup()
    renderPortal('/portal/company/ads')
    const nav = await screen.findByRole('navigation', { name: 'Onderdelen van Advertising' })
    await user.click(within(nav).getByRole('link', { name: 'Team' }))
    expect(await screen.findByRole('region', { name: 'Het team' })).toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent('/portal/company/ads/team')
    expect(api.callsTo('/api/departments/ads')).toHaveLength(1)
    await waitFor(() => expect(document.title).toMatch(/^Team, Advertising/))
  })

  it('trading has the desk and the lab instead of assignments, always on paper', async () => {
    mockFetch([OWNER, { path: '/api/departments/trading', body: tradingTeam }, { path: '/api/trading', body: trading }, COMPANY])
    renderPortal('/portal/company/trading/desk')
    const nav = await screen.findByRole('navigation', { name: 'Onderdelen van Trading (papier)' })
    const names = within(nav).getAllByRole('link').map((l) => l.textContent)
    expect(names).toEqual(['Overzicht', 'Team', 'Desk', 'Lab', 'Pilot', 'Tests', 'Leren', 'Bord', 'Kennis', 'Website', 'Toegang'])
    expect(await screen.findByTestId('tile-equity')).toBeInTheDocument()
    expect(screen.getAllByRole('note', { name: 'Papier' })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it.each(['', '/desk', '/lab', '/lab/ema', '/board', '/website'])('shows the PAPIER banner and the disclaimer at trading%s, before the data and without it', async (tab) => {
    mockFetch([OWNER, { path: '/api/departments/trading', status: 500, body: {} }])
    renderPortal(`/portal/company/trading${tab}`)
    expect(await screen.findByRole('note', { name: 'Papier' })).toHaveTextContent(DISCLAIMER)
    expect(await screen.findByRole('alert')).toHaveTextContent('Laden lukte niet')
    expect(screen.getByRole('note', { name: 'Papier' })).toHaveTextContent('PAPIER')
  })

  it.each([
    ['/portal/trading', '/portal/company/trading/desk'],
    ['/portal/trading/lab', '/portal/company/trading/lab'],
    ['/portal/trading/lab?paar=BTC%2FEUR', '/portal/company/trading/lab?paar=BTC%2FEUR'],
    ['/portal/trading/lab/ema_trend%3ABTC-EUR%3A1d%3Along', '/portal/company/trading/lab/ema_trend%3ABTC-EUR%3A1d%3Along'],
  ])('the old address %s keeps working', async (from, to) => {
    mockFetch([OWNER, { path: '/api/departments/trading', body: tradingTeam }])
    renderPortal(from)
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent(to))
  })

  it('says who can open a locked department, and shows nothing of the inside', async () => {
    mockFetch([withLevels(VIEWER, { books: 'view' }), { path: '/api/departments/ads', status: 403, body: { message: 'Forbidden' } }])
    renderPortal('/portal/company/ads/board')
    expect(await screen.findByRole('heading', { name: 'Deze afdeling zit voor jou op slot' })).toBeInTheDocument()
    expect(screen.getByText(/eigenaar of de directie/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Advertising' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: /Onderdelen/ })).not.toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: /Boekverkoop/ })).toHaveAttribute('href', '/portal/company/books')
  })

  it('unknown department shows not found', async () => {
    mockFetch([VIEWER, { path: '/api/departments/nope', status: 404, body: { message: 'Not found' } }])
    renderPortal('/portal/company/nope')
    expect(await screen.findByRole('alert')).toHaveTextContent(/afdeling niet gevonden/i)
  })

  it('can try again when loading fails', async () => {
    mockFetch([OWNER, { path: '/api/departments/ads', status: 500, body: {}, once: true }, detail(), RUNS, COMPANY])
    const user = userEvent.setup()
    renderPortal('/portal/company/ads')
    await user.click(await screen.findByRole('button', { name: 'Opnieuw proberen' }))
    expect(await screen.findByRole('heading', { name: 'Handboek' })).toBeInTheDocument()
  })
})

describe('the menu', () => {
  it('lists only the departments this person can open', async () => {
    mockFetch([editor, detail({ access: 'edit' }), RUNS, COMPANY])
    renderPortal('/portal/company/ads')
    const group = await screen.findByRole('group', { name: 'Afdelingen' })
    expect(within(group).getAllByRole('link').map((l) => l.textContent)).toEqual(['Advertising', 'Boeken'])
    expect(within(group).getByRole('link', { name: 'Advertising' })).toHaveAttribute('aria-current', 'page')
  })
})

describe('Overzicht', () => {
  it('starts with what needs a decision and leads to it', async () => {
    const waiting = { ...company, departments: company.departments.map((d) => (d.key === 'ads' ? { ...d, pending_approvals: 2 } : d)) }
    mockFetch([OWNER, detail({ page: { published_at: null, has_draft: true }, counts: { ...inside.counts, runs_review: 1, board: 3 } }), RUNS, { path: '/api/company', body: waiting }])
    renderPortal('/portal/company/ads')
    const first = await screen.findByRole('region', { name: 'Wacht op jou' })
    expect(await within(first).findByRole('link', { name: /Winteractie/ })).toHaveAttribute('href', '/portal/runs/r1')
    expect(await within(first).findByRole('link', { name: /2 antwoorden wachten in de inbox/ })).toHaveAttribute('href', '/portal')
    expect(within(first).getByRole('link', { name: /concept van de websitetekst/i })).toHaveAttribute('href', '/portal/company/ads/website')
    const stand = screen.getByRole('region', { name: 'Zo staat het ervoor' })
    expect(within(stand).getByRole('link', { name: /Op het bord/ })).toHaveAttribute('href', '/portal/company/ads/board')
  })

  it('says it plainly when nothing waits', async () => {
    mockFetch([OWNER, detail(), { path: '/api/team-runs', body: page([]) }, COMPANY])
    renderPortal('/portal/company/ads')
    expect(await screen.findByText('Er wacht niets op je.')).toBeInTheDocument()
  })

  it('sends an address that does not exist to the overview', async () => {
    mockFetch([OWNER, detail(), RUNS, COMPANY])
    renderPortal('/portal/company/ads/bestaat-niet')
    expect(await screen.findByRole('heading', { name: 'Handboek' })).toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent(/^\/portal\/company\/ads$/)
  })

  it('lets a lead write the handbook with a preview, and nobody else', async () => {
    const saved = { body: '## Nieuw', updated_at: '2026-12-26T10:00:00Z', updated_by: 'Demo' }
    const api = mockFetch([OWNER, detail(), RUNS, COMPANY, { method: 'PUT', path: '/api/departments/ads/handbook', body: { handbook: saved } }])
    const user = userEvent.setup()
    const { unmount } = renderPortal('/portal/company/ads')
    await user.click(await screen.findByRole('button', { name: 'Handboek bewerken' }))
    const field = screen.getByLabelText('Tekst van het handboek')
    await user.clear(field)
    await user.type(field, '## Nieuw')
    expect(within(screen.getByRole('region', { name: 'Voorbeeld' })).getByRole('heading', { name: 'Nieuw' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Handboek bewaren' }))
    await waitFor(() => expect(api.callsTo('/api/departments/ads/handbook', 'PUT')[0]?.body).toEqual({ body: '## Nieuw', updated_at: inside.handbook.updated_at }))
    expect(await screen.findByText('Handboek bewaard.')).toBeInTheDocument()
    unmount()

    mockFetch([editor, detail({ access: 'edit' }), RUNS, COMPANY])
    renderPortal('/portal/company/ads')
    expect(await screen.findByRole('heading', { name: 'Grenzen' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Handboek bewerken' })).not.toBeInTheDocument()
  })
})

describe('the handbook when two people write', () => {
  it('keeps what was written, shows the other text, and saves over it only when asked', async () => {
    const theirs = { body: '## Van een ander', updated_at: '2026-12-26T11:00:00Z', updated_by: 'Demo Twee' }
    const put = { method: 'PUT', path: '/api/departments/ads/handbook' }
    const api = mockFetch([
      OWNER, { ...detail(), once: true }, detail({ handbook: theirs }), RUNS, COMPANY,
      { ...put, status: 409, body: { message: 'x' }, once: true }, { ...put, body: { handbook: { ...theirs, body: 'Mijn tekst' } } },
    ])
    const user = userEvent.setup()
    renderPortal('/portal/company/ads')
    await user.click(await screen.findByRole('button', { name: 'Handboek bewerken' }))
    const field = screen.getByLabelText('Tekst van het handboek')
    await user.clear(field)
    await user.type(field, 'Mijn tekst')
    await user.click(screen.getByRole('button', { name: 'Handboek bewaren' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Demo Twee heeft het handboek intussen bewaard')
    expect(field).toHaveValue('Mijn tekst')
    expect(screen.getByRole('heading', { name: 'Van een ander' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Toch mijn tekst bewaren' }))
    await waitFor(() => expect(api.callsTo('/api/departments/ads/handbook', 'PUT')[1]?.body).toEqual({ body: 'Mijn tekst', updated_at: theirs.updated_at }))
  })
})

describe('the handbook with text that was not saved', () => {
  const PUT = { method: 'PUT', path: '/api/departments/ads/handbook' }
  const tab = (name: string) => within(screen.getByRole('navigation', { name: 'Onderdelen van Advertising' })).getByRole('link', { name })

  it('puts it back, says so, and sends the stamp it was started from', async () => {
    const theirs = { body: '## Van een ander', updated_at: '2026-12-26T11:00:00.123456Z', updated_by: 'Demo Twee' }
    const first = mockFetch([OWNER, detail(), RUNS, COMPANY])
    const user = userEvent.setup()
    const { unmount } = renderPortal('/portal/company/ads')
    await user.click(await screen.findByRole('button', { name: 'Handboek bewerken' }))
    await user.clear(screen.getByLabelText('Tekst van het handboek'))
    await user.type(screen.getByLabelText('Tekst van het handboek'), 'Half af')
    unmount()
    expect(first.callsTo(PUT.path, 'PUT')).toHaveLength(0)

    const api = mockFetch([OWNER, detail({ handbook: theirs }), RUNS, COMPANY, { ...PUT, status: 409, body: { message: 'x' } }])
    renderPortal('/portal/company/ads')
    expect(await screen.findByLabelText('Tekst van het handboek')).toHaveValue('Half af')
    expect(screen.getByText(/Het staat er weer/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Handboek bewaren' }))
    await waitFor(() => expect(api.callsTo(PUT.path, 'PUT')[0]?.body).toEqual({ body: 'Half af', updated_at: inside.handbook.updated_at }))
    expect(await screen.findByText(/Demo Twee/, { selector: 'strong' })).toBeInTheDocument()
  })

  it('asks before Annuleer throws words away', async () => {
    mockFetch([OWNER, detail(), RUNS, COMPANY])
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    renderPortal('/portal/company/ads')
    await user.click(await screen.findByRole('button', { name: 'Handboek bewerken' }))
    await user.type(screen.getByLabelText('Tekst van het handboek'), ' erbij')
    await user.click(screen.getByRole('button', { name: 'Annuleer' }))
    expect(ask).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText<HTMLTextAreaElement>('Tekst van het handboek').value).toContain('erbij')
    ask.mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Annuleer' }))
    expect(screen.queryByLabelText('Tekst van het handboek')).not.toBeInTheDocument()
    // Thrown away on purpose: it does not come back.
    await user.click(tab('Team'))
    await user.click(tab('Overzicht'))
    expect(await screen.findByRole('button', { name: 'Handboek bewerken' })).toBeInTheDocument()
  })
})

describe('Team', () => {
  it('shows the five as one team in role order, with status labels in Dutch', async () => {
    mockFetch([reader, detail({ access: 'view', agents: [...ads.agents].reverse() })])
    renderPortal('/portal/company/ads/team')
    const team = await screen.findByRole('region', { name: 'Het team' })
    expect(within(team).getAllByRole('link').map((l) => l.textContent)).toEqual(['Tracker', 'Predictor', 'Commander', 'Maker', 'Reflector'])
    expect(within(team).getByText(/één keer met redenen terugsturen naar de Maker/)).toBeInTheDocument()
    expect(within(row('Predictor')).getByText('wacht op tool')).toBeInTheDocument()
    expect(within(row('Tracker')).getByText('workflow klaar')).toBeInTheDocument()
    expect(within(row('Reflector')).getByText('draait')).toBeInTheDocument()
    expect(within(row('Maker')).getByText('goedkeuring nodig')).toBeInTheDocument()
    expect(within(row('Maker')).getByText(/na het plan/)).toBeInTheDocument()
    expect(within(row('Maker')).getByRole('link', { name: 'Maker' })).toHaveAttribute('href', '/portal/agents/ads.ads_maker')
    expect(screen.getByText('Reflector staat uit. Zolang dat zo is, kan er geen opdracht starten.')).toBeInTheDocument()
    expect(screen.queryAllByRole('switch')).toHaveLength(0)
    expect(within(row('Tracker')).getByText('aan')).toBeInTheDocument()
  })

  it('trading: the team works in the desk and the lab, next to its specialists', async () => {
    mockFetch([DIRECTOR, { path: '/api/departments/trading', body: tradingTeam }])
    renderPortal('/portal/company/trading/team')
    const others = await screen.findByRole('region', { name: 'Specialisten' })
    expect(within(others).getAllByRole('link').map((l) => l.textContent)).toEqual(['Entry', 'Risk'])
    expect(screen.getByText(/Dit team doet geen opdrachten/)).toBeInTheDocument()
  })

  it('director toggles an agent, and a refusal puts the switch back', async () => {
    const api = mockFetch([DIRECTOR, detail(), { method: 'PATCH', path: '/api/agents/ads.ads_tracker', body: {}, once: true }, { method: 'PATCH', path: '/api/agents/ads.ads_tracker', status: 422, body: { message: 'x', errors: { enabled: ['Deze agent kan niet aan.'] } } }])
    const user = userEvent.setup()
    renderPortal('/portal/company/ads/team')
    const toggle = await screen.findByRole('switch', { name: /tracker/i })
    await user.click(toggle)
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'))
    expect(api.callsTo('/api/agents/ads.ads_tracker', 'PATCH')[0].body).toEqual({ enabled: false })
    await user.click(toggle)
    expect(await screen.findByRole('alert')).toHaveTextContent('Deze agent kan niet aan.')
    expect(toggle).toHaveAttribute('aria-checked', 'false')
  })

  it('locked agents show a switch that cannot move, with the reason of the API', async () => {
    const api = mockFetch([DIRECTOR, { path: '/api/departments/chatbots', body: chatbots }])
    const user = userEvent.setup()
    const { unmount } = renderPortal('/portal/company/chatbots/team')
    const toggle = await screen.findByRole('switch', { name: /commander/i })
    expect(toggle).toBeDisabled()
    expect(within(row('Commander')).getByText('vergrendeld: veiligheid')).toBeInTheDocument()
    await user.click(toggle)
    expect(api.calls.filter((c) => c.method === 'PATCH')).toHaveLength(0)
    expect(screen.getByRole('switch', { name: /maker/i })).toBeEnabled()
    unmount()

    mockFetch([withLevels(VIEWER, { admin: 'view' }), { path: '/api/departments/admin', body: { ...admin, access: 'view' } }])
    renderPortal('/portal/company/admin/team')
    expect(await screen.findByText('vergrendeld: wettelijk')).toBeInTheDocument()
  })
})

describe('Kennis', () => {
  it('shows the own texts and only the general ones the team reads', async () => {
    const entry = (id: number, title: string, category: string, department: string | null = null) => ({ id, title, body: 'Tekst.', category, is_active: true, department })
    mockFetch([
      OWNER, detail(), COMPANY,
      { path: /knowledge\?department=ads/, body: { data: [entry(1, 'Woorden die we niet gebruiken', 'sop', 'ads')], total: 1 } },
      { path: '/api/knowledge', body: { data: [entry(2, 'Prijzen', 'pricing'), entry(3, 'Toon van het merk', 'brand_voice'), entry(4, 'Contract', 'contract')], total: 3 } },
    ])
    renderPortal('/portal/company/ads/knowledge')
    expect(await screen.findByText('Woorden die we niet gebruiken')).toBeInTheDocument()
    const general = await screen.findByRole('region', { name: 'Algemene kennis' })
    expect(within(general).getAllByRole('listitem')).toHaveLength(1)
    expect(within(general).queryByText('Toon van het merk')).not.toBeInTheDocument()
    expect(screen.getByText(/geen contracten of gegevens van klanten/)).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Contract' })).not.toBeInTheDocument()
  })

  it('reads every page, and counts with the number of the server', async () => {
    const entry = (id: number, title: string, department: string | null) => ({ id, title, body: 'Tekst.', category: 'faq', is_active: true, department })
    const sheet = (data: object[], current_page: number, total: number) => ({ data, current_page, last_page: 2, total })
    mockFetch([
      OWNER, detail(), COMPANY,
      { path: /knowledge\?department=ads&page=2/, body: sheet([entry(102, 'Tekst van bladzijde twee', 'ads')], 2, 101) },
      { path: /knowledge\?department=ads/, body: sheet([entry(1, 'Tekst van bladzijde een', 'ads')], 1, 101) },
      { path: /knowledge\?page=2/, body: sheet([entry(202, 'Algemeen, bladzijde twee', null)], 2, 2) },
      { path: '/api/knowledge', body: sheet([entry(201, 'Algemeen, bladzijde een', null)], 1, 2) },
    ])
    renderPortal('/portal/company/ads/knowledge')
    expect(await screen.findByText('Tekst van bladzijde een')).toBeInTheDocument()
    expect(screen.getByText('Tekst van bladzijde twee')).toBeInTheDocument()
    expect(await screen.findByText('Algemeen, bladzijde twee')).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Onderdelen van Advertising' })).getByRole('link', { name: /Kennis/ })).toHaveTextContent('101')
  })
})

describe('Opdrachten', () => {
  const POST: Route = { method: 'POST', path: '/api/team-runs', status: 201, body: { data: run({ uuid: 'n1', status: 'queued' }) } }

  it('shows this department only and starts one here with the edit level', async () => {
    const api = mockFetch([editor, detail({ access: 'edit' }), RUNS, POST, { path: '/api/team-runs/n1', body: { data: run({ uuid: 'n1' }) } }])
    const user = userEvent.setup()
    renderPortal('/portal/company/ads/runs')
    expect(await screen.findByRole('link', { name: 'Winteractie' })).toHaveAttribute('href', '/portal/runs/r1')
    expect(api.callsTo('/api/team-runs')[0].url).toContain('department=ads')
    await user.click(screen.getByRole('button', { name: 'Nieuwe opdracht' }))
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Titel'), 'Lente')
    await user.type(screen.getByLabelText('Wat moet het team doen?'), 'Twee koppen.')
    await user.click(screen.getByRole('button', { name: 'Start het team' }))
    await waitFor(() => expect(api.callsTo('/api/team-runs', 'POST')[0]?.body).toEqual({ department: 'ads', title: 'Lente', brief: 'Twee koppen.' }))
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('/portal/runs/n1'))
  })

  it('has no button for who only reads', async () => {
    mockFetch([reader, detail({ access: 'view' }), RUNS])
    renderPortal('/portal/company/ads/runs')
    await screen.findByRole('link', { name: 'Winteractie' })
    expect(screen.queryByRole('button', { name: 'Nieuwe opdracht' })).not.toBeInTheDocument()
  })
})
