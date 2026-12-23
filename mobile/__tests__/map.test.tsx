import { act, fireEvent, screen, within } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { AccessibilityInfo } from 'react-native'
import { CompanyScreen } from '../src/screens/CompanyScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => {
  const React = require('react')
  return { router: { replace: jest.fn(), push: jest.fn() }, useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) }
})

// Reanimated ships this type only for its native build, which TypeScript does not pick up here.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace jest {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface Matchers<R, T = {}> {
      toHaveAnimatedStyle(style: Record<string, unknown>): R
    }
  }
}

const dept = (key: string, name: string, over: Record<string, unknown> = {}) => ({
  key, name, mission: `Missie van ${name}.`, total: 5, enabled: 5, status: { running: 0, ready: 4, needs_tool: 1 }, pending_approvals: 0, ...over,
})
const company = {
  tools: [],
  claude: { agents_total: 41, agents_enabled: 40, agents_running: 10 },
  departments: [
    dept('sales', 'Sales'),
    dept('deals', 'Deals'),
    dept('marketing', 'Marketing'),
    dept('customer', 'Klant', { enabled: 4, status: { running: 3, ready: 2, needs_tool: 0 }, pending_approvals: 1 }),
    dept('operations', 'Operatie'),
    dept('backoffice', 'Backoffice'),
    dept('intelligence', 'Intelligence'),
    dept('trading', 'Trading (papier)', { total: 6, enabled: 6, status: { running: 6, ready: 0, needs_tool: 0 } }),
  ],
  knowledge: {},
}
const ME = { path: '/api/me', body: { id: 4, name: 'Kijker', role: 'viewer', abilities: [] } }

const renderMap = async (body: unknown = company) => {
  mockFetch([ME, { path: '/api/company', body }])
  await renderApp(<CompanyScreen />)
  return within(await screen.findByTestId('company-map'))
}
const scrollTo = async (y: number) => {
  await act(async () => {
    await fireEvent.scroll(screen.getByTestId('company-scroll'), { nativeEvent: { contentOffset: { x: 0, y } } })
  })
}

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
  jest.clearAllMocks()
})
afterEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false)
})

describe('Company map', () => {
  it('pressing a tower opens that department, for all eight', async () => {
    const map = await renderMap()
    expect(map.getAllByRole('button')).toHaveLength(8)
    for (const d of company.departments) {
      await fireEvent.press(map.getByTestId(`tower-${d.key}`))
      expect(router.push).toHaveBeenLastCalledWith(`/company/${d.key}`)
    }
  })

  it('a tower says in words what its floors show', async () => {
    const map = await renderMap()
    expect(map.getByRole('button', { name: 'Klant op de kaart: 4 van 5 agents aan, 3 draait, 2 workflow klaar, 1 wacht op goedkeuring' })).toBeTruthy()
  })

  it('draws one floor per agent', async () => {
    const map = await renderMap()
    expect(within(map.getByTestId('tower-trading')).getAllByTestId('floor', { includeHiddenElements: true })).toHaveLength(6)
    expect(within(map.getByTestId('tower-sales')).getAllByTestId('floor', { includeHiddenElements: true })).toHaveLength(5)
  })

  it('keeps the department list under the map', async () => {
    await renderMap()
    await fireEvent.press(screen.getByText('Missie van Operatie.'))
    expect(router.push).toHaveBeenLastCalledWith('/company/operations')
  })

  it('leaves a department without a place on the map to the list', async () => {
    const map = await renderMap({ ...company, departments: [...company.departments, dept('labs', 'Labs')] })
    expect(map.getAllByRole('button')).toHaveLength(8)
    expect(screen.getByText('Labs')).toBeTruthy()
  })

  it('moves the far layers less than the near ones on scroll, and never on overscroll', async () => {
    const map = await renderMap()
    const shift = (id: string, y: number) => expect(map.getByTestId(id, { includeHiddenElements: true })).toHaveAnimatedStyle({ transform: [{ translateY: y }] })
    await scrollTo(100)
    shift('layer-sky', 25)
    shift('layer-row-0', 10)
    shift('layer-row-4', 0)
    await scrollTo(-80)
    shift('layer-sky', 0)
  })

  it('has no parallax with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true)
    const map = await renderMap()
    await scrollTo(100)
    expect(map.getByTestId('layer-sky', { includeHiddenElements: true })).toHaveAnimatedStyle({ transform: [{ translateY: 0 }] })
  })
})
