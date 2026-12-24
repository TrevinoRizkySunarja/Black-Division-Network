import * as SecureStore from 'expo-secure-store'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { AccessibilityInfo, type TextStyle, type ViewStyle } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

/*
 * Design system v2 (premium, 2026-12-22): design-system/black-division/MASTER.md.
 * Same values as web/src/styles/tokens.css. Existing keys keep their names; v2 only adds keys.
 */
const dark = {
  ink: '#0B0B0A', // Night
  panel: '#131311', // Graphite
  raised: '#1B1A18',
  line: '#2A2925',
  text: '#ECE9E1', // Bone
  muted: '#979186', // Ash
  signal: '#A6CF6A', // Phosphor, the one accent
  onSignal: '#0B0B0A',
  ok: '#5CBF8E',
  warn: '#DDA23C', // Amber
  danger: '#E8695E',
  // v2 additions
  void: '#060605',
  soft: '#BEB9AE',
  faint: '#5F5B53',
  lineStrong: '#3A3833',
  lineControl: '#6B665D',
  signalDim: 'rgba(166, 207, 106, 0.12)',
  signalLine: 'rgba(166, 207, 106, 0.4)',
  info: '#82A8CC',
  scrim: 'rgba(6, 6, 5, 0.72)',
  statusRunning: '#5CBF8E',
  statusReady: '#BEB9AE',
  statusNeedsTool: '#DDA23C',
  statusLocked: '#5F5B53',
}
export type Palette = typeof dark

const light: Palette = {
  ink: '#F2F0EA',
  panel: '#FCFBF8',
  raised: '#E8E5DD',
  line: '#D5D1C7',
  text: '#171613',
  muted: '#5C574F',
  signal: '#3D6216',
  onSignal: '#FCFBF8',
  ok: '#1A6E44',
  warn: '#8A5A08',
  danger: '#B3261E',
  void: '#E6E3DB',
  soft: '#3F3C36',
  faint: '#8E897F',
  lineStrong: '#BDB8AC',
  lineControl: '#8C877C',
  signalDim: 'rgba(61, 98, 22, 0.1)',
  signalLine: 'rgba(61, 98, 22, 0.45)',
  info: '#2F5F95',
  scrim: 'rgba(23, 22, 19, 0.4)',
  statusRunning: '#1A6E44',
  statusReady: '#3F3C36',
  statusNeedsTool: '#8A5A08',
  statusLocked: '#8E897F',
}

type Theme = { mode: 'dark' | 'light'; c: Palette; toggle: () => void; reducedMotion: boolean }
const ThemeContext = createContext<Theme>({ mode: 'dark', c: dark, toggle: () => undefined, reducedMotion: false })

/** The system setting, kept live: Reanimated only knows its value from when the app started. */
function useLiveReducedMotion(): boolean {
  const [reduced, setReduced] = useState(useReducedMotion())
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced)
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
    return () => subscription.remove()
  }, [])
  return reduced
}

/** Dark is the main theme; the choice is remembered on the device. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<'dark' | 'light'>('dark')
  const reducedMotion = useLiveReducedMotion()
  useEffect(() => {
    SecureStore.getItemAsync('bd_theme').then((m) => m === 'light' && setMode('light'))
  }, [])
  const toggle = () => {
    const next = mode === 'dark' ? 'light' : 'dark'
    setMode(next)
    void SecureStore.setItemAsync('bd_theme', next)
  }
  return <ThemeContext.Provider value={{ mode, c: mode === 'dark' ? dark : light, toggle, reducedMotion }}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
export const mono = { fontFamily: 'monospace' } as const

/* ---- v2 tokens (theme-independent) ---- */

/** Type roles. The app uses system fonts; numbers use the mono family with tabular figures. */
export const typeScale = {
  display: { fontSize: 34, lineHeight: 36, fontWeight: '700', letterSpacing: -0.8 },
  title: { fontSize: 24, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  label: { fontFamily: 'monospace', fontSize: 11, lineHeight: 14, letterSpacing: 2, textTransform: 'uppercase' },
  numXl: { fontFamily: 'monospace', fontSize: 40, lineHeight: 44, fontWeight: '500', fontVariant: ['tabular-nums'] },
  num: { fontFamily: 'monospace', fontSize: 20, lineHeight: 24, fontWeight: '500', fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>

/** 4 pt grid. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48, gutter: 16 } as const

export const radius = { xs: 2, sm: 4, control: 6, card: 10, panel: 14, pill: 999 } as const

/** Minimum touch target in dp (Android's own minimum). */
export const hitSize = 48

/** The floating theme button (bottom right). Scrolling content ends above it, see useEndPadding in ui.tsx. */
export const themeButton = { size: 48, offset: 24 } as const

/**
 * Motion. Durations in ms; easings are cubic-bezier control points for
 * Reanimated's Easing.bezier(...motion.ease.out); springs are for withSpring.
 * With reduced motion on: duration 0, no parallax, no springs.
 */
export const motion = {
  duration: {
    press: 90,
    hover: 160,
    state: 220,
    page: 280, // push Bedrijf -> afdeling -> agent
    pageExit: 200,
    panel: 320,
    panelExit: 220,
    reveal: 560,
    ticker: 900,
    tickerUpdate: 400,
    stagger: 40,
  },
  ease: {
    out: [0.22, 1, 0.36, 1],
    in: [0.5, 0, 0.75, 0],
    inOut: [0.65, 0, 0.35, 1],
    ticker: [0.16, 1, 0.3, 1],
  },
  spring: {
    screen: { damping: 26, stiffness: 240, mass: 1 }, // screen push, no visible overshoot
    press: { damping: 18, stiffness: 420, mass: 0.6 }, // press scale
  },
  pressScale: 0.97,
} as const

/** Elevation: borders first; a shadow only for floating layers (sheets, toasts). */
export const elevation = {
  floating: { shadowColor: '#000000', shadowOpacity: 0.45, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
} satisfies Record<string, ViewStyle>
