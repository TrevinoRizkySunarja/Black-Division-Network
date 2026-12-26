import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MANAGER, OWNER, VIEWER } from '../../../test/auth'
import { mockFetch, type Route } from '../../../test/fetch'
import { builtInText, type Text } from '../../../worlds/text'
import type { SitePage } from '../../types'
import { forgetKeptWork } from '../../useLeaveGuard'
import { ads } from '../fixtures'
import { changes } from './siteText'
import { renderPortal, withLevels } from './testing'

vi.mock('../../../worlds/WorldPreview', () => ({ WorldPreview: ({ text }: { text: Text }) => <p data-testid="preview">{text.line}</p> }))

const PAGE = '/api/departments/ads/page'
const built = builtInText('ads')
const site = (extra: Partial<SitePage> = {}): SitePage => ({ draft: null, published: null, published_at: null, published_by: null, version: 0, ...extra })
const detail = (access: 'view' | 'edit' | 'lead' = 'lead'): Route => ({ path: '/api/departments/ads', body: { ...ads, access } })
const get = (body: SitePage, once = false): Route => ({ path: PAGE, body, once })
const at = '/portal/company/ads/website'
const line = () => screen.findByLabelText('Eerste zin')
const write = async (user: ReturnType<typeof userEvent.setup>, text: string) => { const f = await line(); await user.clear(f); await user.type(f, text) }

