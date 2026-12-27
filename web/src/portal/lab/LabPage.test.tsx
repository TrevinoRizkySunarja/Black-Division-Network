import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch } from '../../test/fetch'
import { lab, result, row } from './fixtures'
import { LabDetailPage } from './LabDetailPage'
import { LabPage } from './LabPage'

const at = (entry: string) =>
  renderWithAuth(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/portal/trading/lab" element={<LabPage />} />
        <Route path="/portal/trading/lab/:id" element={<LabDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
const LIST = { path: '/api/trading/lab', body: lab }
const names = () => within(screen.getByRole('table', { name: 'Uitslagen' })).getAllByRole('link').map((l) => l.textContent)

/** The words the lab may never use about itself. */
const CHEERS = /winstgevend|gegarandeerd|gefeliciteerd|kopen!|topstrategie/i

describe('LabPage', () => {
  it('has the verdict in words as the first cell, without a cheer', async () => {
    mockFetch([VIEWER, LIST])
    at('/portal/trading/lab')
    const table = await screen.findByRole('table', { name: 'Uitslagen' })
    const [, first] = within(table).getAllByRole('row')
    expect(within(first).getAllByRole('cell')[0]).toHaveTextContent('Tot nu toe sterk bewijs')
    expect(screen.getByText(/Je ziet hier 4 proeven naast elkaar/)).toBeInTheDocument()
    expect(within(table).getByRole('link', { name: 'EMA-trend' })).toHaveAttribute('href', '/portal/company/trading/lab/ema_trend%3ABTC-EUR%3A1d%3Along')
    expect(document.body.textContent).not.toMatch(CHEERS)
    expect(table.querySelector('.text-ok')).toBeNull()
  })

  it('sorts by column, and tells which way', async () => {
    mockFetch([VIEWER, LIST])
    const user = userEvent.setup()
    at('/portal/trading/lab')
    const header = await screen.findByRole('columnheader', { name: /Trades/ })
    expect(screen.getByRole('columnheader', { name: /Oordeel/ })).toHaveAttribute('aria-sort', 'descending')
    await user.click(within(header).getByRole('button'))
    expect(names()).toEqual(['Momentum', 'Donchian-uitbraak', 'EMA-trend', 'RSI-dip'])
    await user.click(within(screen.getByRole('columnheader', { name: /Trades/ })).getByRole('button'))
    expect(names()).toEqual(['RSI-dip', 'EMA-trend', 'Donchian-uitbraak', 'Momentum'])
    await user.selectOptions(screen.getByLabelText('Sorteer op'), 'name')
    expect(names()[0]).toBe('Donchian-uitbraak')
  })

  it('filters by rule, market and candle', async () => {
    mockFetch([VIEWER, LIST])
    const user = userEvent.setup()
    at('/portal/trading/lab')
    await user.selectOptions(await screen.findByLabelText('Markt'), 'ETH/EUR')
    expect(names()).toEqual(['Donchian-uitbraak', 'RSI-dip'])
    await user.click(screen.getByRole('button', { name: '4 uur' }))
    expect(names()).toEqual(['Donchian-uitbraak'])
    expect(screen.getByRole('status')).toHaveTextContent('1 van 4')
    await user.selectOptions(screen.getByLabelText('Markt'), 'BTC/EUR')
    await user.click(screen.getByRole('button', { name: '1 uur' }))
    expect(screen.getByText('Geen uitslagen met deze keuze.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Alle' }))
    await user.selectOptions(screen.getByLabelText('Regel'), 'Momentum')
    expect(names()).toEqual(['Momentum'])
    await user.selectOptions(screen.getByLabelText('Regel'), '')
    expect(names()).toHaveLength(2)
  })

  it('stays quick with 400 results: 50 rows at a time, and says what a token is', async () => {
    const many = Array.from({ length: 400 }, (_, i) => row({ id: `r${i}`, strategy: `s${i % 14}`, name: `Regel ${i % 14}`, pair: i % 2 ? 'NVDAx/USD' : 'BTC/EUR', trades: i }))
    mockFetch([VIEWER, { path: '/api/trading/lab', body: { ...lab, results: many } }])
    const user = userEvent.setup()
    at('/portal/trading/lab?regel=s3')
    expect(await screen.findByRole('status')).toHaveTextContent('29 van 400')
    await user.selectOptions(screen.getByLabelText('Regel'), '')
    expect(names()).toHaveLength(50)
    await user.click(screen.getByRole('button', { name: 'Meer tonen (350)' }))
    expect(names()).toHaveLength(100)
    expect(screen.getByText(/is geen aandeel/)).toBeInTheDocument()
    expect(screen.getAllByText(/NVDAx\/USD \(Nvidia, aandelen-token\)/).length).toBeGreaterThan(0)
  })

  it('explains the command and the daily run while there is nothing yet', async () => {
    mockFetch([VIEWER, { path: '/api/trading/lab', body: { ...lab, made_at: null, results: [] } }])
    at('/portal/trading/lab')
    expect(await screen.findByRole('heading', { name: 'Nog geen uitslagen' })).toBeInTheDocument()
    expect(screen.getByText(/één keer per dag/)).toBeInTheDocument()
    expect(screen.getByText(/python -m blackdivision/)).toBeInTheDocument()
  })

  it('can try again after an error', async () => {
    mockFetch([VIEWER, { path: '/api/trading/lab', status: 500, body: {}, once: true }, LIST])
    const user = userEvent.setup()
    at('/portal/trading/lab')
    await user.click(await screen.findByRole('button', { name: 'Opnieuw proberen' }))
    expect(await screen.findByRole('table', { name: 'Uitslagen' })).toBeInTheDocument()
  })
})

describe('LabDetailPage', () => {
  const PATH = `/api/trading/lab/${encodeURIComponent(result.id)}`
  const open = (body: object = result) => {
    mockFetch([VIEWER, { path: PATH, body }])
    return at(`/portal/trading/lab/${encodeURIComponent(result.id)}`)
  }

  it('gives the verdict first and explains the evidence in words', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 2, name: 'EMA-trend' })).toBeInTheDocument()
    expect(screen.getByText('Geen bewijs')).toBeInTheDocument()
    expect(screen.getByText(/In 90% van die reeksen lag het gemiddelde tussen -0,40% en \+0,60%\. Nul ligt in dat bereik/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Gemiddelde trade \+0,11%/ })).toBeInTheDocument()
    expect(screen.getByText('instellingen geprobeerd')).toHaveTextContent('24')
    expect(screen.getByText('kosten per order')).toHaveTextContent('0,25%')
    expect(document.body.textContent).not.toMatch(CHEERS)
  })

  it('reads the candles with the keyboard, trades included', async () => {
    open()
    const user = userEvent.setup()
    const chart = await screen.findByRole('slider', { name: /Koers van BTC\/EUR met 6 trades/ })
    expect(chart).toHaveAttribute('aria-valuenow', '300')
    chart.focus()
    await user.keyboard('{Home}')
    expect(chart).toHaveAttribute('aria-valuenow', '1')
    expect(chart.getAttribute('aria-valuetext')).toMatch(/^25 feb 2026: open/)
    await user.keyboard('{PageUp}{PageUp}')
    expect(chart.getAttribute('aria-valuetext')).toMatch(/Trade 1, long: .* na kosten/)
  })

  it('lists the trades as a table, and shows one in the chart', async () => {
    open()
    const user = userEvent.setup()
    await user.click(await screen.findByText('6 trades in deze grafiek'))
    const table = screen.getByRole('table', { name: 'Trades in de grafiek' })
    expect(within(table).getAllByRole('row')).toHaveLength(7)
    expect(within(table).getAllByText('short (gesimuleerd)')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Toon trade 4 in de grafiek' }))
    const chart = screen.getByRole('slider', { name: /Koers van/ })
    expect(chart).toHaveFocus()
    expect(chart.getAttribute('aria-valuetext')).toMatch(/Trade 4, long/)
  })

  it('reads the curve against buying and holding', async () => {
    open()
    const user = userEvent.setup()
    const curve = await screen.findByRole('slider', { name: /Verloop van de regel naast kopen en vasthouden/ })
    curve.focus()
    await user.keyboard('{Home}')
    expect(curve.getAttribute('aria-valuetext')).toMatch(/regel 0,0%, vasthouden 0,0%/)
  })

  it('stays honest without trades, candles or numbers', async () => {
    open({ ...result, ...row({ trades: 0, interval: null, mean_trade: null, win_rate: null, profit_factor: null, sharpe: null }), trades_list: [], candles: [], equity: [] })
    expect(await screen.findByText(/te weinig trades om te berekenen/)).toBeInTheDocument()
    expect(screen.getByText(/Dat is te weinig/)).toBeInTheDocument()
    expect(screen.getByText('Bij deze uitslag zijn geen candles bewaard.')).toBeInTheDocument()
    expect(screen.getByText('Bij deze uitslag is geen verloop bewaard.')).toBeInTheDocument()
  })

  it('says when a newer run replaced the result', async () => {
    mockFetch([VIEWER])
    at('/portal/trading/lab/weg')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/bestaat niet meer/))
  })
})

it('gives no range for a handful of trades', async () => {
  const few = row({ id: 'few', trades: 7, interval: [0.022, 0.093], mean_trade: 0.05 })
  mockFetch([VIEWER, { path: '/api/trading/lab', body: { ...lab, results: [few] } }])
  at('/portal/trading/lab')
  expect(await screen.findByText('+5,00%')).toBeInTheDocument()
  expect(screen.queryByText(/2,20%/)).not.toBeInTheDocument()
})
