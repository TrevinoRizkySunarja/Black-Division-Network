import { useRef, useState, type FormEvent } from 'react'
import { ApiError, apiFetch, fieldErrors } from '../lib/api'

const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

/** `preferred`: a moment picked in the DemoPlanner, sent along with the message. */
export function ContactForm({ preferred }: { preferred?: string } = {}) {
  const [form, setForm] = useState({ name: '', email: '', message: '' })
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')
  const element = useRef<HTMLFormElement>(null)

  /** Shows the messages and puts the cursor in the first field that needs work. */
  function refuse(found: Record<string, string>) {
    setErrors(found)
    const first = ['name', 'email', 'message', 'consent'].find((key) => found[key])
    if (first) element.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const found: Record<string, string> = {}
    if (!form.name.trim()) found.name = 'Vul je naam in.'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) found.email = 'Vul een geldig e-mailadres in, zoals naam@voorbeeld.nl.'
    if (!form.message.trim()) found.message = 'Schrijf waar je vraag over gaat.'
    if (!consent) found.consent = 'Geef toestemming, anders kunnen we je niet terugmailen.'
    if (Object.keys(found).length) {
      refuse(found)
      return
    }
    setState('sending')
    setErrors({})
    try {
      await apiFetch('/api/contact', { method: 'POST', json: { ...form, message: preferred ? `${form.message}\n\nVoorkeur voor een kennismaking: ${preferred}` : form.message, consent: true } })
      setState('sent')
    } catch (error) {
      setNotice(error instanceof ApiError && error.status === 503 ? error.message : null)
      setState('failed')
      refuse(fieldErrors(error))
    }
  }

  if (state === 'sent') {
    return (
      <p role="status" tabIndex={-1} ref={(el) => el?.focus({ preventScroll: true })} className="bd-reveal rounded-card border border-signal-line bg-signal-dim p-6 text-lead leading-normal outline-none">
        Bedankt! We hebben je bericht ontvangen en reageren binnen 1 werkdag per mail.
      </p>
    )
  }

  const field = (key: keyof typeof form, label: string, props: Record<string, unknown> = {}) => {
    const shared = {
      id: `contact-${key}`,
      name: key,
      className: 'site-input',
      value: form[key],
      required: true,
      'aria-invalid': !!errors[key],
      'aria-describedby': errors[key] ? `contact-${key}-fout` : undefined,
      ...props,
    }
    return (
      <div>
        <label htmlFor={shared.id} className="mb-2 block font-medium">{label}</label>
        {key === 'message'
          ? <textarea {...shared} rows={6} maxLength={5000} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          : <input {...shared} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}
        {errors[key] && <p id={`contact-${key}-fout`} className="mt-2 text-[0.9375rem] text-danger">{errors[key]}</p>}
      </div>
    )
  }

  return (
    <form ref={element} onSubmit={submit} noValidate className="grid gap-6" aria-label="Contactformulier">
      <div className="grid gap-6 sm:grid-cols-2">
        {field('name', 'Naam', { autoComplete: 'name', maxLength: 120 })}
        {field('email', 'E-mail', { type: 'email', autoComplete: 'email', maxLength: 190, spellCheck: false })}
      </div>
      {field('message', 'Bericht')}
      {preferred && <p className="text-[0.9375rem] text-soft">Je voorkeur sturen we mee: {preferred}.</p>}
      <div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
          <input
            type="checkbox"
            name="consent"
            className="site-check"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            aria-invalid={!!errors.consent}
            aria-describedby={errors.consent ? 'contact-consent-fout' : undefined}
          />
          <span className="text-[0.9375rem] text-pretty text-soft">
            Toestemming: <span className="font-medium text-text">{brand}</span> mag mijn gegevens gebruiken om mijn vraag te beantwoorden. We bewaren ze maximaal 90 dagen.
          </span>
        </label>
        {errors.consent && <p id="contact-consent-fout" className="mt-1 text-[0.9375rem] text-danger">{errors.consent}</p>}
      </div>
      {state === 'failed' && Object.keys(errors).length === 0 && (
        <p role="alert" className="text-danger">{notice ?? 'Versturen lukte niet. Controleer je verbinding en probeer het nog eens. Je tekst staat er nog.'}</p>
      )}
      <button type="submit" className="p-button h-12! justify-self-start px-6!" disabled={state === 'sending'}>{state === 'sending' ? 'Bezig…' : 'Versturen'}</button>
    </form>
  )
}
