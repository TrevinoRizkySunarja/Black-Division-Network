import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { apiFetch } from '../lib/api'
import type { Ability, User } from './types'

type Auth = {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  can: (ability: Ability) => boolean
}

const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      setUser(await apiFetch<User>('/api/me'))
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const login = useCallback(
    async (email: string, password: string) => {
      await apiFetch('/login', { method: 'POST', json: { email, password } })
      await refresh()
    },
    [refresh],
  )

  const logout = useCallback(async () => {
    await apiFetch('/logout', { method: 'POST' }).catch(() => undefined)
    setUser(null)
  }, [])

  const can = useCallback((ability: Ability) => user?.abilities.includes(ability) ?? false, [user])

  return <AuthContext.Provider value={{ user, loading, login, logout, can }}>{children}</AuthContext.Provider>
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth outside AuthProvider')
  return auth
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <p className="grid min-h-svh place-items-center bg-ink text-muted">Laden…</p>
  if (!user) return <Navigate to="/portal/login" replace state={{ from: location.pathname }} />
  return children
}
