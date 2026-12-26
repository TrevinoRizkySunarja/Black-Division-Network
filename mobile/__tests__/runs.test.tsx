import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { AccessibilityInfo, AppState } from 'react-native'
import { setPollInterval } from '../src/lib/usePolling'
import { NewRunScreen } from '../src/screens/NewRunScreen'
import { RunScreen } from '../src/screens/RunScreen'
import { RunsScreen } from '../src/screens/RunsScreen'
import { mockFetch, renderApp } from './helpers'

type SetFocus = (focused: boolean) => void
const mockListeners = new Set<SetFocus>()
const setFocus = (focused: boolean) => mockListeners.forEach((set) => set(focused))

// Like expo-router: the effect runs on focus, and its clean-up on blur and on unmount.
jest.mock('expo-router', () => {
  const React = require('react')
  return {
    router: { replace: jest.fn(), push: jest.fn() },
    useFocusEffect: (cb: () => void) => {
      const [focused, setFocused] = React.useState(true)
      React.useEffect(() => {
        mockListeners.add(setFocused)
        return () => void mockListeners.delete(setFocused)
      }, [])
      React.useEffect(() => (focused ? cb() : undefined), [cb, focused])
    },
  }
})
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}))

/** Inside a department the level counts; the abilities the server still lists for runs do not. */
const ALL = ['chatbots', 'software', 'growth', 'admin', 'ads', 'faceless', 'data', 'books', 'trading']
const me = (level: 'view' | 'edit' | 'lead' = 'view', keys = ALL) => ({
  path: '/api/me',
  body: { id: 1, name: 'Demo', role: 'manager', abilities: ['run-teams', 'approve-actions'], departments: Object.fromEntries(keys.map((k) => [k, level])) },
})
const ROLES = ['tracker', 'predictor', 'commander', 'maker', 'reflector'] as const
const step = (position: number, over: object = {}) => ({
  position, role: ROLES[position - 1], agent: `ads_${ROLES[position - 1]}`, status: 'waiting', output: null, verdict: null, started_at: null, finished_at: null, ...over,
})
const done = (position: number, output = `Werk van stap ${position}`, over: object = {}) => step(position, { status: 'done', output, ...over })
const summary = { uuid: 'r1', department: 'ads', title: 'Poster voor De Spaak', brief: 'Een poster over de winterbeurt.', status: 'running', error: null, created_at: '2026-12-24T09:00:00Z', finished_at: null }
const running = { ...summary, result: null, steps: [done(1), step(2, { status: 'running' }), step(3), step(4), step(5)] }
const review = { ...summary, status: 'review', result: '## Poster\nLaat je fiets nakijken.', steps: [done(1), done(2), done(3), done(4), done(5, 'Klopt met de opdracht.', { verdict: 'approved' })] }
const RUN = '/api/team-runs/r1'

const FAST = 40
const wait = (ms: number) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, ms))))

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
  jest.clearAllMocks()
})
afterEach(() => {
  setPollInterval(3_000)
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false)
  jest.restoreAllMocks()
})

