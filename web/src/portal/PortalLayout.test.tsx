import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes, useSearchParams } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OWNER, VIEWER, renderWithAuth } from '../test/auth'
import { mockFetch } from '../test/fetch'
import { PortalLayout } from './PortalLayout'

function Hub() {
  const [, setParams] = useSearchParams()
  return (
    <>
      <p>pagina hub</p>
      <button type="button" onClick={() => setParams({ a: '1' })}>zelfde pagina</button>
      <Link to="/portal/agents/ads.ads_maker">naar agent</Link>
    </>
  )
}

const renderAt = (path = '/portal/hub') =>
  renderWithAuth(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/portal" element={<PortalLayout />}>
          <Route index element={<p>pagina inbox</p>} />
          <Route path="hub" element={<Hub />} />
          <Route path="company/:key/lab/:id" element={<p>pagina uitslag</p>} />
          <Route path="reports" element={<p>pagina rapporten</p>} />
          <Route path="agents/:key" element={<p>pagina agent</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

const setMedia = (reduced: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduce'), addEventListener() {}, removeEventListener() {} }))

/** Stands in for the View Transitions API: like the browser, it runs the update later, not at once. */
function stubTransitions() {
  const updates: (() => void)[] = []
  const start = vi.fn((update: () => void) => {
    updates.push(update)
    return { ready: Promise.resolve(), finished: Promise.resolve(), updateCallbackDone: Promise.resolve(), skipTransition: vi.fn() }
  })
  Object.assign(document, { startViewTransition: start })
  return { start, flush: () => act(() => updates.splice(0).forEach((u) => u())) }
}

beforeEach(() => {
  setMedia(false)
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => {
  Reflect.deleteProperty(document, 'startViewTransition')
  localStorage.removeItem('bd_motion')
  vi.unstubAllGlobals()
})

describe('PortalLayout navigation', () => {
  it('has every section once, also the ones behind Meer', async () => {
    mockFetch([OWNER])
    renderAt()

    await screen.findByRole('link', { name: 'Team' })
    const departments = within(screen.getByRole('group', { name: 'Afdelingen' })).getAllByRole('link').map((l) => l.textContent)
    expect(departments).toHaveLength(9)
    const nav = screen.getByRole('navigation', { name: 'Hoofdmenu' })
    const names = within(nav).getAllByRole('link').map((l) => l.textContent).filter((l) => !departments.includes(l ?? ''))
    expect(names).toEqual(['Hub', 'Inbox', 'Bedrijf', 'Opdrachten', 'Gesprekken', 'Formulieren', 'Voorstellen', 'Kennisbank', 'Rapporten', 'Activiteit', 'Exporteren', 'Team'])
    expect(within(nav).getAllByRole('button', { name: 'Uitloggen' })).toHaveLength(1)
  })

  it('opens and closes the rest of the menu, and Escape gives the focus back', async () => {
    mockFetch([VIEWER])
    const user = userEvent.setup()
    renderAt()

    const more = await screen.findByRole('button', { name: 'Meer' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await user.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    await user.tab()
    await user.keyboard('{Escape}')
    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(more).toHaveFocus()

    await user.click(more)
    await user.click(screen.getByRole('link', { name: 'Rapporten' }))
    expect(await screen.findByText('pagina rapporten')).toBeInTheDocument()
    expect(more).toHaveAttribute('aria-expanded', 'false')
  })

  it('marks the current section, and Bedrijf on an agent page', async () => {
    mockFetch([VIEWER])
    renderAt('/portal/agents/ads.ads_maker')

    expect(await screen.findByRole('link', { name: 'Bedrijf' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('link', { name: 'Inbox' })).not.toHaveAttribute('aria-current')
    expect(document.title).toMatch(/^Bedrijf/)
  })
})

describe('PortalLayout, departments', () => {
  it('marks the department of the tab and of the agent, and leaves them out for who has none', async () => {
    mockFetch([OWNER])
    const { unmount } = renderAt('/portal/company/trading/lab/ema')
    expect(await screen.findByRole('link', { name: 'Trading' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('link', { name: 'Data' })).not.toHaveAttribute('aria-current')
    unmount()
    mockFetch([VIEWER])
    renderAt()
    await screen.findByRole('link', { name: 'Bedrijf' })
    expect(screen.queryByRole('group', { name: 'Afdelingen' })).not.toBeInTheDocument()
  })
})

describe('page transitions', () => {
  it('swaps the page at once where the browser has no View Transitions', async () => {
    mockFetch([VIEWER])
    const user = userEvent.setup()
    renderAt()

    await user.click(await screen.findByRole('link', { name: 'Rapporten' }))
    expect(screen.getByText('pagina rapporten').parentElement).toHaveClass('bd-page-in')
    expect(screen.queryByText('pagina hub')).not.toBeInTheDocument()
  })

  it('swaps the page inside a View Transition where supported', async () => {
    mockFetch([VIEWER])
    const view = stubTransitions()
    const user = userEvent.setup()
    renderAt()

    await user.click(await screen.findByRole('link', { name: 'naar agent' }))
    expect(view.start).toHaveBeenCalledTimes(1)
    expect(document.documentElement.dataset.nav).toBe('in')
    expect(screen.getByText('pagina hub')).toBeInTheDocument()

    view.flush()
    expect(screen.getByText('pagina agent')).toBeInTheDocument()
    expect(screen.queryByText('pagina hub')).not.toBeInTheDocument()
  })

  it('ends on the last page when two navigations follow each other quickly', async () => {
    mockFetch([VIEWER])
    const view = stubTransitions()
    const user = userEvent.setup()
    renderAt()

    await user.click(await screen.findByRole('link', { name: 'Rapporten' }))
    await user.click(screen.getByRole('link', { name: 'Inbox' }))
    view.flush()
    expect(screen.getByText('pagina inbox')).toBeInTheDocument()
    expect(screen.queryByText('pagina rapporten')).not.toBeInTheDocument()
  })

  it('leaves the page alone when only the query changes', async () => {
    mockFetch([VIEWER])
    const view = stubTransitions()
    const user = userEvent.setup()
    renderAt()

    await user.click(await screen.findByRole('button', { name: 'zelfde pagina' }))
    expect(view.start).not.toHaveBeenCalled()
    expect(screen.getByText('pagina hub')).toBeInTheDocument()
  })

  it.each([
    ['the device asks for less motion', () => setMedia(true)],
    ['the visitor switched motion off here', () => localStorage.setItem('bd_motion', 'reduce')],
  ])('has no transition when %s', async (_, off) => {
    off()
    mockFetch([VIEWER])
    const view = stubTransitions()
    const user = userEvent.setup()
    renderAt()

    await user.click(await screen.findByRole('link', { name: 'Rapporten' }))
    await waitFor(() => expect(screen.getByText('pagina rapporten')).toBeInTheDocument())
    expect(view.start).not.toHaveBeenCalled()
  })
})
