import { render, screen, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { AccessibilityInfo, StyleSheet } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import RootLayout from '../src/app/_layout'
import { HubScreen } from '../src/screens/HubScreen'
import { mockFetch, renderApp } from './helpers'

type Options = { headerTitle?: string; headerShown?: boolean; animation?: string }
const mockScreens: Record<string, Options> = {}
const mockStack: { options?: Options } = {}

jest.mock('expo-router', () => {
  const Stack = ({ children, screenOptions }: { children: unknown; screenOptions: object }) => {
    mockStack.options = screenOptions
    return children
  }
  Stack.Screen = ({ name, options }: { name: string; options: object }) => {
    mockScreens[name] = options
    return null
  }
  return { Stack, Redirect: () => null, usePathname: () => '/', router: { push: jest.fn(), replace: jest.fn() } }
})

const metrics = { frame: { x: 0, y: 0, width: 411, height: 891 }, insets: { top: 24, bottom: 48, left: 0, right: 0 } }

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
  mockFetch([{ path: '/api/me', body: { id: 1, name: 'Demo', role: 'viewer', abilities: [] } }])
})
afterEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false)
})

describe('RootLayout', () => {
  it('prints no title in the header, because every screen prints its own', async () => {
    await render(<RootLayout />)
    await waitFor(() => expect(Object.keys(mockScreens)).toHaveLength(17))
    for (const [name, options] of Object.entries(mockScreens)) {
      if (name === 'login') expect(options.headerShown).toBe(false)
      else expect([name, options.headerTitle]).toEqual([name, ''])
    }
  })

  it('pushes screens in from the right', async () => {
    await render(<RootLayout />)
    await waitFor(() => expect(mockStack.options?.animation).toBe('ios_from_right'))
  })

  it('switches screens instantly with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true)
    await render(<RootLayout />)
    await waitFor(() => expect(mockStack.options?.animation).toBe('none'))
  })

  it('keeps the theme button above the system bar and the end of a list above the theme button', async () => {
    const view = await render(<SafeAreaProvider initialMetrics={metrics}><RootLayout /></SafeAreaProvider>)
    const button = StyleSheet.flatten((await screen.findByRole('button', { name: 'Lichte modus' })).props.style)
    expect(button.bottom).toBe(24 + 48)
    await view.unmount()

    await renderApp(<SafeAreaProvider initialMetrics={metrics}><HubScreen /></SafeAreaProvider>)
    const padding = StyleSheet.flatten(screen.getByTestId('screen-scroll').props.contentContainerStyle).paddingBottom
    expect(padding).toBeGreaterThanOrEqual(button.bottom + button.height + 16)
  })
})
