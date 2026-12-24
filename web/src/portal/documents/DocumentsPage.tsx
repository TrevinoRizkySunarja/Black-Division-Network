import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError, apiFetch, fieldErrors, saveDownload } from '../../lib/api'
import { amsterdam } from '../../lib/ics'
import { AgendaButton } from '../../site/AgendaButton'
import { euro, kickoffEvent, longDate, moment, type Client, type DocumentRow, type DocumentStatus, type PriceItem } from '../../lib/documents'
import { useAuth } from '../auth'
import type { Paginated } from '../types'

const STATUS: Record<DocumentStatus, string> = { draft: 'Concept', sent: 'Bij de klant', agreed: 'Akkoord', withdrawn: 'Ingetrokken' }
const amounts = (d: DocumentRow) => [d.totals.once.net > 0 && `${euro(d.totals.once.net)} eenmalig`, d.totals.month.net > 0 && `${euro(d.totals.month.net)} per maand`].filter(Boolean).join(' + ')
const problem = (e: unknown) => (e instanceof ApiError ? (Object.values(fieldErrors(e))[0] ?? e.message) : 'Dat lukte niet. Probeer het opnieuw.')

/** Proposals: draft from the price book, fix with a second tap, share the link, see who agreed. */
export function DocumentsPage() {
  const manage = useAuth().can('send-documents')
  const [documents, setDocuments] = useState<DocumentRow[] | null>(null)
  const [clients, setClients] = useState<Client[]>([])
  const [prices, setPrices] = useState<PriceItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pages, setPages] = useState(1)
  const [more, setMore] = useState(false)

  const load = useCallback(async () => {
    try {
      const [d, c, p] = await Promise.all([
        Promise.all(Array.from({ length: pages }, (_, i) => apiFetch<Paginated<DocumentRow>>(`/api/documents?page=${i + 1}`))),
        manage ? apiFetch<Paginated<Client>>('/api/clients') : null,
        apiFetch<{ data: PriceItem[] }>('/api/prices'),
      ])
      setDocuments(d.flatMap((page) => page.data))
      setMore(d[0].last_page > pages)
      setClients(c?.data ?? [])
      setPrices(p.data)
    } catch (e) {
      setError(problem(e))
    }
  }, [manage, pages])
  useEffect(() => {
    void load()
  }, [load])

  return (
    <section className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <header>
          <h1 className="text-3xl font-bold">Voorstellen</h1>
          <p className="mt-1 text-sm text-muted">Bedragen komen uit het prijsboek. Wat bij een klant ligt, verandert niet meer.</p>
        </header>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {documents === null && !error && <p className="text-muted">Laden…</p>}
        {documents?.length === 0 && <p className="p-card text-muted">Nog geen voorstellen.</p>}
        {documents?.map((d) => <DocumentCard key={d.uuid} document={d} manage={manage} onChange={load} />)}
        {more && <button type="button" className="p-button-ghost min-h-11" onClick={() => setPages(pages + 1)}>Oudere voorstellen</button>}
      </div>
      {manage && (
        <aside className="space-y-6">
          <ProposalForm clients={clients} prices={prices.filter((p) => p.is_active)} onDone={load} />
          <ClientForm onDone={load} />
          <PriceForm prices={prices} onDone={load} />
        </aside>
      )}
    </section>
  )
}

