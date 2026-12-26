import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DIRECTOR, MANAGER, VIEWER } from '../../../test/auth'
import { mockFetch, type Route } from '../../../test/fetch'
import type { Member } from '../../types'
import { ads } from '../fixtures'
import { renderPortal, withLevels } from './testing'

const detail: Route = { path: '/api/departments/ads', body: ads }
const ACCESS = '/api/departments/ads/access'
const people: Member[] = [
  { user_id: 1, name: 'Demo Eigenaar', email: 'e@example.test', role: 'owner', level: 'lead', fixed: true },
  { user_id: 2, name: 'Demo Kijker', email: 'k@example.test', role: 'viewer', level: null, fixed: false },
]

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()))
afterEach(() => vi.unstubAllGlobals())

describe('Toegang', () => {
  it('gives a level at once and says so; the levels of owner and director stay', async () => {
    const api = mockFetch([DIRECTOR, detail, { path: ACCESS, body: { data: people } }, { method: 'PUT', path: `${ACCESS}/2`, body: { data: { ...people[1], level: 'edit' } } }])
    const user = userEvent.setup()
    renderPortal('/portal/company/ads/access')
    const pick = await screen.findByRole('combobox', { name: 'Toegang van Demo Kijker' })
    expect(pick).toHaveDisplayValue('Geen toegang')
    await user.selectOptions(pick, 'Meewerken')
    await waitFor(() => expect(api.callsTo(`${ACCESS}/2`, 'PUT')[0]?.body).toEqual({ level: 'edit' }))
    expect(await screen.findByText('Bewaard: meewerken')).toBeInTheDocument()
    expect(within(screen.getByRole('listitem', { name: 'Demo Eigenaar' })).queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('puts the choice back when it does not work', async () => {
    mockFetch([DIRECTOR, detail, { path: ACCESS, body: { data: people } }, { method: 'PUT', path: `${ACCESS}/2`, status: 500, body: {} }])
    const user = userEvent.setup()
    renderPortal('/portal/company/ads/access')
    const pick = await screen.findByRole('combobox', { name: 'Toegang van Demo Kijker' })
    await user.selectOptions(pick, 'Leiden')
    expect(await screen.findByText(/Er is niets veranderd/)).toBeInTheDocument()
    expect(pick).toHaveDisplayValue('Geen toegang')
  })

  it('is not there for anybody else, not even by address', async () => {
    const api = mockFetch([withLevels(MANAGER, { ads: 'lead' }), detail])
    renderPortal('/portal/company/ads/access')
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent(/ads$/))
    expect(api.callsTo(ACCESS)).toHaveLength(0)
  })
})

describe('Kennis', () => {
  const entry = { id: 5, title: 'Merkstem', body: 'Kort.', category: 'brand_voice', is_active: true, department: 'ads' }
  const general = { id: 1, title: 'Openingstijden', body: 'Altijd.', category: 'faq', is_active: true, department: null }
  const lists: Route[] = [{ path: /knowledge\?department=ads/, body: { data: [entry] } }, { path: '/api/knowledge', body: { data: [general, { ...general, id: 2, title: 'Oud', is_active: false }] } }]

  it('has the own entries to edit and the general ones to read', async () => {
    const api = mockFetch([withLevels(MANAGER, { ads: 'edit' }), { ...detail, body: { ...ads, access: 'edit' } }, { method: 'POST', path: '/api/knowledge', status: 201, body: { data: entry } }, ...lists])
    const user = userEvent.setup()
    renderPortal('/portal/company/ads/knowledge')
    expect(await screen.findByRole('button', { name: 'Bewerk Merkstem' })).toBeInTheDocument()
    expect(await screen.findByText('Openingstijden')).toBeInTheDocument()
    expect(screen.queryByText('Oud')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Bewerk Openingstijden' })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Titel'), 'Nieuw')
    await user.type(screen.getByLabelText('Tekst'), 'Inhoud')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    await waitFor(() => expect(api.callsTo('/api/knowledge', 'POST')[0]?.body).toEqual({ title: 'Nieuw', body: 'Inhoud', category: 'sop', is_active: true, department: 'ads' }))
  })

  it('is only for reading at the view level', async () => {
    mockFetch([withLevels(VIEWER, { ads: 'view' }), { ...detail, body: { ...ads, access: 'view' } }, ...lists])
    renderPortal('/portal/company/ads/knowledge')
    expect(await screen.findByText('Merkstem')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Kennisitem' })).not.toBeInTheDocument()
  })
})
