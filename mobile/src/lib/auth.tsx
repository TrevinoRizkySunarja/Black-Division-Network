import * as SecureStore from 'expo-secure-store'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, setUnauthorizedHandler } from './api'
import { TOKEN_KEY } from './config'

type Auth = { signedIn: boolean | null; login: (email: string, password: string) => Promise<void>; logout: () => Promise<void> }
const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null)

  useEffect(() => {
    setUnauthorizedHandler(() => setSignedIn(false))
    SecureStore.getItemAsync(TOKEN_KEY).then((t) => setSignedIn(!!t))
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const { token } = await api<{ token: string }>('/api/auth/token', { method: 'POST', json: { email, password, device_name: 'expo' } })
    await SecureStore.setItemAsync(TOKEN_KEY, token)
    setSignedIn(true)
  }, [])

  const logout = useCallback(async () => {
    await api('/api/auth/token', { method: 'DELETE' }).catch(() => undefined)
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    setSignedIn(false)
  }, [])

  return <AuthContext.Provider value={{ signedIn, login, logout }}>{children}</AuthContext.Provider>
}

export function useAuth(): Auth {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
