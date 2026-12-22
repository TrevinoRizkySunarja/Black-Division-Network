import { useState } from 'react'
import { ApiError, apiDownload } from '../lib/api'
import { useAuth } from './auth'

const TYPES = [
  { id: 'conversations', label: 'Gesprekken', columns: 'Nr, gestart, status, berichten, naam en e-mail bezoeker, laatste vraag' },
  { id: 'forms', label: 'Formulieren', columns: 'Nr, ontvangen, soort, status, naam, e-mail, bericht, toegewezen aan' },
  { id: 'actions', label: 'Acties', columns: 'Nr, aangemaakt, soort, status, reden, besloten op, besloten door' },
  { id: 'kpis', label: "KPI's per dag", columns: 'Datum, gesprekken, beantwoord, overgedragen, contactformulieren, goedgekeurd, afgewezen' },
] as const
type ExportType = (typeof TYPES)[number]['id']

const MAX_DAYS = 366
const DAY_MS = 86_400_000

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s: string) => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN
}
const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return isoDate(d)
}

function validate(from: string, to: string): string | null {
  const f = parse(from)
  const t = parse(to)
  if (Number.isNaN(f) || Number.isNaN(t)) return 'Kies een begin- en einddatum.'
  if (f > t) return 'De begindatum mag niet na de einddatum liggen.'
  if ((t - f) / DAY_MS + 1 > MAX_DAYS) return `Kies een periode van maximaal ${MAX_DAYS} dagen.`
  return null
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Je hebt geen toegang om data te exporteren.'
    if (error.status === 422) {
      const first = Object.values(error.body.errors ?? {})[0]?.[0]
      return error.body.message ?? first ?? 'Deze periode of dit type kan niet worden geëxporteerd.'
    }
    if (error.status === 429) return 'Te veel exports achter elkaar. Wacht een minuut en probeer het opnieuw.'
  }
  return 'Exporteren is mislukt. Probeer het later opnieuw.'
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Not in the same tick as the click: some browsers cancel a download whose link is already revoked.
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

export function ExportsPage() {
  const { can } = useAuth()
  const [type, setType] = useState<ExportType>('conversations')
  // 30 days with today, the same as the "30 dagen" preset and the API's default.
  const [from, setFrom] = useState(() => daysAgo(29))
  const [to, setTo] = useState(() => daysAgo(0))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  if (!can('export-data')) {
    return (
      <div className="p-card" role="alert">
        <h1 className="font-display text-2xl font-bold">Geen toegang</h1>
        <p className="mt-2 text-sm text-muted">Alleen directie en eigenaar mogen data exporteren.</p>
      </div>
    )
  }

  const preset = (days: number) => {
    setFrom(daysAgo(days - 1))
    setTo(daysAgo(0))
    setError(null)
  }
  const thisYear = () => {
    setFrom(`${new Date().getFullYear()}-01-01`)
    setTo(daysAgo(0))
    setError(null)
  }

  const download = async () => {
    setDone(null)
    const problem = validate(from, to)
    if (problem) return setError(problem)
    setError(null)
    setBusy(true)
    try {
      const { blob, filename } = await apiDownload(`/api/exports/${type}?from=${from}&to=${to}`)
      saveBlob(blob, filename)
      setDone(filename)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-bold">Exporteren</h1>
      <p className="mt-1 text-sm text-muted">Download je data als Excel-bestand (.xlsx). Bevat persoonsgegevens: ga er zorgvuldig mee om.</p>

      <fieldset className="mt-6">
        <legend className="p-label mb-2">Soort export</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {TYPES.map((t) => (
            <label key={t.id} className={`p-card cursor-pointer ${type === t.id ? 'border-signal' : ''}`}>
              <input type="radio" name="export-type" value={t.id} checked={type === t.id} onChange={() => setType(t.id)} className="sr-only" />
              <span className="font-semibold">{t.label}</span>
              <span className="mt-1 block text-xs text-muted">{t.columns}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="p-card mt-6">
        <p className="p-label">Periode</p>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <label className="text-sm">
            <span className="mb-1 block text-muted">Van</span>
            <input type="date" className="p-input" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted">Tot en met</span>
            <input type="date" className="p-input" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="p-button-ghost" onClick={() => preset(7)}>7 dagen</button>
          <button type="button" className="p-button-ghost" onClick={() => preset(30)}>30 dagen</button>
          <button type="button" className="p-button-ghost" onClick={() => preset(90)}>90 dagen</button>
          <button type="button" className="p-button-ghost" onClick={thisYear}>Dit jaar</button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="button" className="p-button" onClick={download} disabled={busy}>
          {busy ? 'Bezig met exporteren…' : 'Download .xlsx'}
        </button>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {done && <p role="status" className="text-sm text-signal">Gedownload: {done}</p>}
      </div>
    </div>
  )
}
