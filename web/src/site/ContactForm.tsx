import { useState, type FormEvent } from 'react'
import { ApiError, apiFetch, fieldErrors } from '../lib/api'

const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

/** `preferred`: a moment picked in the DemoPlanner, sent along with the message. */
export function ContactForm({ preferred }: { preferred?: string } = {}) {
  const [form, setForm] = useState({ name: '', email: '', message: '' })
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!consent) {
      setErrors({ consent: 'Geef toestemming, anders kunnen we je niet terugmailen.' })
      return
    }
    setState('sending')
    setErrors({})
    try {
      await apiFetch('/api/contact', { method: 'POST', json: { ...form, message: preferred ? `${form.message}\n\nVoorkeur voor een kennismaking: ${preferred}` : form.message, consent: true } })
      setState('sent')
    } catch (error) {
      setNotice(error instanceof ApiError && error.status === 503 ? error.message : null)
      setErrors(fieldErrors(error))
      setState('failed')
    }
  }

  if (state === 'sent') {
    return <p role="status" className="rounded-xl bg-sand p-6">Bedankt! We hebben je bericht ontvangen en reageren binnen 1 werkdag per mail.</p>
  }

  const field = (key: keyof typeof form, label: string, props: Record<string, unknown> = {}) => (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {key === 'message' ? (
        <textarea className="d-input min-h-32" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} maxLength={5000} required aria-invalid={!!errors[key]} />
      ) : (
        <input className="d-input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required aria-invalid={!!errors[key]} {...props} />
      )}
      {errors[key] && <span className="mt-1 block text-sm text-danger">{errors[key]}</span>}
    </label>
  )

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label="Contactformulier">
      {field('name', 'Naam', { autoComplete: 'name', maxLength: 120 })}
      {field('email', 'E-mail', { type: 'email', autoComplete: 'email', maxLength: 190 })}
      {field('message', 'Bericht')}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          Toestemming: <span className="font-medium">{brand}</span> mag mijn gegevens gebruiken om mijn vraag te beantwoorden. We bewaren ze maximaal 90 dagen.
        </span>
      </label>
      {errors.consent && <p className="text-sm text-danger">{errors.consent}</p>}
      {state === 'failed' && Object.keys(errors).length === 0 && <p role="alert" className="text-sm text-danger">{notice ?? 'Versturen lukte niet. Probeer het later nog eens.'}</p>}
      <button type="submit" className="d-button" disabled={state === 'sending'}>{state === 'sending' ? 'Bezig…' : 'Versturen'}</button>
    </form>
  )
}
