import { useState, type FormEvent } from 'react'

type Props = { onSubmit: (name: string, email: string, consent: boolean) => Promise<void> }

export function HandoffForm({ onSubmit }: Props) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit(name.trim(), email.trim(), consent)
    } catch {
      setError('Dat lukte niet. Controleer je e-mailadres.')
    } finally {
      setBusy(false)
    }
  }

  const ready = name.trim() !== '' && email.trim() !== '' && consent && !busy

  return (
    <form aria-label="Je gegevens" onSubmit={submit} className="mx-3 mb-3 space-y-2 rounded-lg border border-[var(--w-line)] bg-[var(--w-card)] p-3 text-sm">
      <p className="font-medium">Laat je gegevens achter, dan krijg je antwoord.</p>
      <label className="block">
        <span className="text-xs text-[var(--w-muted)]">Naam</span>
        <input className="w-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} required />
      </label>
      <label className="block">
        <span className="text-xs text-[var(--w-muted)]">E-mail</span>
        <input className="w-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={190} required />
      </label>
      <label className="flex items-start gap-2 text-xs text-[var(--w-muted)]">
        <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>Toestemming: gebruik deze gegevens om mijn vraag te beantwoorden (max. 90 dagen bewaard).</span>
      </label>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <button type="submit" disabled={!ready} className="w-button w-full">Doorsturen</button>
    </form>
  )
}
