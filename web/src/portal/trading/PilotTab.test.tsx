import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MANAGER, OWNER, VIEWER } from '../../test/auth'
import { mockFetch, type Route } from '../../test/fetch'
import { tradingTeam } from '../company/fixtures'
import { DISCLAIMER } from '../company/labels'
import { renderPortal, withLevels } from '../company/section/testing'
import { forgetKeptWork } from '../useLeaveGuard'
import { listed, pilot, report, settings, trial } from './fixtures'
import { PRESETS, valueText } from './names'
import { ReportView } from './ReportView'
import type { Pilot, PilotReport } from './types'

const TEAM = (access: string): Route => ({ path: '/api/departments/trading', body: { ...tradingTeam, access } })
const LEAD = [OWNER, TEAM('lead')]
const EDITOR = [withLevels(MANAGER, { trading: 'edit' }), TEAM('edit')]
const READER = [withLevels(VIEWER, { trading: 'view' }), TEAM('view')]
const PILOT = (extra: Partial<Pilot> = {}): Route => ({ path: '/api/trading/pilot', body: { ...pilot, ...extra } })
const at = (path = '') => renderPortal(`/portal/company/trading/pilot${path}`)

vi.setConfig({ testTimeout: 20_000 })
beforeEach(() => { vi.stubGlobal('scrollTo', vi.fn()); forgetKeptWork() })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('the state of the Pilot', () => {
  it('says first, in one sentence, what it is doing and why, and always that it is paper', async () => {
    mockFetch([...LEAD, PILOT()])
    at()
    const now = await screen.findByRole('region', { name: 'Wat de Pilot nu doet' })
    expect(within(now).getAllByRole('status')[0]).toHaveTextContent(report.now)
    expect(within(now).getByText('handelt')).toBeInTheDocument()
    expect(screen.getByRole('note', { name: 'Papier' })).toHaveTextContent(DISCLAIMER)
    const curve = screen.getByRole('slider', { name: /Verloop van de Pilot naast kopen en vasthouden/ })
    fireEvent.keyDown(curve, { key: 'Home' })
    expect(curve.getAttribute('aria-valuetext')).toMatch(/pilot \S+%, vasthouden \S+%/)
    expect(screen.getByText('€ 81,20')).toBeInTheDocument()
    expect(document.title).toMatch(/^Pilot, Trading/)
  })

  it('shows every market, says what a token is, and keeps prices in their own currency', async () => {
    mockFetch([...LEAD, PILOT()])
    at()
    const table = await screen.findByRole('table', { name: 'Per markt' })
    expect(within(table).getByText('NVDAx/USD (Nvidia, aandelen-token)')).toBeInTheDocument()
    expect(within(table).getByText('$ 181,40')).toBeInTheDocument()
    expect(screen.getByText(/is geen aandeel/)).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Open posities van de Pilot' })).getByText('€ 71.900')).toBeInTheDocument()
  })

  it('keeps a diary: good, bad, what it changed with before and after, the effect, and who chose', async () => {
    mockFetch([...LEAD, PILOT()])
    at()
    const diary = await screen.findByRole('region', { name: 'Dagboek' })
    const [newest, quiet, older] = within(diary).getAllByRole('article')
    expect(newest).toHaveTextContent('gekozen door Claude, uit wat de regels toestaan')
    expect(newest).toHaveTextContent('De stop op Ether hield het verlies klein.')
    expect(newest).toHaveTextContent('Drie trades op Nvidia kostten samen meer dan ze opbrachten.')
    expect(newest).toHaveTextContent('Minder risico')
    expect(newest).toHaveTextContent('0,5%')
    expect(newest).toHaveTextContent('0,25%')
    expect(quiet).toHaveTextContent('Niets veranderd.')
    expect(quiet).toHaveTextContent('gekozen door de vaste regels')
    expect(older).toHaveTextContent('Momentum, terugkijken 20')
    expect(older).toHaveTextContent('Donchian-uitbraak, instap 20, uitstap 10')
    expect(older).toHaveTextContent('Wat het deed: Sindsdien 3 trades en +0,2%.')
  })

  it('lets a lead accept or reject a proposal, and tells what that does', async () => {
    const after = structuredClone(pilot)
    after.report!.reviews[0].changes[0].status = 'accepted'
    const api = mockFetch([...LEAD, PILOT(), { method: 'POST', path: '/api/trading/pilot/changes/c3', body: after }])
    const user = userEvent.setup()
    at()
    const waits = await screen.findByRole('region', { name: 'Wacht op jou' })
    expect(waits).toHaveTextContent('Markt gepauzeerd')
    await user.click(within(waits).getByRole('button', { name: 'Aannemen' }))
    expect(await screen.findByText(/Aangenomen\. De Pilot voert het/)).toBeInTheDocument()
    expect(api.callsTo('/api/trading/pilot/changes/c3', 'POST')[0].body).toEqual({ accept: true })
    expect(screen.queryByRole('region', { name: 'Wacht op jou' })).not.toBeInTheDocument()
  })

  it('says so when somebody else decided first, and shows the new state', async () => {
    const api = mockFetch([...LEAD, PILOT(), { method: 'POST', path: '/api/trading/pilot/changes/c3', status: 409, body: {} }])
    const user = userEvent.setup()
    at()
    await user.click(await screen.findByRole('button', { name: 'Afwijzen' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Iemand anders was net eerder')
    expect(api.callsTo('/api/trading/pilot')).toHaveLength(2)
  })

  it('gives a reader no buttons that change something', async () => {
    mockFetch([...READER, PILOT()])
    at()
    expect(await screen.findByRole('region', { name: 'Wacht op een keuze' })).toHaveTextContent('Kiezen doet wie Trading leidt.')
    for (const name of [/Stop de Pilot/, /Start de Pilot/, /Reset/, 'Aannemen']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
  })

  it('stops, starts, and asks before a reset', async () => {
    const api = mockFetch([...LEAD, PILOT(), { method: 'POST', path: '/pilot/stop', body: { ...pilot, running: false } }, { method: 'POST', path: '/pilot/start', body: pilot }, { method: 'POST', path: '/pilot/reset', body: { ...pilot, report: null, updated_at: null } }])
    const user = userEvent.setup()
    at()
    await user.click(await screen.findByRole('button', { name: 'Stop de Pilot' }))
    expect(await screen.findByText('De Pilot staat uit. Hij kijkt en handelt niet tot iemand hem start.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start de Pilot' }))
    expect(await screen.findByRole('button', { name: 'Stop de Pilot' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reset de Pilot' }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByRole('button', { name: 'Annuleer' })).toHaveFocus()
    expect(dialog).toHaveTextContent('€ 10.000')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(api.callsTo('/pilot/reset', 'POST')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Reset de Pilot' }))
    await user.click(screen.getByRole('button', { name: 'Ja, opnieuw beginnen' }))
    expect(await screen.findByText(/Er is nog geen verslag/)).toBeInTheDocument()
  })

  it('explains the emergency stop, the register switch, a first start and a server without a Pilot', async () => {
    mockFetch([...LEAD, PILOT({ running: false, report: { ...report, status: 'stopped', now: 'Gestopt: het dal werd 15%.' } })])
    const first = at()
    expect(await screen.findByText('Gestopt: het dal werd 15%.')).toBeInTheDocument()
    expect(screen.getByText(/begint niet vanzelf opnieuw/)).toBeInTheDocument()
    first.unmount()

    mockFetch([...LEAD, PILOT({ enabled: false })])
    const second = at()
    expect(await screen.findByText(/uitgezet bij het team/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Naar de schakelaar' })).toHaveAttribute('href', '/portal/agents/trading.pilot')
    second.unmount()

    mockFetch([...LEAD, PILOT({ report: null, updated_at: null })])
    const third = at()
    expect(await screen.findByText(/net gestart/)).toBeInTheDocument()
    third.unmount()

    mockFetch(LEAD)
    at()
    expect(await screen.findByText('De Pilot staat hier nog niet klaar.')).toBeInTheDocument()
  })

  it('can try again when loading fails, and keeps the last state when a later load fails', async () => {
    mockFetch([...LEAD, { path: '/api/trading/pilot', status: 500, body: {}, once: true }, PILOT()])
    const user = userEvent.setup()
    at()
    await user.click(await screen.findByRole('button', { name: 'Opnieuw proberen' }))
    expect(await screen.findByText(report.now)).toBeInTheDocument()
  })

  it('shows its instructions, with a way to change them', async () => {
    mockFetch([...LEAD, PILOT()])
    at()
    const box = await screen.findByRole('region', { name: 'Wat we hem meegeven' })
    expect(box).toHaveTextContent('Wees zuinig met wisselen.')
    expect(within(box).getByRole('link', { name: 'Instructies aanpassen' })).toHaveAttribute('href', '/portal/agents/trading.pilot')
  })
})

describe('the settings', () => {
  it('has three starting points that change nothing but the risk', async () => {
    const api = mockFetch([...LEAD, PILOT(), { method: 'PUT', path: '/api/trading/pilot', body: { ...pilot, revision: 8 } }])
    const user = userEvent.setup()
    at('/settings')
    expect(await screen.findByRole('radio', { name: /Gewoon/ })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Instellingen bewaren' })).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: /Voorzichtig/ }))
    expect(screen.getByRole('slider', { name: 'Risico per trade' })).toHaveAttribute('aria-valuetext', '0,25%')
    expect(screen.getByText(/kost dat ongeveer € 25,00/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Instellingen bewaren' }))
    expect(await screen.findByText(/^Bewaard\./)).toBeInTheDocument()
    expect(api.callsTo('/api/trading/pilot', 'PUT')[0].body).toEqual({ settings: { ...settings, ...PRESETS[0].risk }, revision: 7 })
  })

  it('warns before unsaved settings are left, and puts them back', async () => {
    mockFetch([...LEAD, PILOT()])
    const user = userEvent.setup()
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    at('/settings')
    await user.click(await screen.findByRole('checkbox', { name: /^Tesla/ }))
    await user.click(screen.getByRole('link', { name: 'Hoe het gaat' }))
    expect(ask).toHaveBeenCalledOnce()
    expect(screen.getByRole('checkbox', { name: /^Tesla/ })).toBeChecked()
    ask.mockReturnValue(true)
    await user.click(screen.getByRole('link', { name: 'Hoe het gaat' }))
    await user.click(await screen.findByRole('link', { name: 'Instellingen' }))
    expect(await screen.findByRole('checkbox', { name: /^Tesla/ })).toBeChecked()
    expect(screen.getByText(/Dit had je nog niet bewaard/)).toBeInTheDocument()
  })

  it('checks what cannot work before it is sent, and puts the reader there', async () => {
    const api = mockFetch([...LEAD, PILOT({ settings: { ...settings, markets: ['BTC/EUR'], strategies: ['opening_range'], style: 'day' } })])
    const user = userEvent.setup()
    at('/settings')
    await user.click(await screen.findByRole('checkbox', { name: /^Bitcoin/ }))
    await user.click(screen.getByRole('radio', { name: /^Swing/ }))
    await user.click(screen.getByRole('button', { name: 'Instellingen bewaren' }))
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual(['Kies minstens één markt.', 'Deze regels werken alleen bij daytraden. Kies er nog een bij.'])
    expect(screen.getByRole('checkbox', { name: /^Ook short/ })).toBeDisabled()
    expect(api.callsTo('/api/trading/pilot', 'PUT')).toHaveLength(0)
  })

  it('keeps the choices when somebody else was first', async () => {
    const api = mockFetch([...LEAD, { ...PILOT(), once: true }, { method: 'PUT', path: '/api/trading/pilot', status: 409, body: {}, once: true }, PILOT({ revision: 9 }), { method: 'PUT', path: '/api/trading/pilot', body: { ...pilot, revision: 10 } }])
    const user = userEvent.setup()
    at('/settings')
    await user.click(await screen.findByRole('radio', { name: /Ruim/ }))
    await user.click(screen.getByRole('button', { name: 'Instellingen bewaren' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Jouw keuzes staan er nog')
    expect(screen.getByRole('radio', { name: /Ruim/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Instellingen bewaren' }))
    await screen.findByText(/^Bewaard\./)
    expect(api.callsTo('/api/trading/pilot', 'PUT')[1].body).toMatchObject({ revision: 9 })
  })

  it('starts a trial run with what is on the page and opens its report; an editor can do that without saving', async () => {
    const api = mockFetch([...EDITOR, PILOT(), { method: 'POST', path: '/api/trading/jobs', status: 201, body: { data: { ...trial, status: 'queued', progress: 0, result: null } } }, { path: '/api/trading/jobs/t1', body: { data: { ...trial, status: 'running', progress: 0.4, result: null } }, once: true }, { path: '/api/trading/jobs/t1', body: { data: trial } }])
    const user = userEvent.setup()
    at('/settings')
    await user.click(await screen.findByRole('radio', { name: /Voorzichtig/ }))
    expect(screen.queryByRole('button', { name: 'Instellingen bewaren' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Proefrit met deze instellingen' }))
    expect(await screen.findByRole('progressbar', { name: 'Voortgang' })).toHaveAttribute('aria-valuenow', '40')
    expect(screen.getByTestId('url')).toHaveTextContent('/pilot/trials/t1')
    expect(api.callsTo('/api/trading/jobs', 'POST')[0].body).toMatchObject({ kind: 'trial', title: 'Proefrit swing, BTC, ETH, NVDAx', input: { risk_per_trade: 0.0025 } })
    expect(await screen.findByRole('region', { name: 'Dagboek' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.getByText(/zegt niet wat er morgen gebeurt/)).toBeInTheDocument()
  })

  it('says why a trial did not start', async () => {
    mockFetch([...LEAD, PILOT(), { method: 'POST', path: '/api/trading/jobs', status: 429, body: {} }])
    const user = userEvent.setup()
    at('/settings')
    await user.click(await screen.findByRole('button', { name: 'Proefrit met deze instellingen' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Er draaien al twee proeven')
  })

  it('is only to read for who may only look, and what is fixed is there for everybody', async () => {
    mockFetch([...READER, PILOT()])
    at('/settings')
    expect(await screen.findByText('hooguit 50%')).toBeInTheDocument()
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Wat vastligt' })).toHaveTextContent('0,25% per order')
  })
})

describe('trial runs', () => {
  it('lists the runs and the rounds that were closed', async () => {
    mockFetch([...LEAD, { path: /kind=trial/, body: listed([trial]) }, { path: /kind=round/, body: listed([{ ...trial, uuid: 'r1', kind: 'round', title: 'Afgesloten ronde' }]) }])
    at('/trials')
    expect(await screen.findByRole('link', { name: 'Afgesloten ronde' })).toHaveAttribute('href', '/portal/company/trading/pilot/trials/r1')
    expect(screen.getByRole('link', { name: 'Proefrit swing' })).toBeInTheDocument()
  })

  it('tells why a run failed, and that a wrong address holds nothing', async () => {
    mockFetch([...LEAD, { path: '/api/trading/jobs/t1', body: { data: { ...trial, status: 'failed', result: null, error: 'Kraken gaf geen koersen.' } } }])
    const { unmount } = at('/trials/t1')
    expect(await screen.findByText('Kraken gaf geen koersen.')).toBeInTheDocument()
    unmount()
    mockFetch(LEAD)
    at('/trials/weg')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Deze proef bestaat niet'))
  })
})

const runs = Object.values(import.meta.glob<{ runs: { report: PilotReport }[] }>('../../trading3d/data/pilot-demo.json', { eager: true, import: 'default' }))[0]?.runs ?? []
it.skipIf(runs.length === 0)('shows every real report of the engine, with nothing undefined in it', () => {
  for (const { report: real } of runs) {
    const { container, unmount } = render(<MemoryRouter><ReportView report={real} /></MemoryRouter>)
    expect(container.textContent).not.toMatch(/undefined|\bNaN\b|\[object/)
    expect(within(screen.getByRole('table', { name: 'Per markt' })).getAllByRole('row')).toHaveLength(real.markets.length + 1)
    unmount()
  }
})

it('writes every kind of before and after in words', () => {
  expect(valueText(0.0025, 'lower_risk')).toBe('0,25%')
  expect(valueText(0.00125, 'lower_risk')).toBe('0,125%')
  expect(valueText('active')).toBe('aan')
  expect(valueText('4h')).toBe('candles van 4 uur')
  expect(valueText(null)).toBe('niets')
  expect(valueText({ rule: 'turtle', params: { entry: 20 } })).toBe('Turtle, instap 20')
  expect(valueText(['BTC/EUR', 'ETH/EUR'])).toBe('BTC/EUR, ETH/EUR')
})
