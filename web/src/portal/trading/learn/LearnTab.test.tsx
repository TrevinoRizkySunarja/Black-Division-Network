import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MANAGER, OWNER, VIEWER } from '../../../test/auth'
import { mockFetch, type Route } from '../../../test/fetch'
import { tradingTeam } from '../../company/fixtures'
import { renderPortal, withLevels } from '../../company/section/testing'
import { forgetLibrary } from '../api'
import { stats } from '../fixtures'
import { libraryRoutes } from './fixtures'
import { PARTS, linkOf } from './places'
import { Stage } from './Stage'

// The real stage needs WebGL and is tested in its own folder.
vi.mock('../../../trading3d/CandleStage.tsx', () => ({ CandleStage: ({ play }: { play?: string }) => <p>beeld van {play}</p> }))

const TEAM = (access: string): Route => ({ path: '/api/departments/trading', body: { ...tradingTeam, access } })
const DONE = (done: string[]): Route => ({ path: '/api/trading/assignments', body: { done } })
const EDITOR = [withLevels(MANAGER, { trading: 'edit' }), TEAM('edit')]
const ALL = [OWNER, TEAM('lead'), DONE([]), { path: '/api/trading/candle-stats', body: stats }, ...libraryRoutes]
const at = (path = '') => renderPortal(`/portal/company/trading/learn${path}`)

vi.setConfig({ testTimeout: 20_000 })
beforeEach(() => { vi.stubGlobal('scrollTo', vi.fn()); forgetLibrary() })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('finding your way', () => {
  it('lists every part, each with its own address', async () => {
    mockFetch(ALL)
    at()
    await screen.findByRole('heading', { name: 'Leren', level: 2 })
    const menu = screen.getByRole('navigation', { name: 'Onderdelen van Leren' })
    expect(within(menu).getAllByRole('link').map((l) => l.textContent)).toEqual(['Overzicht', ...PARTS.map((p) => p.label)])
    await userEvent.setup().click(within(menu).getByRole('link', { name: 'Brokers' }))
    expect(screen.getByTestId('url')).toHaveTextContent('/learn/brokers')
    expect(await screen.findByRole('heading', { name: 'Brokers en beurzen' })).toBeInTheDocument()
    expect(document.title).toMatch(/^Brokers en beurzen, Trading/)
  })

  it('says so when a part is not made yet, and can try again when it did not load', async () => {
    mockFetch([OWNER, TEAM('lead'), DONE([]), { path: '/api/trading/library/basics', status: 500, body: {}, once: true }, { path: '/api/trading/library/basics', status: 404, body: {} }])
    at('/basics')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Opnieuw proberen' }))
    expect(await screen.findByText('Dit onderdeel wordt nog gemaakt.')).toBeInTheDocument()
  })

  it('tells that a lesson does not exist', async () => {
    mockFetch(ALL)
    at('/basics/weg')
    expect(await screen.findByText(/Deze les bestaat niet/)).toBeInTheDocument()
  })
})

describe('lessons', () => {
  it('shows every kind of block, and the next lesson', async () => {
    mockFetch(ALL)
    at('/basics/what-is-trading')
    expect(await screen.findByRole('heading', { name: 'Wat is traden?', level: 2 })).toBeInTheDocument()
    expect(screen.getByText('De meeste daytraders verliezen geld.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Eén trade' })).getByText('€ 1.000')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Hoe groot mag een positie zijn?' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /^Hamer/ })).toHaveAttribute('href', '/portal/company/trading/learn/candles/hammer')
    expect(await screen.findByText('beeld van ema_trend')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volgende: De stop' })).toHaveAttribute('href', '/portal/company/trading/learn/basics/stops')
  })
})

