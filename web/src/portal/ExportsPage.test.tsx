import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MANAGER, OWNER, renderWithAuth } from '../test/auth'
import { mockFetch, type Route as MockRoute } from '../test/fetch'
import { ExportsPage, isoDate } from './ExportsPage'
import { PortalLayout } from './PortalLayout'

const xlsx = (): MockRoute => ({
  path: '/api/exports/conversations',
  blob: new Blob(['PK']),
  headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="black-division-conversations-2026-12-01-2026-12-20.xlsx"',
  },
})

const renderPage = () => renderWithAuth(<MemoryRouter><ExportsPage /></MemoryRouter>)
const exportCalls = (api: ReturnType<typeof mockFetch>) => api.calls.filter((c) => c.url.includes('/api/exports/'))

let clicked: HTMLAnchorElement[]
beforeEach(() => {
  clicked = []
  URL.createObjectURL = vi.fn(() => 'blob:fake')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push(this)
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ExportsPage', () => {
  it('shows the nav item for the owner but not for a manager', async () => {
    const layout = (
      <MemoryRouter initialEntries={['/portal/hub']}>
        <Routes><Route path="/portal" element={<PortalLayout />}><Route path="hub" element={<p>hub</p>} /></Route></Routes>
      </MemoryRouter>
    )
    mockFetch([OWNER])
    const first = renderWithAuth(layout)
    expect(await screen.findByRole('link', { name: 'Exporteren' })).toBeInTheDocument()
    first.unmount()

    mockFetch([MANAGER])
    renderWithAuth(layout)
    await screen.findByText('hub')
    await screen.findByRole('link', { name: 'Hub' })
    expect(screen.queryByRole('link', { name: 'Exporteren' })).not.toBeInTheDocument()
  })

  it('shows no-access and makes no request without the ability', async () => {
    const api = mockFetch([MANAGER])
    renderPage()
    expect(await screen.findByText('Geen toegang')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /download/i })).not.toBeInTheDocument()
    expect(exportCalls(api)).toHaveLength(0)
  })

  it('starts with the last 30 days, today included, like the "30 dagen" preset', async () => {
    mockFetch([OWNER])
    renderPage()
    await screen.findByText('Exporteren')

    const start = new Date()
    start.setDate(start.getDate() - 29)
    expect(screen.getByLabelText('Van')).toHaveValue(isoDate(start))
    expect(screen.getByLabelText('Tot en met')).toHaveValue(isoDate(new Date()))
  })

  it('presets fill the dates', async () => {
    mockFetch([OWNER])
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Exporteren')

    await user.click(screen.getByRole('button', { name: '7 dagen' }))
    const today = new Date()
    const start = new Date()
    start.setDate(today.getDate() - 6)
    expect(screen.getByLabelText('Van')).toHaveValue(isoDate(start))
    expect(screen.getByLabelText('Tot en met')).toHaveValue(isoDate(today))

    await user.click(screen.getByRole('button', { name: 'Dit jaar' }))
    expect(screen.getByLabelText('Van')).toHaveValue(`${today.getFullYear()}-01-01`)
  })

  it('blocks bad ranges without a request', async () => {
    const api = mockFetch([OWNER])
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Exporteren')

    await user.clear(screen.getByLabelText('Van'))
    await user.type(screen.getByLabelText('Van'), '2026-12-10')
    await user.clear(screen.getByLabelText('Tot en met'))
    await user.type(screen.getByLabelText('Tot en met'), '2026-12-01')
    await user.click(screen.getByRole('button', { name: /download/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('begindatum mag niet na de einddatum')

    await user.clear(screen.getByLabelText('Van'))
    await user.type(screen.getByLabelText('Van'), '2024-01-01')
    await user.clear(screen.getByLabelText('Tot en met'))
    await user.type(screen.getByLabelText('Tot en met'), '2026-12-01')
    await user.click(screen.getByRole('button', { name: /download/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('maximaal 366 dagen')
    expect(exportCalls(api)).toHaveLength(0)
  })

  it('downloads with the right URL and the server filename', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = mockFetch([OWNER, xlsx()])
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Exporteren')
    await user.clear(screen.getByLabelText('Van'))
    await user.type(screen.getByLabelText('Van'), '2026-12-01')
    await user.clear(screen.getByLabelText('Tot en met'))
    await user.type(screen.getByLabelText('Tot en met'), '2026-12-20')

    await user.click(screen.getByRole('button', { name: /download/i }))

    await waitFor(() => expect(clicked).toHaveLength(1))
    expect(exportCalls(api)[0].url).toContain('/api/exports/conversations?from=2026-12-01&to=2026-12-20')
    expect(clicked[0].download).toBe('black-division-conversations-2026-12-01-2026-12-20.xlsx')
    // Revoking the link in the same tick as the click can cancel the download in some browsers.
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1_000)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake')
    expect(await screen.findByRole('status')).toHaveTextContent('black-division-conversations-2026-12-01-2026-12-20.xlsx')
  })

  it('uses the chosen type', async () => {
    const api = mockFetch([OWNER, { path: '/api/exports/kpis', blob: new Blob(['PK']) }])
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Exporteren')
    await user.click(screen.getByRole('radio', { name: /KPI/ }))
    await user.click(screen.getByRole('button', { name: /download/i }))
    await waitFor(() => expect(clicked).toHaveLength(1))
    expect(exportCalls(api)[0].url).toContain('/api/exports/kpis?')
    expect(clicked[0].download).toBe('export.xlsx')
  })

  it('shows the server message on 422', async () => {
    mockFetch([OWNER, { path: '/api/exports/conversations', status: 422, body: { message: 'De periode is te lang.' } }])
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Exporteren')
    await user.click(screen.getByRole('button', { name: /download/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('De periode is te lang.')
    expect(clicked).toHaveLength(0)
  })

  it('shows a no-access text on 403 and a rate-limit text on 429', async () => {
    const routes: MockRoute[] = [
      OWNER,
      { path: '/api/exports/conversations', status: 403, body: { message: 'Forbidden' }, once: true },
      { path: '/api/exports/conversations', status: 429, body: {} },
    ]
    mockFetch(routes)
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Exporteren')
    await user.click(screen.getByRole('button', { name: /download/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('geen toegang')
    await user.click(screen.getByRole('button', { name: /download/i }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Te veel exports'))
  })
})
