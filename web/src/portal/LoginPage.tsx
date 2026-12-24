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
    <main className="pt pt-login bd-night">
      <Skyline />
      <div className="hero">
        <p className="p-label">Night operations</p>
        <h1 className="mt-4" translate="no">{brand.split(' ').map((word) => <span key={word} className="block">{word}</span>)}</h1>
      </div>
      <form onSubmit={submit} className="bd-page-in">
        <div>
          <h2 className="text-xl font-bold">Inloggen</h2>
          <p className="mt-1 text-sm text-soft">Beperkte toegang. Alleen voor bevoegde operators.</p>
        </div>
        <label className="pt-field">
          E-mail
          <input className="p-input" type="email" name="email" autoComplete="username" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="pt-field">
          Wachtwoord
          <input className="p-input" type="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" className="p-button w-full" disabled={busy}>{busy ? 'Bezig…' : 'Inloggen'}</button>
      </form>
      <ThemeToggle className="pt-theme absolute top-3 right-3 z-10" />
    </main>
  )
}

/** The headquarters at night in line work: eight towers around the core. x, width, height and lit floors. */
const TOWERS: [number, number, number, number[]][] = [
  [40, 78, 210, [2, 5]], [140, 64, 290, [1, 4, 7]], [226, 84, 240, [3]], [330, 70, 350, [2, 6, 8]],
  [556, 70, 330, [1, 5]], [646, 84, 260, [2, 4]], [750, 64, 310, [3, 7]], [834, 78, 220, [1]],
]

function Skyline() {
  return (
    <svg className="pt-skyline" viewBox="0 0 960 520" preserveAspectRatio="xMidYMax slice" aria-hidden="true" fill="none">
      <g stroke="var(--bd-line-strong)">
        {TOWERS.map(([x, w, h, lit]) => (
          <g key={x}>
            <path d={`M${x} 520V${520 - h}l${w / 2}-${w / 4} ${w / 2} ${w / 4}V520`} fill="var(--bd-ink)" />
            {Array.from({ length: Math.floor(h / 34) }, (_, i) => (
              <path key={i} d={`M${x + 10} ${520 - h + 24 + i * 34}h${w - 20}`} stroke={lit.includes(i) ? 'var(--bd-soft)' : 'var(--bd-line)'} strokeWidth={lit.includes(i) ? 2 : 1} />
            ))}
          </g>
        ))}
        <path d="M444 520V90l34-18 34 18v430" fill="var(--bd-ink)" />
      </g>
      <path d="M478 96v424" stroke="var(--bd-text)" strokeWidth="3" />
      <path d="M0 519h960" stroke="var(--bd-line-strong)" />
    </svg>
  )
}