describe('candles', () => {
  it('filters by the number of candles and keeps that in the address', async () => {
    mockFetch(ALL)
    at('/candles')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Twee candles' }))
    expect(screen.queryByRole('link', { name: 'Hamer' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Binnencandle' })).toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent('groep=two')
  })

  it('puts what the book claims next to what we measured, and reads a candle with the keyboard', async () => {
    mockFetch(ALL)
    at('/candles/hammer')
    const chart = await screen.findByRole('slider', { name: 'Getekend voorbeeld van Hamer' })
    expect(chart).toHaveAttribute('aria-valuetext', expect.stringMatching(/Candle 3 van 3, hoort bij het patroon: open 100,00/))
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(chart).toHaveAttribute('aria-valuenow', '2')
    fireEvent.keyDown(chart, { key: 'Home' })
    expect(chart).toHaveAttribute('aria-valuenow', '1')
    expect(screen.getByText('Het boek zegt: de daling stopt.')).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: 'Meting van Hamer' })
    expect(table).toHaveTextContent('41×')
    expect(table).toHaveTextContent('+0,10%')
    expect(table).toHaveTextContent('Dit patroon kwam niet voor.')
    expect(screen.getByText(/geen bewijs dat dit patroon iets voorspelt/)).toBeInTheDocument()
  })

  it('says that a pattern was not measured', async () => {
    mockFetch(ALL)
    at('/candles/inside_bar')
    expect(await screen.findByText(/nog niet gemeten\. Tot die tijd is het alleen een bewering/)).toBeInTheDocument()
  })
})

describe('strategies', () => {
  it('shows the rule, when it fails, and the way to our own numbers', async () => {
    mockFetch(ALL)
    at('/strategies/ema_trend')
    expect(await screen.findByText('Zijwaartse markten.')).toBeInTheDocument()
    expect(await screen.findByText('beeld van ema_trend')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bekijk de testresultaten' })).toHaveAttribute('href', '/portal/company/trading/lab?regel=ema_trend')
    expect(screen.getByRole('link', { name: 'Test hem zelf' })).toHaveAttribute('href', '/portal/company/trading/tests?regel=ema_trend')
  })

  it('warns, and makes no claim about a rule that was not tested', async () => {
    mockFetch(ALL)
    at('/strategies/martingale')
    expect(await screen.findByText('Hiermee kun je alles verliezen.')).toBeInTheDocument()
    expect(screen.getByText(/niet getest\. We zeggen dus ook niet of hij werkt/)).toBeInTheDocument()
    expect(screen.queryByText(/beeld van/)).not.toBeInTheDocument()
  })

  it('has a working page when the 3D picture breaks', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<><Stage play="macd" load={async () => ({ default: () => { throw new Error('no WebGL') } })} /><p>de uitleg</p></>)
    expect(await screen.findByText(/Het 3D-beeld kan hier niet worden getoond/)).toBeInTheDocument()
    expect(screen.getByText('de uitleg')).toBeInTheDocument()
  })
})

describe('the calculators', () => {
  it('work out the size of a position, and wait while a number is missing', async () => {
    mockFetch(ALL)
    const user = userEvent.setup()
    at('/calculators')
    const size = await screen.findByRole('region', { name: 'Hoe groot mag een positie zijn?' })
    // 0.5% of 10,000 is 50; a piece costs 5 plus 0.25% of 195
    expect(size).toHaveTextContent('€ 50,00')
    expect(size).toHaveTextContent('9,11162')
    const stop = within(size).getByLabelText('Stop')
    await user.clear(stop)
    expect(size).toHaveTextContent('Vul alle velden in.')
    await user.type(stop, 'nee')
    expect(within(size).getByText('Dit is geen getal.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Hoe kom je terug van een verlies?' })).getByText('25,0%')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Wat staat er tegenover je risico?' })).getByText('1 : 2')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Wat kosten je trades?' })).getByText('0,55%')).toBeInTheDocument()
  })
})

describe('rug pulls and brokers', () => {
  it('goes through a coin and never calls it safe', async () => {
    mockFetch(ALL)
    const user = userEvent.setup()
    at('/rugpulls')
    const asked = async (question: string, answer: string) => user.click(within(await screen.findByRole('group', { name: question })).getByRole('radio', { name: answer }))
    await asked('Is het team bekend?', 'Ja')
    await asked('Belooft het project winst?', 'Nee')
    expect(screen.getByText('Nog 1 vraag')).toBeInTheDocument()
    await asked('Staat de liquiditeit vast?', 'Ja')
    const outcome = screen.getByText('Geen signalen uit deze lijst').closest('[role=status]')!
    expect(outcome).toHaveTextContent('Dat bewijst niets.')
    expect(outcome.textContent).not.toMatch(/veilig/i)
    await asked('Staat de liquiditeit vast?', 'Nee')
    expect(outcome).toHaveTextContent('Zware waarschuwing')
    expect(outcome).toHaveTextContent('Staat de liquiditeit vast? Nee.')
    await user.click(screen.getByRole('button', { name: /Begin opnieuw/ }))
    expect(outcome).toHaveTextContent('Nog 3 vragen')
  })

  it('lists brokers by the alphabet, without a ranking, and never follows a strange address', async () => {
    mockFetch(ALL)
    at('/brokers')
    const list = await screen.findByRole('region', { name: 'Brokers voor aandelen' })
    expect(within(list).getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['Alfa', 'Zeta'])
    expect(within(list).getAllByRole('link', { name: /Kijk in het register/ })).toHaveLength(1)
    expect(screen.getByText(/geen ranglijst en geen aanbeveling/)).toBeInTheDocument()
  })
})

