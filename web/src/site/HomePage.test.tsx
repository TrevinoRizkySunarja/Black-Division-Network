import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockFetch } from '../test/fetch'
import { WORLDS } from '../worlds/worlds'
import { HomePage } from './HomePage'

// jsdom has no WebGL, so this is the version in standing pictures: the whole story without 3D
describe('HomePage without 3D', () => {
  const scrollTo = vi.fn()
  beforeEach(() => { scrollTo.mockClear(); vi.stubGlobal('scrollTo', scrollTo) })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

  function open() {
    mockFetch([{ path: '/api/widget/config', body: { business_name: 'Black Division', greeting: 'Hoi', primary_color: '#3F6212', language: 'nl' } }])
    render(<MemoryRouter><HomePage /></MemoryRouter>)
    return userEvent.setup()
  }

  it('tells the whole story as text: nine worlds, one team, contact', () => {
    open()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Night Operations.')
    expect(screen.getByText('Jij slaapt. Wij doen het werk.')).toBeInTheDocument()
    const main = within(screen.getByRole('main'))
    for (const w of WORLDS) expect(main.getByRole('heading', { level: 2, name: w.name })).toBeInTheDocument()
    for (const role of ['Tracker', 'Predictor', 'Commander', 'Maker', 'Reflector']) expect(main.getByRole('heading', { level: 3, name: role })).toBeInTheDocument()
    expect(screen.getByRole('form', { name: /contactformulier/i })).toBeInTheDocument()
  })

  it('has one footer, next to the main part, so a screen reader can jump to it', () => {
    open()
    expect(screen.getByRole('main')).not.toContainElement(screen.getByRole('contentinfo'))
  })

  it('links every world to its own page', () => {
    open()
    for (const w of WORLDS) {
      const links = [...document.getElementById(w.key)!.querySelectorAll('a')]
      expect(links.map((a) => a.getAttribute('href')), w.key).toEqual([`/diensten/${w.key}`])
    }
  })

  it('says that trading is paper and not for sale', () => {
    open()
    const trading = document.getElementById('trading')!
    expect(trading).toHaveTextContent(/niet te koop/)
    expect(trading).toHaveTextContent(/geen echt geld, geen advies/)
  })

  it('names no price outside the pages of the services', () => {
    open()
    expect(screen.getByRole('main')).not.toHaveTextContent('€')
  })

  it('steps through the story with the arrow keys, but never while someone is typing', () => {
    open()
    scrollTo.mockClear()
    act(() => { fireEvent.keyDown(document.body, { key: 'ArrowRight' }) })
    expect(scrollTo).toHaveBeenCalledTimes(1)
    act(() => { fireEvent.keyDown(screen.getByLabelText('Naam'), { key: 'ArrowRight' }) })
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it('goes to a world from the dock and marks it', async () => {
    const user = open()
    const dock = within(screen.getByRole('navigation', { name: 'Onderdelen' }))
    expect(dock.getAllByRole('link')).toHaveLength(9)
    await user.click(dock.getByRole('link', { name: 'Administratie' }))
    expect(dock.getByRole('link', { name: 'Administratie' })).toHaveAttribute('aria-current', 'true')
  })

  it('offers no film where the browser cannot play it', () => {
    open()
    expect(screen.queryByRole('button', { name: 'Met beweging bekijken' })).toBeNull()
  })

  it('shows the business address only when the build has one', () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', '')
    const { unmount } = render(<MemoryRouter><HomePage /></MemoryRouter>)
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
    unmount()
    vi.stubEnv('VITE_CONTACT_EMAIL', 'info@example.test')
    open()
    expect(document.querySelector('.w-contact a[href^="mailto:"]')).toHaveAttribute('href', 'mailto:info@example.test')
  })

  it('opens the chat from the contact section', async () => {
    const user = open()
    await user.click(screen.getByRole('button', { name: 'Open de chat' }))
    expect(screen.getByRole('button', { name: 'Sluiten', expanded: true })).toBeInTheDocument()
  })
})