// The tab loads on demand, with the whole page of the site in it. The first load is slow, and not what these tests are about.
beforeAll(async () => { await import('./WebsiteTab') }, 30_000)
vi.setConfig({ testTimeout: 20_000 }) // whole pages with a lot of typing: slow on a busy computer
beforeEach(() => { vi.stubGlobal('scrollTo', vi.fn()); forgetKeptWork() })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('Website', () => {
  it('starts from the text of the site, shows the page next to it and counts', async () => {
    mockFetch([OWNER, detail(), get(site())])
    const user = userEvent.setup()
    renderPortal(at)
    expect(await line()).toHaveValue(built.line)
    await write(user, 'Een nieuwe zin.')
    await waitFor(() => expect(screen.getByTestId('preview')).toHaveTextContent('Een nieuwe zin.'))
    expect(screen.getByText('15 / 160')).toBeInTheDocument()
    expect(screen.getByText(/GitHub Pages volgt het portaal niet/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Ligt vast' })).toBeInTheDocument()
  })

  it('saves a draft with the version it started from', async () => {
    const mine = { ...built, line: 'Nieuw.' }
    const api = mockFetch([withLevels(MANAGER, { ads: 'edit' }), detail('edit'), get(site({ version: 4 })), { method: 'PUT', path: PAGE, body: site({ draft: mine, version: 5 }) }])
    const user = userEvent.setup()
    renderPortal(at)
    await write(user, 'Nieuw.')
    await user.click(screen.getByRole('button', { name: 'Concept bewaren' }))
    await waitFor(() => expect(api.callsTo(PAGE, 'PUT')[0]?.body).toEqual({ text: mine, version: 4 }))
    expect(await screen.findByText(/Concept bewaard\. De website is nog niet veranderd/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publiceren' })).not.toBeInTheDocument()
  })

  it('takes no words while it saves, so none get lost', async () => {
    mockFetch([OWNER, detail(), get(site()), { method: 'PUT', path: PAGE, body: site({ draft: { ...built, line: 'Nieuw.' }, version: 1 }) }])
    const answer = fetch
    let go = () => {}
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      if (init?.method === 'PUT') await new Promise<void>((done) => { go = done })
      return answer(input, init)
    })
    const user = userEvent.setup()
    renderPortal(at)
    await write(user, 'Nieuw.')
    await user.click(screen.getByRole('button', { name: 'Concept bewaren' }))
    await user.type(await line(), ' Nog meer')
    expect(await line()).toHaveAttribute('readonly')
    expect(await line()).toHaveValue('Nieuw.')
    expect(screen.getByRole('button', { name: 'Regel erbij: Wat je krijgt' })).toBeDisabled()
    go()
    await screen.findByText(/Concept bewaard\. De website/)
    expect(await line()).not.toHaveAttribute('readonly')
  })

  it('publishes what is on the screen, after showing what changes', async () => {
    const mine = { ...built, line: 'Nieuw.' }
    const api = mockFetch([
      OWNER, detail(), get(site()), { method: 'PUT', path: PAGE, body: site({ draft: mine, version: 1 }) },
      { method: 'POST', path: `${PAGE}/publish`, body: site({ published: mine, published_at: '2026-12-26T10:00:00Z', published_by: 'Demo', version: 2 }) },
    ])
    const user = userEvent.setup()
    renderPortal(at)
    expect(await screen.findByRole('button', { name: 'Publiceren' })).toBeDisabled()
    await write(user, 'Nieuw.')
    await user.click(screen.getByRole('button', { name: 'Publiceren' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Dit verandert er op de website' })
    expect(within(dialog).getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['Eerste zin'])
    expect(within(dialog).getByText(built.line)).toBeInTheDocument()
    expect(api.callsTo(`${PAGE}/publish`, 'POST')).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Zet online' }))
    await waitFor(() => expect(api.callsTo(`${PAGE}/publish`, 'POST')[0]?.body).toEqual({ version: 1 }))
    expect(await screen.findByText(/^Gepubliceerd\./)).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('goes back to the text of the site after a question', async () => {
    const api = mockFetch([OWNER, detail(), get(site({ published: { ...built, line: 'Oud.' }, published_at: '2026-12-25T10:00:00Z', version: 3 })), { method: 'POST', path: `${PAGE}/revert`, body: site({ version: 4 }) }])
    const user = userEvent.setup()
    renderPortal(at)
    await user.click(await screen.findByRole('button', { name: 'Terug naar de basistekst' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Ja, zet terug' }))
    await waitFor(() => expect(api.callsTo(`${PAGE}/revert`, 'POST')[0]?.body).toEqual({ version: 3 }))
    await waitFor(async () => expect(await line()).toHaveValue(built.line))
  })

  it('keeps my text when somebody else saved first, and lets me choose', async () => {
    const theirs = site({ draft: { ...built, line: 'Van een ander.' }, version: 7 })
    const api = mockFetch([OWNER, detail(), get(site({ version: 6 }), true), get(theirs), { method: 'PUT', path: PAGE, status: 409, body: { message: 'x' }, once: true }, { method: 'PUT', path: PAGE, body: site({ draft: { ...built, line: 'Van mij.' }, version: 8 }) }])
    const user = userEvent.setup()
    renderPortal(at)
    await write(user, 'Van mij.')
    await user.click(screen.getByRole('button', { name: 'Concept bewaren' }))
    const conflict = await screen.findByRole('alert', { name: 'Iemand anders heeft intussen bewaard' })
    expect(within(conflict).getByText('Van een ander.')).toBeInTheDocument()
    expect(await line()).toHaveValue('Van mij.')
    await user.click(within(conflict).getByRole('button', { name: 'Mijn tekst bewaren' }))
    await waitFor(() => expect(api.callsTo(PAGE, 'PUT')[1]?.body).toMatchObject({ version: 7, text: { line: 'Van mij.' } }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('puts the message of the server at the field', async () => {
    mockFetch([OWNER, detail(), get(site()), { method: 'PUT', path: PAGE, status: 422, body: { message: 'x', errors: { 'text.facts.1': ['Gebruik gewone tekst, zonder HTML.'] } } }])
    const user = userEvent.setup()
    renderPortal(at)
    await user.type(await screen.findByLabelText('Feit 2'), ' <b>x</b>')
    await user.click(screen.getByRole('button', { name: 'Concept bewaren' }))
    expect(await screen.findByLabelText('Feit 2')).toHaveAccessibleDescription(expect.stringContaining('zonder HTML'))
  })

  it('adds and removes lines within the limits', async () => {
    mockFetch([OWNER, detail(), get(site({ draft: { ...built, get: ['a', 'b', 'c'] } }))])
    const user = userEvent.setup()
    renderPortal(at)
    await line()
    expect(screen.queryByRole('button', { name: /Haal regel 1 weg: Wat je krijgt/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Regel erbij: Wat je krijgt' }))
    expect(screen.getByLabelText('Wat je krijgt, regel 4')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Publiceren' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByText('Dit mag niet leeg zijn.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Haal regel 4 weg: Wat je krijgt' }))
    expect(screen.queryByLabelText('Wat je krijgt, regel 4')).not.toBeInTheDocument()
  })

  it('warns before leaving, and has the text again on return', async () => {
    mockFetch([OWNER, detail(), get(site())])
    const user = userEvent.setup()
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderPortal(at)
    await write(user, 'Half af.')
    const nav = screen.getByRole('navigation', { name: 'Onderdelen van Advertising' })
    await user.click(within(nav).getByRole('link', { name: 'Team' }))
    expect(ask).toHaveBeenCalledTimes(1)
    expect(await line()).toHaveValue('Half af.')
    expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(false)
    ask.mockReturnValue(true)
    await user.click(within(nav).getByRole('link', { name: 'Team' }))
    await screen.findByRole('region', { name: 'Het team' })
    await user.click(within(nav).getByRole('link', { name: 'Website' }))
    expect(await line()).toHaveValue('Half af.')
    expect(screen.getByText(/Het staat er weer/)).toBeInTheDocument()
  })

  it('is only the page for who reads', async () => {
    mockFetch([withLevels(VIEWER, { ads: 'view' }), detail('view'), get(site())])
    renderPortal(at)
    expect(await screen.findByTestId('preview')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Concept|Publiceren|basistekst/ })).not.toBeInTheDocument()
  })
})

describe('changes', () => {
  it('names a line that is added in a list once, and a new order as an order', () => {
    expect(changes(built, { ...built, get: ['Nieuw', ...built.get] })).toEqual([{ label: 'Wat je krijgt', was: [], now: ['Nieuw'] }])
    expect(changes(built, { ...built, need: [...built.need].reverse() })[0].label).toBe('Wat we van je nodig hebben, volgorde')
    expect(changes(built, built)).toEqual([])
  })
})