describe('videos, services and the rest', () => {
  it('loads nothing of YouTube until a click, and then only one player without cookies', async () => {
    mockFetch(ALL)
    const user = userEvent.setup()
    const { container } = at('/videos')
    const play = await screen.findByRole('button', { name: 'Speel af: Candles explained' })
    expect(container.querySelectorAll('iframe, img[src*=yt], img[src*=youtube]')).toHaveLength(0)
    await user.click(play)
    expect(screen.getByTitle('Candles explained')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/abcdefghijk?autoplay=1')
    await user.click(screen.getByRole('button', { name: 'Speel af: Risico' }))
    expect(container.querySelectorAll('iframe')).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Candles' }))
    expect(screen.queryByRole('heading', { name: 'Risico' })).not.toBeInTheDocument()
  })

  it('says of a service that it is being prepared, with no price and no order', async () => {
    mockFetch(ALL)
    at('/services')
    expect(await screen.findByText('in voorbereiding')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /bestel|koop/i })).not.toBeInTheDocument()
  })

  it('shows courses, prices and AI', async () => {
    mockFetch(ALL)
    const user = userEvent.setup()
    at('/courses')
    expect(await screen.findByText('Chartered Financial Analyst.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Koersen' }))
    await user.type(await screen.findByLabelText('Zoek een teken'), 'ethereum')
    expect(screen.queryByText('De munt van het Bitcoin-netwerk.')).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'AI' }))
    expect(await screen.findByText('De toekomst kennen.')).toBeInTheDocument()
  })
})

describe('assignments', () => {
  it('checks a number, explains it, and records that it is done', async () => {
    const api = mockFetch([...EDITOR, DONE(['hammer']), ...libraryRoutes, { method: 'PUT', path: '/api/trading/assignments/break-even', body: { done: ['hammer', 'break-even'] } }])
    const user = userEvent.setup()
    at('/assignments/break-even')
    const field = await screen.findByLabelText('Hoeveel procent kosten twee orders samen?')
    await user.click(screen.getByRole('button', { name: 'Kijk na' }))
    expect(screen.getByText('Vul eerst een antwoord in.')).toBeInTheDocument()
    await user.type(field, '0,25')
    await user.click(screen.getByRole('button', { name: 'Kijk na' }))
    expect(screen.getByText(/Dat klopt niet/)).toBeInTheDocument()
    expect(screen.queryByText('Twee keer 0,25% is 0,5%.')).not.toBeInTheDocument()
    await user.clear(field)
    await user.type(field, '0,5{Enter}')
    expect(screen.getByText('Dat klopt.')).toBeInTheDocument()
    expect(screen.getByText('Twee keer 0,25% is 0,5%.')).toBeInTheDocument()
    await waitFor(() => expect(api.callsTo('/api/trading/assignments/break-even', 'PUT')[0].body).toEqual({ done: true }))
    await user.click(screen.getByRole('link', { name: 'Opdrachten', current: true }))
    expect(await screen.findByRole('progressbar', { name: 'Opdrachten gedaan' })).toHaveAttribute('aria-valuenow', '2')
  })

  it('can show the answer after a wrong choice, and an open one is for the reader to compare', async () => {
    mockFetch([...EDITOR, DONE([]), ...libraryRoutes, { method: 'PUT', path: '/api/trading/assignments/plan', status: 500, body: {} }])
    const user = userEvent.setup()
    at('/assignments/hammer')
    await user.click(await screen.findByRole('radio', { name: 'Boven' }))
    await user.click(screen.getByRole('button', { name: 'Kijk na' }))
    await user.click(screen.getByRole('button', { name: 'Toon het antwoord' }))
    expect(screen.getByText('De lont wijst omlaag.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /Volgende/ }))
    await user.type(await screen.findByLabelText('Wanneer stap je uit?'), 'Bij de stop.')
    await user.click(screen.getByRole('button', { name: 'Klaar, toon de uitleg' }))
    expect(screen.getByText('Een goed plan noemt een stop.')).toBeInTheDocument()
    expect(await screen.findByText(/voortgang is niet bewaard/)).toBeInTheDocument()
  })

  it('lets a reader practise, and says that it is not kept', async () => {
    const api = mockFetch([withLevels(VIEWER, { trading: 'view' }), TEAM('view'), DONE([]), ...libraryRoutes])
    const user = userEvent.setup()
    at('/assignments/hammer')
    await user.click(await screen.findByRole('radio', { name: 'Onder' }))
    await user.click(screen.getByRole('button', { name: 'Kijk na' }))
    expect(screen.getByText(/voortgang is niet bewaard/)).toBeInTheDocument()
    expect(api.callsTo('/api/trading/assignments/hammer', 'PUT')).toHaveLength(0)
  })
})

it('turns the links of an assignment into places, and nothing strange into a link', () => {
  expect(linkOf('candles/hammer')).toEqual({ title: 'Candles: hammer', to: '/portal/company/trading/learn/candles/hammer' })
  expect(linkOf({ title: 'Kosten', url: 'calculators' })).toEqual({ title: 'Kosten', to: '/portal/company/trading/learn/calculators' })
  expect(linkOf('https://www.afm.nl/x')).toEqual({ title: 'afm.nl/x', href: 'https://www.afm.nl/x' })
  expect(linkOf('javascript:alert(1)')).toBeNull()
})
