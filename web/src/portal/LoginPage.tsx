import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { fieldErrors } from '../lib/api'
import { ThemeToggle } from '../theme/ThemeToggle'
import { useAuth } from './auth'

const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(email, password)
      navigate('/portal', { replace: true })
    } catch (err) {
      setError(fieldErrors(err).email ?? 'Inloggen lukte niet. Probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="bd-night grid min-h-screen place-items-center px-4 text-text">
      <form onSubmit={submit} className="p-card w-full max-w-sm space-y-5 p-8">
        <div>
          <p className="p-label">Night operations</p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight uppercase">{brand}</h1>
          <p className="mt-2 text-sm text-muted">Beperkte toegang. Alleen voor bevoegde operators.</p>
        </div>
        <label className="block space-y-1">
          <span className="text-sm text-muted">E-mail</span>
          <input className="p-input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-muted">Wachtwoord</span>
          <input className="p-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" className="p-button w-full" disabled={busy}>{busy ? 'Bezig…' : 'Inloggen'}</button>
      </form>
      <ThemeToggle className="fixed right-4 bottom-4 z-50" />
    </main>
  )
}