function DocumentCard({ document: d, manage, onChange }: { document: DocumentRow; manage: boolean; onChange: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function act(kind: 'send' | 'withdraw' | 'link') {
    setBusy(true)
    setError(null)
    try {
      const res = await apiFetch<{ data: { token?: string } }>(`/api/documents/${d.uuid}/${kind}`, { method: 'POST' })
      setCopied(false)
      if (res.data.token) setLink(`${window.location.origin}${import.meta.env.BASE_URL}d#${res.data.token}`)
      setAsking(false)
      await onChange()
    } catch (e) {
      setError(problem(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="p-card space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{d.client.company}</h2>
          <p className="font-mono text-sm">{amounts(d)}</p>
        </div>
        <span className={`rounded-full border px-2 py-0.5 text-xs whitespace-nowrap ${d.status === 'agreed' ? 'border-ok text-ok' : 'border-line text-muted'}`}>{STATUS[d.status]}</span>
      </div>
      <p className="text-sm text-muted">
        Versie {d.version}, geldig tot en met {longDate(d.valid_until)}
        {d.agreed && <span className="block text-text">Akkoord van {d.agreed.name} op {moment(d.agreed.accepted_at)}</span>}
      </p>

      {link && (
        <div className="space-y-2 rounded-md border border-line p-3">
          <label className="block text-sm">
            Link voor de klant
            <input className="p-input mt-1 font-mono text-xs" readOnly value={link} onFocus={(e) => e.target.select()} />
          </label>
          <button type="button" className="p-button-ghost min-h-11" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Gekopieerd' : 'Kopieer link'}</button>
          <p className="text-xs text-muted">Je ziet deze link maar één keer. Deel hem alleen met de klant. Er is nog niets verstuurd.</p>
        </div>
      )}

      {asking && (
        <div role="alertdialog" aria-label="Voorstel vastzetten" className="space-y-3 rounded-md border border-signal p-3">
          <p className="text-sm">Vastzetten voor {d.client.contact_name}: {amounts(d)}, excl. btw. Daarna kun je deze versie niet meer aanpassen.</p>
          <div className="flex gap-2">
            <button type="button" className="p-button min-h-11" disabled={busy} onClick={() => act('send')}>{busy ? 'Bezig…' : 'Ja, zet vast'}</button>
            <button type="button" className="p-button-ghost min-h-11" onClick={() => setAsking(false)}>Annuleer</button>
          </div>
        </div>
      )}
      {(d.status === 'sent' || d.status === 'agreed') && (
        <button type="button" className="p-button-ghost min-h-11" onClick={() => saveDownload(`/api/documents/${d.uuid}/pdf`, {}, 'voorstel.pdf').then(() => setError(null), (e) => setError(problem(e)))}>Download pdf</button>
      )}
      {d.status === 'agreed' && <KickoffPlan document={d} manage={manage} onChange={onChange} />}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {manage && !asking && (d.status === 'draft' || d.status === 'sent') && (
        <div className="flex flex-wrap gap-2">
          {d.status === 'draft' && <button type="button" className="p-button min-h-11" onClick={() => setAsking(true)}>Klaarzetten voor klant</button>}
          {d.status === 'sent' && !link && <button type="button" className="p-button-ghost min-h-11" disabled={busy} onClick={() => act('link')}>Nieuwe link</button>}
          <button type="button" className="p-button-ghost min-h-11" disabled={busy} onClick={() => act('withdraw')}>Intrekken</button>
        </div>
      )}
    </article>
  )
}

function KickoffPlan({ document: d, manage, onChange }: { document: DocumentRow; manage: boolean; onChange: () => Promise<void> }) {
  const [day, setDay] = useState('')
  const [time, setTime] = useState('10:00')
  const [error, setError] = useState<string | null>(null)
  async function plan(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await apiFetch(`/api/documents/${d.uuid}/kickoff`, { method: 'PUT', json: { at: amsterdam(day, time).toISOString(), minutes: 30 } })
      setDay('')
      await onChange()
    } catch (err) {
      setError(problem(err))
    }
  }
  return (
    <div className="space-y-3 border-t border-line pt-3">
      {d.kickoff && (
        <>
          <p className="text-sm">Kickoff: {moment(d.kickoff.at)}, {d.kickoff.minutes} minuten. De klant ziet dit op zijn eigen pagina.</p>
          <AgendaButton event={kickoffEvent(d.uuid, d.client.company, d.kickoff)} />
        </>
      )}
      {manage && (
        <form onSubmit={plan} aria-label={`Kickoff plannen met ${d.client.company}`} className="flex flex-wrap items-end gap-2">
          <label className="text-sm">Dag<input type="date" className="p-input mt-1 min-h-11" value={day} onChange={(e) => setDay(e.target.value)} required /></label>
          <label className="text-sm">Tijd<input type="time" className="p-input mt-1 min-h-11" value={time} onChange={(e) => setTime(e.target.value)} required /></label>
          <button type="submit" className="p-button-ghost min-h-11">{d.kickoff ? 'Verplaats kickoff' : 'Plan kickoff'}</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  )
}

function ProposalForm({ clients, prices, onDone }: { clients: Client[]; prices: PriceItem[]; onDone: () => Promise<void> }) {
  const [client, setClient] = useState('')
  const [keys, setKeys] = useState<string[]>([])
  const [intro, setIntro] = useState('')
  const [days, setDays] = useState(14)
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await apiFetch(`/api/clients/${client}/proposals`, { method: 'POST', json: { items: keys.map((key) => ({ key })), intro: intro.trim() || null, valid_days: days } })
      setKeys([])
      setIntro('')
      await onDone()
    } catch (err) {
      setError(problem(err))
    }
  }

  return (
    <form onSubmit={save} className="p-card space-y-3" aria-label="Nieuw voorstel">
      <h2 className="font-semibold">Nieuw voorstel</h2>
      <label className="block text-sm">Klant
        <select className="p-input mt-1 min-h-11" value={client} onChange={(e) => setClient(e.target.value)} required>
          <option value="">Kies een klant</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}
        </select>
      </label>
      {prices.length === 0 && <p className="text-sm text-muted">Vul eerst het prijsboek.</p>}
      {prices.map((p) => (
        <label key={p.key} className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-5" checked={keys.includes(p.key)} onChange={(e) => setKeys(e.target.checked ? [...keys, p.key] : keys.filter((k) => k !== p.key))} />
          <span className="flex-1">{p.name}</span>
          <span className="font-mono">{euro(p.cents)}{p.unit === 'month' && ' p/m'}</span>
        </label>
      ))}
      <label className="block text-sm">Persoonlijke tekst (mag leeg)
        <textarea className="p-input mt-1 min-h-20" value={intro} onChange={(e) => setIntro(e.target.value)} maxLength={2000} />
      </label>
      <label className="block text-sm">Aantal dagen geldig
        <input type="number" className="p-input mt-1 min-h-11" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value))} />
      </label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button type="submit" className="p-button min-h-11 w-full" disabled={!client || keys.length === 0}>Maak voorstel</button>
    </form>
  )
}

