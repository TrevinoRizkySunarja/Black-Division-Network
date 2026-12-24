import { act, fireEvent, screen, within } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { AccessibilityInfo, StyleSheet } from 'react-native'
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
  claude: { agents_total: 52, agents_enabled: 51, agents_running: 10 },
  departments: [
    dept('chatbots', 'AI-chatbots', { enabled: 4, status: { running: 3, ready: 2, needs_tool: 0 }, pending_approvals: 1 }),
    dept('software', 'Software en apps', { accent: '#123456' }),
    dept('growth', 'Research, marketing en sales'),
    dept('admin', 'Administratie', { total: 6 }),
    dept('ads', 'Advertising'),
    dept('faceless', 'Faceless media'),
    dept('data', 'Data-analyse en data science'),
    dept('books', 'Boekverkoop'),
    dept('trading', 'Trading (papier)', { total: 11, enabled: 11, status: { running: 11, ready: 0, needs_tool: 0 }, for_sale: false }),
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
  it('pressing a tower opens that department, for all nine', async () => {
    const map = await renderMap()
    expect(map.getAllByRole('button')).toHaveLength(9)
    for (const d of company.departments) {
      await fireEvent.press(map.getByTestId(`tower-${d.key}`))
      expect(router.push).toHaveBeenLastCalledWith(`/company/${d.key}`)
    }
  })

  it('a tower says in words what its floors show', async () => {
    const map = await renderMap()
    expect(map.getByRole('button', { name: 'AI-chatbots op de kaart: 4 van 5 agents aan, 3 draait, 2 workflow klaar, 1 wacht op goedkeuring' })).toBeTruthy()
  })

  it('draws one floor per agent', async () => {
    const map = await renderMap()
    expect(within(map.getByTestId('tower-trading')).getAllByTestId('floor', { includeHiddenElements: true })).toHaveLength(11)
    expect(within(map.getByTestId('tower-software')).getAllByTestId('floor', { includeHiddenElements: true })).toHaveLength(5)
  })

  it('gives every tower its own place, 48 dp wide or more, with no two touch areas over each other', async () => {
    const map = await renderMap()
    const areas = company.departments.map((d) => {
      const { left, top, width, height } = StyleSheet.flatten(map.getByTestId(`tower-${d.key}`).props.style)
      return { left, top, right: left + width, bottom: top + height, width, height }
    })
    for (const [i, a] of areas.entries()) {
      expect(a.width).toBeGreaterThanOrEqual(48)
      expect(a.height).toBeGreaterThanOrEqual(48)
      for (const b of areas.slice(i + 1)) expect(a.left < b.right - 0.01 && b.left < a.right - 0.01 && a.top < b.bottom && b.top < a.bottom).toBe(false)
    }
  })

  it('puts a lamp only on a tower that waits for the owner, and calls trading paper', async () => {
    const map = await renderMap()
    const hidden = { includeHiddenElements: true }
    expect(map.getAllByTestId('pending-lamp', hidden)).toHaveLength(1)
    expect(within(map.getByTestId('tower-chatbots')).getByText('1 wacht op jou', hidden)).toBeTruthy()
    expect(within(map.getByTestId('tower-trading')).getByText('Papiertrading', hidden)).toBeTruthy()
  })

  it('takes the accent from the server, and falls back to the own list', async () => {
    await renderMap()
    const bar = (key: string) => StyleSheet.flatten(screen.getByTestId(`accent-${key}`).props.style).backgroundColor
    expect(bar('software')).toBe('#123456')
    expect(bar('ads')).toBe('#FF4D6D')
    expect(screen.getAllByText('Eigen lab, niet te koop')).toHaveLength(1)
  })

  it('keeps the department list under the map', async () => {
    await renderMap()
    await fireEvent.press(screen.getByText('Missie van Administratie.'))
    expect(router.push).toHaveBeenLastCalledWith('/company/admin')
  })

  it('leaves a department without a place on the map to the list', async () => {
    const map = await renderMap({ ...company, departments: [...company.departments, dept('labs', 'Labs')] })
    expect(map.getAllByRole('button')).toHaveLength(9)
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
