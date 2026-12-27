import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MANAGER, OWNER, VIEWER } from '../../test/auth'
import { mockFetch, type Route } from '../../test/fetch'
import { tradingTeam } from '../company/fixtures'
import { renderPortal, withLevels } from '../company/section/testing'
import { listed, test as job } from './fixtures'
import { framesFor } from './names'

const TEAM = (access: string): Route => ({ path: '/api/departments/trading', body: { ...tradingTeam, access } })
const LEAD = [OWNER, TEAM('lead')]
const LIST: Route = { path: '/api/trading/jobs', body: listed([job]) }
const at = (path = '') => renderPortal(`/portal/company/trading/tests${path}`)

vi.setConfig({ testTimeout: 20_000 })
beforeEach(() => { vi.stubGlobal('scrollTo', vi.fn()) })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('says in one line that this is not for sale yet, and lists earlier tests', async () => {
  mockFetch([...LEAD, LIST])
  at()
  expect(await screen.findByText(/verkopen is in voorbereiding, tot een jurist/)).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'EMA-trend op BTC/EUR' })).toHaveAttribute('href', '/portal/company/trading/tests/x1')
})

it('tests a rule with the settings the lab chooses', async () => {
  const api = mockFetch([withLevels(MANAGER, { trading: 'edit' }), TEAM('edit'), LIST, { method: 'POST', path: '/api/trading/jobs', status: 201, body: { data: job } }, { path: '/api/trading/jobs/x1', body: { data: job } }])
  const user = userEvent.setup()
  at('?regel=supertrend')
  expect(await screen.findByLabelText(/^Regel/)).toHaveValue('supertrend')
  await user.click(screen.getByRole('radio', { name: '1 dag' }))
  await user.click(screen.getByRole('button', { name: 'Start de test' }))
  expect(await screen.findByRole('heading', { name: 'EMA-trend op BTC/EUR', level: 2 })).toBeInTheDocument()
  expect(api.callsTo('/api/trading/jobs', 'POST')[0].body).toEqual({
    kind: 'test', title: 'Supertrend op BTC/EUR, 1 dag', input: { strategy: 'supertrend', market: 'BTC/EUR', timeframe: '1d', side: 'long', params: null },
  })
})

it('takes own numbers, with a comma, and checks them first', async () => {
  const api = mockFetch([...LEAD, LIST, { method: 'POST', path: '/api/trading/jobs', status: 422, body: { errors: { 'input.params.width': ['Te breed voor deze regel.'] } } }])
  const user = userEvent.setup()
  at('?regel=supertrend')
  await user.click(await screen.findByRole('radio', { name: 'Eigen getallen' }))
  const period = screen.getByLabelText('Periode')
  await user.clear(period)
  await user.type(period, '10,5')
  await user.click(screen.getByRole('button', { name: 'Start de test' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Vul een heel getal in van 2 tot 200.')
  expect(period).toHaveFocus()
  await user.clear(period)
  await user.type(period, '14')
  await user.clear(screen.getByLabelText(/^Breedte/))
  await user.type(screen.getByLabelText(/^Breedte/), '2,5')
  await user.click(screen.getByRole('button', { name: 'Start de test' }))
  expect(await screen.findByText('Te breed voor deze regel.')).toBeInTheDocument()
  expect(api.callsTo('/api/trading/jobs', 'POST')[0].body).toMatchObject({ input: { params: { period: 14, width: 2.5 } } })
})

it('only offers what can be tested: tokens go long, on 1 hour or 1 day', async () => {
  mockFetch([...LEAD, LIST])
  const user = userEvent.setup()
  at()
  await user.selectOptions(await screen.findByLabelText('Markt'), 'NVDAx/USD')
  expect(within(screen.getByRole('radiogroup', { name: 'Candle' })).getAllByRole('radio')).toHaveLength(2)
  expect(screen.queryByRole('radiogroup', { name: 'Kant' })).not.toBeInTheDocument()
  expect(screen.getByText(/is geen aandeel/)).toBeInTheDocument()
  expect(framesFor('opening_range', 'BTC/EUR')).toEqual(['15m', '1h'])
  expect(framesFor('opening_range', 'SPYx/USD')).toEqual(['1h'])
})

it('gives a report to read, print and copy', async () => {
  mockFetch([...LEAD, { path: '/api/trading/jobs/x1', body: { data: job } }])
  const user = userEvent.setup()
  const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  const print = vi.fn()
  vi.stubGlobal('print', print)
  at('/x1')
  expect(await screen.findByRole('region', { name: 'Het rapport' })).toHaveTextContent('De regel deed 41 trades.')
  expect(screen.getByText('Geen bewijs')).toBeInTheDocument()
  expect(screen.getByText(/door het lab gekozen: snel 20, langzaam 50/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Print of bewaar als pdf' }))
  expect(print).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('button', { name: 'Kopieer de tekst' }))
  expect(await screen.findByText('Gekopieerd')).toBeInTheDocument()
  expect(write.mock.calls[0][0]).toMatch(/geen bewijs dat hij werkt[\s\S]*geen advies$/)
})

it('lets a reader read, but not start', async () => {
  mockFetch([withLevels(VIEWER, { trading: 'view' }), TEAM('view'), LIST])
  at()
  expect(await screen.findByRole('link', { name: 'EMA-trend op BTC/EUR' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Start de test' })).not.toBeInTheDocument()
})