function ClientForm({ onDone }: { onDone: () => Promise<void> }) {
  const empty = { company: '', contact_name: '', email: '' }
  const [form, setForm] = useState(empty)
  const [error, setError] = useState<string | null>(null)
  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await apiFetch('/api/clients', { method: 'POST', json: form })
      setForm(empty)
      await onDone()
    } catch (err) {
      setError(problem(err))
    }
  }
  return (
    <form onSubmit={save} className="p-card space-y-3" aria-label="Nieuwe klant">
      <h2 className="font-semibold">Nieuwe klant</h2>
      {([['company', 'Bedrijf', 'text'], ['contact_name', 'Contactpersoon', 'text'], ['email', 'E-mail', 'email']] as const).map(([key, label, type]) => (
        <label key={key} className="block text-sm">{label}
          <input type={type} className="p-input mt-1 min-h-11" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required />
        </label>
      ))}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button type="submit" className="p-button-ghost min-h-11 w-full">Klant toevoegen</button>
    </form>
  )
}

function PriceForm({ prices, onDone }: { prices: PriceItem[]; onDone: () => Promise<void> }) {
  const [form, setForm] = useState({ name: '', unit: 'once', euros: '' })
  const [error, setError] = useState<string | null>(null)
  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const cents = Math.round(Number(form.euros.replace(',', '.')) * 100)
    const known = prices.find((p) => p.name.toLowerCase() === form.name.trim().toLowerCase())
    const key = known?.key ?? form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)
    if (!known && prices.some((p) => p.key === key)) {
      setError('Deze naam lijkt te veel op een bestaande prijs. Kies een andere naam.')
      return
    }
    try {
      await apiFetch(`/api/prices/${key}`, { method: 'PUT', json: { name: form.name.trim(), unit: form.unit, cents, vat_bp: known?.vat_bp ?? 2100 } })
      setForm({ name: '', unit: 'once', euros: '' })
      await onDone()
    } catch (err) {
      setError(problem(err))
    }
  }
  return (
    <form onSubmit={save} className="p-card space-y-3" aria-label="Prijsboek">
      <h2 className="font-semibold">Prijsboek</h2>
      <p className="text-xs text-muted">Bedragen excl. btw. Dezelfde naam past de bestaande prijs aan.</p>
      <label className="block text-sm">Naam
        <input className="p-input mt-1 min-h-11" value={form.name} list="prijzen" onChange={(e) => {
          const known = prices.find((p) => p.name.toLowerCase() === e.target.value.trim().toLowerCase())
          setForm({ ...form, name: e.target.value, unit: known?.unit ?? form.unit })
        }} required />
      </label>
      <datalist id="prijzen">{prices.map((p) => <option key={p.key} value={p.name} />)}</datalist>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm">Bedrag (€)
          <input className="p-input mt-1 min-h-11 font-mono" inputMode="decimal" pattern="\d+([.,]\d{1,2})?" value={form.euros} onChange={(e) => setForm({ ...form, euros: e.target.value })} required />
        </label>
        <label className="block text-sm">Soort
          <select className="p-input mt-1 min-h-11" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
            <option value="once">Eenmalig</option>
            <option value="month">Per maand</option>
          </select>
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button type="submit" className="p-button-ghost min-h-11 w-full">Prijs opslaan</button>
    </form>
  )
}
