import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as Linking from 'expo-linking'
import * as SecureStore from 'expo-secure-store'
import { Share } from 'react-native'
import { DocumentsScreen } from '../src/screens/DocumentsScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => {
  const React = require('react')
  return { router: { replace: jest.fn(), push: jest.fn() }, useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) }
})
jest.mock('expo-linking', () => ({ openURL: jest.fn(async () => true) }))

const me = (abilities: string[]) => ({ path: '/api/me', body: { id: 1, name: 'Demo', role: 'director', abilities } })
const totals = (net: number) => ({ net, vat: 0, gross: net })
const proposal = { uuid: 'u1', status: 'draft', client: { company: 'De Spaak', contact_name: 'Jan' }, version: 1, totals: { once: totals(35000), month: totals(7900) }, valid_until: '2027-01-06', agreed: null, kickoff: null }
const list = (over: object = {}) => ({ path: '/api/documents', body: { data: [{ ...proposal, ...over }] } })
const share = jest.spyOn(Share, 'share')

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
  jest.clearAllMocks()
  share.mockResolvedValue({ action: 'sharedAction', activityType: undefined })
})

it('asks again with the amount, then shares the link', async () => {
  const api = mockFetch([me(['send-documents']), list(), { method: 'POST', path: '/api/documents/u1/send', body: { data: { token: 't', url: 'https://site.test/d#t' } } }])
  await renderApp(<DocumentsScreen />)
  await fireEvent.press(await screen.findByText('Klaarzetten voor klant'))
  expect(screen.getByText(/vastzetten voor jan: € 350,00 eenmalig \+ € 79,00 per maand/i)).toBeTruthy()
  expect(api.callsTo('/api/documents/u1/send', 'POST')).toHaveLength(0)
  await fireEvent.press(screen.getByText('Ja, zet vast en deel'))
  await waitFor(() => expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('https://site.test/d#t') }))
  expect(api.callsTo('/api/documents/u1/send', 'POST')).toHaveLength(1)
})

it('makes a new link for a proposal that is already with the client', async () => {
  mockFetch([me(['send-documents']), list({ status: 'sent' }), { method: 'POST', path: '/api/documents/u1/link', body: { data: { url: 'https://site.test/d#n' } } }])
  await renderApp(<DocumentsScreen />)
  await fireEvent.press(await screen.findByText('Nieuwe link delen'))
  expect(await screen.findByText('Deel link')).toBeTruthy()
  expect(share).toHaveBeenCalledTimes(1)
})

it('asks before it withdraws', async () => {
  const api = mockFetch([me(['send-documents']), list({ status: 'sent' }), { method: 'POST', path: '/api/documents/u1/withdraw', body: { data: {} } }])
  await renderApp(<DocumentsScreen />)
  await fireEvent.press(await screen.findByText('Intrekken'))
  expect(api.callsTo('/api/documents/u1/withdraw', 'POST')).toHaveLength(0)
  await fireEvent.press(screen.getByText('Ja, trek in'))
  await waitFor(() => expect(api.callsTo('/api/documents/u1/withdraw', 'POST')).toHaveLength(1))
})

it('reads the list again when the answer got lost', async () => {
  const api = mockFetch([me(['send-documents']), list(), { method: 'POST', path: '/api/documents/u1/send', status: 502, body: {} }])
  await renderApp(<DocumentsScreen />)
  await fireEvent.press(await screen.findByText('Klaarzetten voor klant'))
  const before = api.callsTo('/api/documents').length
  await fireEvent.press(screen.getByText('Ja, zet vast en deel'))
  expect(await screen.findByText(/geen antwoord van de server/i)).toBeTruthy()
  expect(api.callsTo('/api/documents').length).toBeGreaterThan(before)
})

it('shows the agreement and puts the kickoff in the calendar', async () => {
  mockFetch([me([]), list({ status: 'agreed', agreed: { name: 'Jan de Vries', accepted_at: '2026-12-23T13:12:00Z' }, kickoff: { at: '2027-01-05T09:00:00Z', minutes: 30 } })])
  await renderApp(<DocumentsScreen />)
  expect(await screen.findByText(/akkoord van jan de vries/i)).toBeTruthy()
  await fireEvent.press(screen.getByText('Voeg toe aan agenda'))
  expect(Linking.openURL).toHaveBeenCalledWith(expect.stringContaining('dates=20270105T090000Z/20270105T093000Z'))
})

it('is read-only without the right', async () => {
  mockFetch([me([]), list()])
  await renderApp(<DocumentsScreen />)
  expect(await screen.findByText('De Spaak')).toBeTruthy()
  expect(screen.queryByText('Klaarzetten voor klant')).toBeNull()
})