describe('RunsScreen', () => {
  it('lists assignments and opens one', async () => {
    const api = mockFetch([me('edit'), { path: '/api/team-runs', body: { data: [{ ...summary, status: 'review' }], last_page: 1 } }])
    await renderApp(<RunsScreen />)
    expect(await screen.findByText('Wacht op jou')).toBeTruthy()
    expect(screen.getByText('Advertising')).toBeTruthy()
    await fireEvent.press(screen.getByText('Poster voor De Spaak'))
    expect(router.push).toHaveBeenLastCalledWith('/runs/r1')
    await fireEvent.press(await screen.findByRole('button', { name: 'Nieuwe opdracht' }))
    expect(router.push).toHaveBeenLastCalledWith('/runs/new')
    expect(screen.queryByRole('button', { name: 'Oudere opdrachten' })).toBeNull()
    expect(api.callsTo('/api/team-runs')[0].url).toContain('page=1')
  })

  it('adds older assignments, without showing one twice', async () => {
    let page = 0
    const api = mockFetch([me(), { path: '/api/team-runs', body: () => (++page === 1 ? { data: [summary], last_page: 2 } : { data: [summary, { ...summary, uuid: 'r0', title: 'Oude poster' }], last_page: 2 }) }])
    await renderApp(<RunsScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Oudere opdrachten' }))
    expect(await screen.findByText('Oude poster')).toBeTruthy()
    expect(screen.getAllByText('Poster voor De Spaak')).toHaveLength(1)
    expect(api.callsTo('/api/team-runs')[1].url).toContain('page=2')
  })

  it('is read-only without the right, and says when loading fails', async () => {
    mockFetch([me(), { path: '/api/team-runs', status: 500, body: {} }])
    await renderApp(<RunsScreen />)
    expect(await screen.findByText(/kon de opdrachten niet laden/i)).toBeTruthy()
    expect(await screen.findByText(/een opdracht start je bij een afdeling waar je meewerkt/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Nieuwe opdracht' })).toBeNull()
    expect(screen.queryByText('Nog geen opdrachten.')).toBeNull()
  })
})

describe('NewRunScreen', () => {
  const list = (data: unknown[] = []) => ({ path: '/api/team-runs', body: { data } })
  const fill = async () => {
    await fireEvent.changeText(await screen.findByLabelText('Titel'), ' Poster voor De Spaak ')
    await fireEvent.changeText(screen.getByLabelText('Opdracht'), 'Een poster over de winterbeurt.')
  }

  it('offers eight departments, not trading, each with its own hint', async () => {
    mockFetch([me('edit')])
    await renderApp(<NewRunScreen />)
    expect(await screen.findAllByRole('radio')).toHaveLength(8)
    expect(screen.queryByRole('radio', { name: /trading/i })).toBeNull()
    await fireEvent.press(screen.getByRole('radio', { name: 'Administratie' }))
    expect(screen.getByText(/geen belastingadvies/)).toBeTruthy()
    await fireEvent.press(screen.getByRole('radio', { name: 'Advertising' }))
    expect(screen.getByText(/bij elke claim een bron/)).toBeTruthy()
  })

  it('offers only the departments you work in', async () => {
    mockFetch([me('edit', ['ads'])])
    await renderApp(<NewRunScreen department="books" />)
    expect(await screen.findAllByRole('radio')).toHaveLength(1)
    expect(screen.getByText(/Kies een afdeling/)).toBeTruthy()
  })

  it('says what is missing and sends nothing', async () => {
    const api = mockFetch([me('edit'), list()])
    await renderApp(<NewRunScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Start opdracht' }))
    expect(screen.getByText('Kies eerst een afdeling.')).toBeTruthy()
    await fireEvent.press(screen.getByRole('radio', { name: 'Advertising' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Start opdracht' }))
    expect(screen.getByText('Geef de opdracht een titel.')).toBeTruthy()
    expect(api.calls.filter((c) => c.method === 'POST')).toHaveLength(0)
  })

  it('starts once on a double tap and opens the run', async () => {
    const api = mockFetch([me('edit'), list(), { method: 'POST', path: '/api/team-runs', status: 201, body: { data: running }, delay: 30 }])
    await renderApp(<NewRunScreen department="ads" />)
    await fill()
    const start = screen.getByRole('button', { name: 'Start opdracht' })
    await act(async () => {
      void fireEvent.press(start)
      void fireEvent.press(start)
    })
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/runs/r1'))
    const posts = api.callsTo('/api/team-runs', 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0].body).toEqual({ department: 'ads', title: 'Poster voor De Spaak', brief: 'Een poster over de winterbeurt.' })
  })

  it('shows why the server refused', async () => {
    mockFetch([me('edit'), list(), { method: 'POST', path: '/api/team-runs', status: 422, body: { message: 'De Maker staat uit.' } }])
    await renderApp(<NewRunScreen department="ads" />)
    await fill()
    await fireEvent.press(screen.getByRole('button', { name: 'Start opdracht' }))
    expect((await screen.findByText('De Maker staat uit.')).props.accessibilityLiveRegion).toBe('polite')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('opens the run that did start when only the answer got lost, not an older one with the same text', async () => {
    let reads = 0
    const old = { ...summary, uuid: 'old' }
    mockFetch([
      me('edit'),
      { path: '/api/team-runs', body: () => ({ data: ++reads === 1 ? [old] : [old, summary] }) },
      { method: 'POST', path: '/api/team-runs', status: 504, body: {} },
    ])
    await renderApp(<NewRunScreen department="ads" />)
    await fill()
    await fireEvent.press(screen.getByRole('button', { name: 'Start opdracht' }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/runs/r1'))
  })

  it('says it did not start when the list does not have it, and that it is unsure when the list is gone too', async () => {
    const post = { method: 'POST', path: '/api/team-runs', status: 504, body: {} }
    mockFetch([me('edit'), list(), post])
    const first = await renderApp(<NewRunScreen department="ads" />)
    await fill()
    await fireEvent.press(screen.getByRole('button', { name: 'Start opdracht' }))
    expect(await screen.findByText('De opdracht is niet gestart. Probeer het opnieuw.')).toBeTruthy()
    await first.unmount()

    let reads = 0
    mockFetch([me('edit'), { path: '/api/team-runs', body: () => { if (++reads > 1) throw new Error('offline'); return { data: [] } } }, post])
    await renderApp(<NewRunScreen department="ads" />)
    await fill()
    await fireEvent.press(screen.getByRole('button', { name: 'Start opdracht' }))
    expect(await screen.findByText(/^Onbekend of de opdracht is gestart/)).toBeTruthy()
    expect(router.replace).not.toHaveBeenCalled()
  })
})

describe('RunScreen', () => {
  it('follows the steps live and stops when the run waits for the owner', async () => {
    setPollInterval(FAST)
    const states = [running, running, { ...running, steps: [done(1), done(2), step(3, { status: 'running' }), step(4), step(5)] }, review]
    let reads = 0
    const api = mockFetch([me('lead'), { path: RUN, body: () => ({ data: states[Math.min(reads++, 3)] }) }])
    await renderApp(<RunScreen uuid="r1" />)

    expect(await screen.findByText('Stap 2 van 5: Predictor is bezig.')).toBeTruthy()
    expect(screen.getByTestId('progress').props.accessibilityLiveRegion).toBe('polite')
    expect(screen.queryByRole('button', { name: 'Goedkeuren' })).toBeNull()
    expect(await screen.findByText('Het team is klaar. Het resultaat wacht op jou.')).toBeTruthy()
    const atReview = api.callsTo(RUN).length
    await wait(FAST * 5)
    expect(api.callsTo(RUN)).toHaveLength(atReview)
  })

  it('keeps the lamp of the working step still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true)
    mockFetch([me(), { path: RUN, body: { data: running } }])
    await renderApp(<RunScreen uuid="r1" />)
    await screen.findByText('Stap 2 van 5: Predictor is bezig.')
    await wait(200)
    expect(within(screen.getByTestId('step-2')).getByTestId('lamp')).toHaveAnimatedStyle({ opacity: 1 })
  })

  it('shows code, tables and links in a result as readable text', async () => {
    const result = ['| Kanaal | Budget |', '|---|---|', '| Lokaal | 50 |', '```', '# geen kop', '```', 'Zie [de bron](https://example.test).'].join('\n')
    mockFetch([me(), { path: RUN, body: { data: { ...review, result } } }])
    await renderApp(<RunScreen uuid="r1" />)
    expect(await screen.findByText('Kanaal · Budget')).toBeTruthy()
    expect(screen.getByText('Lokaal · 50')).toBeTruthy()
    expect(screen.queryByText(/---/)).toBeNull()
    expect(screen.getByText('# geen kop')).toBeTruthy()
    expect(screen.getByText('Zie de bron (https://example.test).')).toBeTruthy()
  })

  it('polls every 3 seconds by default', async () => {
    const timers = jest.spyOn(global, 'setTimeout')
    mockFetch([me(), { path: RUN, body: { data: running } }])
    await renderApp(<RunScreen uuid="r1" />)
    await screen.findByText('Stap 2 van 5: Predictor is bezig.')
    expect(timers.mock.calls.filter(([, ms]) => ms === 3_000).length).toBeGreaterThan(0)
  })

  it('does not poll without focus or with the app in the background, and reads at once on return', async () => {
    setPollInterval(FAST)
    const changes: ((state: string) => void)[] = []
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (state: string) => void) => {
      changes.push(fn)
      return { remove: () => void changes.splice(changes.indexOf(fn), 1) }
    }) as unknown as typeof AppState.addEventListener)
    const api = mockFetch([me(), { path: RUN, body: { data: running } }])
    const count = () => api.callsTo(RUN).length
    await renderApp(<RunScreen uuid="r1" />)
    await waitFor(() => expect(count()).toBeGreaterThanOrEqual(3))

    const still = async () => {
      await wait(FAST) // a request that had already started may still land
      const before = count()
      await wait(FAST * 5)
      expect(count()).toBe(before)
      return before
    }
    await act(async () => changes.forEach((fn) => fn('background')))
    const paused = await still()
    await act(async () => changes.forEach((fn) => fn('active')))
    await waitFor(() => expect(count()).toBeGreaterThanOrEqual(paused + 2))

    await act(async () => setFocus(false))
    const blurred = await still()
    expect(changes).toHaveLength(0)
    await act(async () => setFocus(true))
    await waitFor(() => expect(count()).toBeGreaterThanOrEqual(blurred + 2))
  })

  it('keeps what it has and keeps trying when a read fails', async () => {
    setPollInterval(FAST)
    let offline = false
    mockFetch([me(), { path: RUN, body: () => { if (offline) throw new Error('offline'); return { data: running } } }])
    await renderApp(<RunScreen uuid="r1" />)
    expect(await screen.findByText('Poster voor De Spaak')).toBeTruthy()
    offline = true
    expect(await screen.findByText(/even geen verbinding/i)).toBeTruthy()
    expect(screen.getByText('Poster voor De Spaak')).toBeTruthy()
    offline = false
    await waitFor(() => expect(screen.queryByText(/even geen verbinding/i)).toBeNull())
  })

  it('opens the work of a step, the verdict and a revision', async () => {
    const revised = { ...review, steps: [...review.steps.slice(0, 4), done(5, 'De bron ontbreekt.', { verdict: 'revise' }), done(6, 'Nu met bron.', { role: 'maker' }), done(7, 'Bron staat erbij.', { role: 'reflector', verdict: 'approved' })] }
    mockFetch([me(), { path: RUN, body: { data: revised } }])
    await renderApp(<RunScreen uuid="r1" />)
    expect(await screen.findByText('Laat je fiets nakijken.')).toBeTruthy()

    const fifth = within(screen.getByTestId('step-5'))
    expect(fifth.getByText('Oordeel: moet beter')).toBeTruthy()
    expect(fifth.queryByText('De bron ontbreekt.')).toBeNull()
    await fireEvent.press(fifth.getByRole('button', { name: 'Lees het werk van Reflector, stap 5' }))
    expect(fifth.getByText('De bron ontbreekt.')).toBeTruthy()
    expect(fifth.getByRole('button', { name: /^Verberg/ }).props.accessibilityState.expanded).toBe(true)
    expect(within(screen.getByTestId('step-6')).getByText('Maker (herziening)')).toBeTruthy()
    expect(within(screen.getByTestId('step-7')).getByText('Oordeel: akkoord')).toBeTruthy()
    expect(screen.queryByText(/vindt dit nog niet goed genoeg/)).toBeNull()
  })

  it('warns when the last word of the Reflector is still no', async () => {
    mockFetch([me('lead'), { path: RUN, body: { data: { ...review, steps: [...review.steps.slice(0, 4), done(5, 'Nee.', { verdict: 'revise' })] } } }])
    await renderApp(<RunScreen uuid="r1" />)
    expect(await screen.findByText(/vindt dit nog niet goed genoeg/)).toBeTruthy()
  })

  it('names a revision by a Maker who is at work again', async () => {
    mockFetch([me(), { path: RUN, body: { data: { ...running, steps: [done(1), done(2), done(3), step(4, { status: 'running' }), done(5, 'Nee.', { verdict: 'revise' })] } } }])
    await renderApp(<RunScreen uuid="r1" />)
    expect(await screen.findByText('Herziening: Maker is bezig.')).toBeTruthy()
  })

  it('approves once, and says beforehand and afterwards that nothing is sent', async () => {
    let status = 'review'
    const api = mockFetch([
      me('lead'),
      { path: RUN, body: () => ({ data: { ...review, status } }) },
      { method: 'POST', path: `${RUN}/approve`, body: () => { status = 'approved'; return { data: {} } }, delay: 30 },
    ])
    await renderApp(<RunScreen uuid="r1" />)
    const approve = await screen.findByRole('button', { name: 'Goedkeuren' })
    expect(screen.getByText(/Goedkeuren verstuurt of publiceert niets/)).toBeTruthy()
    await act(async () => {
      void fireEvent.press(approve)
      void fireEvent.press(approve)
    })
    expect(await screen.findByText('Goedgekeurd. Er is niets verstuurd of gepubliceerd.')).toBeTruthy()
    expect(api.callsTo(`${RUN}/approve`, 'POST')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Goedkeuren' })).toBeNull()
  })

  it('rejects only with a reason', async () => {
    let status = 'review'
    const api = mockFetch([
      me('lead'),
      { path: RUN, body: () => ({ data: { ...review, status, decision_note: status === 'rejected' ? 'Te druk' : null } }) },
      { method: 'POST', path: `${RUN}/reject`, body: () => { status = 'rejected'; return { data: {} } } },
    ])
    await renderApp(<RunScreen uuid="r1" />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Afwijzen' }))
    const confirm = screen.getByRole('button', { name: 'Bevestig afwijzen' })
    expect(confirm.props.accessibilityState.disabled).toBe(true)
    await fireEvent.changeText(screen.getByLabelText('Reden'), 'Te druk ')
    await fireEvent.press(screen.getByRole('button', { name: 'Bevestig afwijzen' }))
    expect(await screen.findByText('Afgewezen. Er gebeurt niets met dit concept.')).toBeTruthy()
    expect(screen.getByText('Reden: Te druk')).toBeTruthy()
    expect(api.callsTo(`${RUN}/reject`, 'POST')[0].body).toEqual({ reason: 'Te druk' })
  })

  it.each([
    ['the answer got lost but it went through', 504, 'approved', 'Goedgekeurd. Er is niets verstuurd of gepubliceerd.'],
    ['it did not go through', 500, 'review', 'Goedkeuren lukte niet. De opdracht wacht nog op jou.'],
    ['someone else had rejected it', 409, 'rejected', 'Al afgehandeld: afgewezen.'],
  ])('after an error it shows the true state: %s', async (_name, code, truth, text) => {
    let status = 'review'
    mockFetch([
      me('lead'),
      { path: RUN, body: () => ({ data: { ...review, status } }) },
      { method: 'POST', path: `${RUN}/approve`, status: code, body: () => { status = truth; return {} } },
    ])
    await renderApp(<RunScreen uuid="r1" />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Goedkeuren' }))
    expect(await screen.findByText(text)).toBeTruthy()
    expect(screen.queryByText(/Onbekend/)).toBeNull()
  })

  it('says it is unsure when the true state cannot be read either', async () => {
    let gone = false
    mockFetch([
      me('lead'),
      { path: RUN, body: () => { if (gone) throw new Error('offline'); return { data: review } } },
      { method: 'POST', path: `${RUN}/approve`, status: 504, body: () => { gone = true; return {} } },
    ])
    await renderApp(<RunScreen uuid="r1" />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Goedkeuren' }))
    expect(await screen.findByText('Onbekend of goedkeuren is gelukt. Trek omlaag om de stand op te halen.')).toBeTruthy()
  })

  it('is read-only without the right', async () => {
    mockFetch([me('edit'), { path: RUN, body: { data: review } }])
    await renderApp(<RunScreen uuid="r1" />)
    expect(await screen.findByText(/goedkeuren of afwijzen doet wie deze afdeling leidt/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Goedkeuren' })).toBeNull()
  })

  it('shows why a run failed, and a run that does not exist', async () => {
    mockFetch([me(), { path: RUN, body: { data: { ...running, status: 'failed', error: 'Het team gaf 15 minuten geen antwoord.' } } }])
    const first = await renderApp(<RunScreen uuid="r1" />)
    expect(await screen.findByText('De opdracht is mislukt. Er is niets verstuurd.')).toBeTruthy()
    expect(screen.getByText('Het team gaf 15 minuten geen antwoord.')).toBeTruthy()
    await first.unmount()
    mockFetch([me()])
    await renderApp(<RunScreen uuid="r1" />)
    expect(await screen.findByText('Deze opdracht bestaat niet.')).toBeTruthy()
  })
})
