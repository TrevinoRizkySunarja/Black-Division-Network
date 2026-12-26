import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MANAGER, VIEWER } from '../../../test/auth'
import { mockFetch, type Route } from '../../../test/fetch'
import type { Item } from '../../types'
import { ads } from '../fixtures'
import { renderPortal, withLevels } from './testing'

const ITEMS = '/api/departments/ads/items'
const item = (id: number, extra: Partial<Item> = {}): Item => ({
  id, kind: 'note', title: `Kaart ${id}`, body: null, url: null, file: null, status: 'idea', position: 0, created_by: 'Demo', updated_at: '2026-12-26T09:00:00Z', ...extra,
})
const three = [item(1, { body: 'Eerst de foto’s.' }), item(2, { position: 1, kind: 'link', url: 'https://example.test/regels' }), item(3, { status: 'busy', kind: 'file', file: { name: 'plan.pdf', size: 120_000, mime: 'application/pdf' } })]
const edit = [withLevels(MANAGER, { ads: 'edit' }), { path: '/api/departments/ads', body: { ...ads, access: 'edit' } }] as Route[]
const list = (items = three): Route => ({ path: ITEMS, body: { data: items } })
/** What the server says the first time, and after each move: the tab reads the list again. */
const lists = (...all: Item[][]): Route[] => all.map((items, i) => ({ ...list(items), once: i < all.length - 1 }))
const column = (name: string) => screen.getByRole('region', { name })
const titles = (name: string) => within(column(name)).queryAllByRole('listitem').map((l) => within(l).getByRole('heading').textContent)
const at = '/portal/company/ads/board'

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()))
afterEach(() => vi.unstubAllGlobals())

