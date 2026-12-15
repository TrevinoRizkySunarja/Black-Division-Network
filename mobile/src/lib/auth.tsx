import * as SecureStore from 'expo-secure-store'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, setUnauthorizedHandler } from './api'
import { TOKEN_KEY } from './config'

type Me = { id: number; name: string; role: string; abilities: string[] }
type Auth = {
  signedIn: boolean | null
  me: Me | null
  can: (ability: string) => boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}
const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  const [me, setMe] = useState<Me | null>(null)

  const loadMe = useCallback(async () => {
    try {
      setMe(await api<Me>('/api/me'))
    } catch {
      setMe(null)
    }
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSignedIn(false)
      setMe(null)
    })
    SecureStore.getItemAsync(TOKEN_KEY).then((t) => {
      setSignedIn(!!t)
      if (t) void loadMe()
    })
  }, [loadMe])

  const login = useCallback(
    async (email: string, password: string) => {
      const { token } = await api<{ token: string }>('/api/auth/token', { method: 'POST', json: { email, password, device_name: 'expo' } })
      await SecureStore.setItemAsync(TOKEN_KEY, token)
      setSignedIn(true)
      void loadMe()
    },
    [loadMe],
  )

  const logout = useCallback(async () => {
    await api('/api/auth/token', { method: 'DELETE' }).catch(() => undefined)
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    setSignedIn(false)
    setMe(null)
  }, [])

  const can = useCallback((ability: string) => me?.abilities.includes(ability) ?? false, [me])

  return <AuthContext.Provider value={{ signedIn, me, can, login, logout }}>{children}</AuthContext.Provider>
}

export function useAuth(): Auth {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
