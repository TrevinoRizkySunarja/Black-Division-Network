import * as SecureStore from 'expo-secure-store'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

const dark = { ink: '#07080A', panel: '#0F1113', raised: '#171A1D', line: '#24282C', text: '#E6E8E3', muted: '#8E958F', signal: '#B4F03C', onSignal: '#07080A', ok: '#3DD68C', warn: '#E0A526', danger: '#E5484D' }
const light = { ink: '#EEEFEA', panel: '#FFFFFF', raised: '#E4E6E0', line: '#CDD1C9', text: '#0D0F0E', muted: '#555B55', signal: '#3F6212', onSignal: '#FFFFFF', ok: '#15803D', warn: '#A16207', danger: '#B42318' }
export type Palette = typeof dark

type Theme = { mode: 'dark' | 'light'; c: Palette; toggle: () => void }
const ThemeContext = createContext<Theme>({ mode: 'dark', c: dark, toggle: () => undefined })

/** Dark is the main theme; the choice is remembered on the device. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<'dark' | 'light'>('dark')
  useEffect(() => {
    SecureStore.getItemAsync('bd_theme').then((m) => m === 'light' && setMode('light'))
  }, [])
  const toggle = () => {
    const next = mode === 'dark' ? 'light' : 'dark'
    setMode(next)
    void SecureStore.setItemAsync('bd_theme', next)
  }
  return <ThemeContext.Provider value={{ mode, c: mode === 'dark' ? dark : light, toggle }}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
export const mono = { fontFamily: 'monospace' } as const