describe('Bord', () => {
  it('shows notes, links and files in three columns', async () => {
    mockFetch([...edit, list()])
    renderPortal(at)
    await screen.findByText('Eerst de foto’s.')
    expect(titles('Idee')).toEqual(['Kaart 1', 'Kaart 2'])
    expect(titles('Bezig')).toEqual(['Kaart 3'])
    expect(titles('Klaar')).toEqual([])
    expect(screen.getByRole('link', { name: /example\.test/ })).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByRole('button', { name: 'Download plan.pdf' })).toBeInTheDocument()
    expect(within(column('Bezig')).getByText(/117 kB/)).toBeInTheDocument()
  })

  it('moves with the arrow keys, keeps the focus on the card and says where it is', async () => {
    const api = mockFetch([
      ...edit,
      ...lists(three, [item(2), item(3, { status: 'busy' }), item(1, { status: 'busy', position: 1 })], [item(2), item(1, { status: 'busy' }), item(3, { status: 'busy', position: 1 })]),
      { method: 'PATCH', path: `${ITEMS}/1`, body: { data: item(1, { status: 'busy', position: 1 }) } },
    ])
    const user = userEvent.setup()
    renderPortal(at)
    const grip = await screen.findByRole('button', { name: 'Verplaats Kaart 1' })
    grip.focus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(titles('Bezig')).toEqual(['Kaart 3', 'Kaart 1']))
    expect(api.callsTo(`${ITEMS}/1`, 'PATCH')[0].body).toEqual({ status: 'busy', position: 1 })
    expect(screen.getByRole('button', { name: 'Verplaats Kaart 1' })).toHaveFocus()
    expect(await screen.findByText('Kaart 1 staat nu in Bezig, plek 2 van 2.')).toBeInTheDocument()
    await user.keyboard('{ArrowUp}')
    await waitFor(() => expect(titles('Bezig')).toEqual(['Kaart 1', 'Kaart 3']))
  })

  it('moves with the menu', async () => {
    const api = mockFetch([...edit, ...lists(three, [item(1), item(2, { status: 'done' }), item(4, { status: 'done', position: 1, title: 'Van een collega' })]), { method: 'PATCH', path: `${ITEMS}/2`, body: { data: item(2, { status: 'done' }) } }])
    const user = userEvent.setup()
    renderPortal(at)
    await user.click(await screen.findByRole('button', { name: 'Verplaats Kaart 2' }))
    await user.click(screen.getByRole('button', { name: 'Naar Klaar' }))
    await waitFor(() => expect(api.callsTo(`${ITEMS}/2`, 'PATCH')[0]?.body).toEqual({ status: 'done', position: 0 }))
    // A colleague added something meanwhile; it shows up with the move.
    await waitFor(() => expect(titles('Klaar')).toEqual(['Kaart 2', 'Van een collega']))
  })

  it('also moves in a column where the server left a hole in the numbers', async () => {
    const api = mockFetch([...edit, list([item(1, { position: 1 }), item(2, { position: 2 })]), { method: 'PATCH', path: `${ITEMS}/1`, body: { data: item(1, { position: 1 }) } }])
    const user = userEvent.setup()
    renderPortal(at)
    ;(await screen.findByRole('button', { name: 'Verplaats Kaart 1' })).focus()
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(api.callsTo(`${ITEMS}/1`, 'PATCH')[0]?.body).toEqual({ status: 'idea', position: 1 }))
  })

  it('moves by dragging', async () => {
    const api = mockFetch([...edit, ...lists(three, [item(2), item(1, { status: 'done' })]), { method: 'PATCH', path: `${ITEMS}/1`, body: { data: item(1, { status: 'done' }) } }])
    renderPortal(at)
    const card = (await screen.findByText('Eerst de foto’s.')).closest('li')!
    const dataTransfer = { types: ['text/plain'], files: [], setData: vi.fn(), getData: () => '1', effectAllowed: '', dropEffect: '' }
    fireEvent.dragStart(card, { dataTransfer })
    fireEvent.dragOver(column('Klaar'), { dataTransfer })
    fireEvent.drop(column('Klaar'), { dataTransfer })
    await waitFor(() => expect(api.callsTo(`${ITEMS}/1`, 'PATCH')[0]?.body).toEqual({ status: 'done', position: 0 }))
    expect(titles('Klaar')).toEqual(['Kaart 1'])
  })

  it('puts a card back when the server refuses the move', async () => {
    mockFetch([...edit, list(), { method: 'PATCH', path: `${ITEMS}/1`, status: 500, body: {} }])
    const user = userEvent.setup()
    renderPortal(at)
    ;(await screen.findByRole('button', { name: 'Verplaats Kaart 1' })).focus()
    await user.keyboard('{ArrowRight}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Verplaatsen lukte niet')
    expect(titles('Idee')).toEqual(['Kaart 1', 'Kaart 2'])
  })

  it('adds a note and a link where you are, and checks the address first', async () => {
    const api = mockFetch([...edit, list([]), { method: 'POST', path: ITEMS, status: 201, body: { data: item(9, { title: 'Regels', kind: 'link', url: 'https://example.test', status: 'busy' }) } }])
    const user = userEvent.setup()
    renderPortal(at)
    await user.click(await screen.findByRole('button', { name: 'Toevoegen aan Bezig' }))
    await user.click(screen.getByRole('radio', { name: 'Link' }))
    await user.type(screen.getByLabelText('Titel'), 'Regels')
    await user.type(screen.getByLabelText('Adres'), 'javascript:alert(1)')
    await user.click(screen.getByRole('button', { name: 'Zet op het bord' }))
    expect(screen.getByText('Een adres begint met https:// of http://.')).toBeInTheDocument()
    expect(api.callsTo(ITEMS, 'POST')).toHaveLength(0)
    await user.clear(screen.getByLabelText('Adres'))
    await user.type(screen.getByLabelText('Adres'), 'https://example.test')
    await user.click(screen.getByRole('button', { name: 'Zet op het bord' }))
    await waitFor(() => expect(api.callsTo(ITEMS, 'POST')[0]?.body).toEqual({ kind: 'link', title: 'Regels', body: null, url: 'https://example.test', status: 'busy' }))
    expect(await screen.findByText('Regels')).toBeInTheDocument()
  })

  it('names the limits before choosing and stops a wrong file in the browser', async () => {
    mockFetch([...edit, list([])])
    const user = userEvent.setup({ applyAccept: false })
    renderPortal(at)
    await user.click(await screen.findByRole('button', { name: 'Toevoegen aan Idee' }))
    await user.click(screen.getByRole('radio', { name: 'Bestand' }))
    expect(screen.getByText(/Hooguit 8 MB\. pdf, png, jpg, webp, txt, md, csv, xlsx of docx/)).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Bestand kiezen'), new File(['x'], 'virus.exe'))
    expect(screen.getByText(/virus\.exe kan niet op het bord/)).toBeInTheDocument()
    const big = new File(['x'], 'groot.pdf')
    Object.defineProperty(big, 'size', { value: 9 * 1024 * 1024 })
    await user.upload(screen.getByLabelText('Bestand kiezen'), big)
    expect(screen.getByText(/groot\.pdf is 9 MB\. Hooguit 8 MB/)).toBeInTheDocument()
  })

  it('uploads with progress and keeps the form when it fails', async () => {
    mockFetch([...edit, list([])])
    document.cookie = 'XSRF-TOKEN=t'
    const sent: { form: FormData; request: { status: number; responseText: string; upload: { onprogress?: (e: object) => void }; onload?: () => void; onerror?: () => void } }[] = []
    vi.stubGlobal('XMLHttpRequest', class {
      upload = {}; status = 0; responseText = ''; withCredentials = false
      open() {} setRequestHeader() {} abort() {}
      send(form: FormData) { sent.push({ form, request: this as never }) }
    })
    const user = userEvent.setup()
    renderPortal(at)
    await user.click(await screen.findByRole('button', { name: 'Toevoegen aan Idee' }))
    await user.click(screen.getByRole('radio', { name: 'Bestand' }))
    await user.upload(screen.getByLabelText('Bestand kiezen'), new File(['a,b'], 'cijfers.csv', { type: 'text/csv' }))
    expect(screen.getByLabelText('Titel')).toHaveValue('cijfers')
    await user.click(screen.getByRole('button', { name: 'Zet op het bord' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(Object.fromEntries(sent[0].form)).toMatchObject({ kind: 'file', title: 'cijfers', status: 'idea' })
    sent[0].request.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 })
    await waitFor(() => expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50'))
    Object.assign(sent[0].request, { status: 422, responseText: JSON.stringify({ message: 'x', errors: { file: ['Dit bestand is geen echte csv.'] } }) })
    sent[0].request.onload?.()
    expect(await screen.findByText('Dit bestand is geen echte csv.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Zet op het bord' }))
    await waitFor(() => expect(sent).toHaveLength(2))
    Object.assign(sent[1].request, { status: 201, responseText: JSON.stringify({ data: item(5, { title: 'cijfers', kind: 'file', file: { name: 'cijfers.csv', size: 3, mime: 'text/csv' } }) }) })
    sent[1].request.onload?.()
    expect(await screen.findByRole('button', { name: 'Download cijfers.csv' })).toBeInTheDocument()
  })

  it('deletes with a way back', async () => {
    const api = mockFetch([...edit, list(), { method: 'DELETE', path: `${ITEMS}/1`, status: 204 }, { method: 'POST', path: `${ITEMS}/1/restore`, body: { data: three[0] } }])
    const user = userEvent.setup()
    renderPortal(at)
    await user.click(await screen.findByRole('button', { name: 'Verwijder Kaart 1' }))
    await waitFor(() => expect(titles('Idee')).toEqual(['Kaart 2']))
    await user.click(await screen.findByRole('button', { name: 'Zet Kaart 1 terug' }))
    await waitFor(() => expect(titles('Idee')).toEqual(['Kaart 1', 'Kaart 2']))
    expect(api.callsTo(`${ITEMS}/1/restore`, 'POST')).toHaveLength(1)
  })

  it('edits a card in place', async () => {
    const api = mockFetch([...edit, list(), { method: 'PATCH', path: `${ITEMS}/1`, body: { data: item(1, { title: 'Foto’s', body: 'Klaar' }) } }])
    const user = userEvent.setup()
    renderPortal(at)
    await user.click(await screen.findByRole('button', { name: 'Bewerk Kaart 1' }))
    await user.clear(screen.getByLabelText('Titel'))
    await user.type(screen.getByLabelText('Titel'), 'Foto’s')
    await user.click(screen.getByRole('button', { name: 'Bewaren' }))
    await waitFor(() => expect(api.callsTo(`${ITEMS}/1`, 'PATCH')[0]?.body).toEqual({ title: 'Foto’s', body: 'Eerst de foto’s.' }))
    expect(await screen.findByRole('heading', { name: 'Foto’s' })).toBeInTheDocument()
  })

  it('is only for reading at the view level', async () => {
    mockFetch([withLevels(VIEWER, { ads: 'view' }), { path: '/api/departments/ads', body: { ...ads, access: 'view' } }, list()])
    renderPortal(at)
    await screen.findByText('Eerst de foto’s.')
    for (const name of [/Verplaats/, /Verwijder/, /Bewerk/, /Toevoegen/]) expect(within(screen.getByRole('main')).queryByRole('button', { name })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download plan.pdf' })).toBeInTheDocument()
  })
})
