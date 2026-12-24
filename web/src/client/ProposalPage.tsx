import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, apiFetch, saveDownload } from '../lib/api'
import { AgendaButton } from '../site/AgendaButton'
import { euro, kickoffEvent, longDate, moment, type DocumentStatus, type Kickoff, type ProposalContent } from '../lib/documents'

type Agreed = { name: string; accepted_at: string }
type Opened = { status: DocumentStatus | 'superseded'; content?: ProposalContent; sha256?: string; agreed?: Agreed | null; kickoff?: Kickoff | null }

/** What a client opens from their message, usually on a phone. The secret is the part after "#": a browser
 * never sends that to a server, so it stays out of logs; we pass it on in a header. */
export function ProposalPage() {
  const [token] = useState(() => window.location.hash.slice(1))
  const [opened, setOpened] = useState<Opened | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [agreeing, setAgreeing] = useState(false)
  const [justAgreed, setJustAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    apiFetch<{ data: Opened }>('/api/public/document', { headers: { 'X-Document-Token': token } })
      .then((r) => setOpened(r.data))
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'Deze link werkt niet (meer). Vraag ons om een nieuwe.' : 'Laden lukte niet. Controleer je verbinding en probeer het opnieuw.'))
  }, [token])

  async function download() {
    setFileError(null)
    try {
      await saveDownload('/api/public/document/pdf', { 'X-Document-Token': token }, 'voorstel.pdf')
    } catch (err) {
      setFileError(err instanceof ApiError && err.status === 503 ? err.message : 'Downloaden lukte niet. Probeer het opnieuw.')
    }
  }

  async function agree(e: FormEvent) {
    e.preventDefault()
    if (!opened?.content || busy) return
    setBusy(true)
    setError(null)
    try {
      const { data } = await apiFetch<{ data: Agreed }>('/api/public/document/agree', {
        method: 'POST',
        headers: { 'X-Document-Token': token },
        json: { name: name.trim(), company: opened.content.client.company, sha256: opened.sha256, confirm: true },
      })
      setOpened({ ...opened, status: 'agreed', agreed: data })
      setJustAgreed(true)
      window.scrollTo?.({ top: 0 })
    } catch (err) {
      if (err instanceof ApiError && err.status < 500) setError(err.message)
      else if (err instanceof ApiError && err.status === 503) setError(err.message)
      else {
        // The answer got lost, but the agreement may have arrived: look before saying anything.
        const now = await apiFetch<{ data: Opened }>('/api/public/document', { headers: { 'X-Document-Token': token } }).catch(() => null)
        if (now?.data.agreed) {
          setOpened(now.data)
          setJustAgreed(true)
        } else setError(now ? 'Je akkoord is niet aangekomen. Probeer het nog eens.' : 'We weten niet zeker of je akkoord is aangekomen. Open deze pagina straks opnieuw, dan zie je het hier.')
      }
    } finally {
      setBusy(false)
    }
  }

  const c = opened?.content
  return (
    <main className="bd-night min-h-screen text-text">
      <div className="mx-auto w-full max-w-xl px-5 pt-10 pb-32">
        {error && !agreeing && <p role="alert" className="p-card">{error}</p>}
        {!opened && !error && <p className="text-muted">Laden…</p>}
        {opened?.status === 'superseded' && <p className="p-card">Er is een nieuwere versie van dit voorstel. Gebruik de link uit ons laatste bericht.</p>}

        {c && (
          <>
            {justAgreed && opened.agreed ? (
              <header className="mb-10">
                <h1 className="text-4xl font-bold">Dank je, {opened.agreed.name.split(' ')[0]}</h1>
                <p className="mt-3 text-muted">Je akkoord is ontvangen op {moment(opened.agreed.accepted_at)}. We nemen contact met je op voor de volgende stap.</p>
              </header>
            ) : (
              <header className="mb-10">
                <p className="text-sm text-muted">{c.supplier}</p>
                <h1 className="mt-2 text-4xl leading-tight font-bold">Voorstel voor {c.client.company}</h1>
                {c.intro && <p className="mt-4 whitespace-pre-wrap text-muted">{c.intro}</p>}
              </header>
            )}

            {opened.kickoff && (
              <section className="p-card mb-8 space-y-3" aria-labelledby="kickoff">
                <h2 id="kickoff" className="text-lg font-semibold">Kickoff</h2>
                <p>{moment(opened.kickoff.at)}, {opened.kickoff.minutes} minuten</p>
                <AgendaButton event={kickoffEvent((opened.sha256 ?? '').slice(0, 16), c.supplier, opened.kickoff)} />
              </section>
            )}
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
              {([['once', 'Eenmalig'], ['month', 'Per maand']] as const).filter(([k]) => c.lines.some((l) => l.unit === k)).map(([k, label]) => (
                <div key={k} className="bg-panel p-5 only:col-span-2">
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="mt-1 font-mono text-2xl">{euro(c.totals[k].net)}</dd>
                  <dd className="mt-1 text-xs text-muted">excl. btw, {euro(c.totals[k].gross)} incl.</dd>
                </div>
              ))}
            </dl>

            <h2 className="mt-10 text-lg font-semibold">Wat je krijgt</h2>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {c.lines.map((l) => (
                <li key={l.key} className="flex justify-between gap-4 py-4">
                  <span>{l.quantity > 1 && `${l.quantity} × `}{l.name}</span>
                  <span className="font-mono whitespace-nowrap">{euro(l.cents * l.quantity)}{l.unit === 'month' && <span className="text-xs text-muted"> p/m</span>}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted">Geldig tot en met {longDate(c.valid_until)}.</p>

            {opened.agreed && !justAgreed && <p role="status" className="p-card mt-8">Akkoord van {opened.agreed.name} op {moment(opened.agreed.accepted_at)}.</p>}
            <button type="button" className="p-button-ghost mt-6 min-h-12 w-full" onClick={download}>Download pdf</button>
            {fileError && <p role="alert" className="mt-2 text-sm text-danger">{fileError}</p>}

            {opened.status === 'sent' && !agreeing && (
              <div className="fixed inset-x-0 bottom-0 border-t border-line bg-ink/95 p-4 backdrop-blur">
                <button type="button" className="p-button mx-auto block min-h-12 w-full max-w-xl" onClick={() => setAgreeing(true)}>Akkoord geven</button>
              </div>
            )}

            {opened.status === 'sent' && agreeing && (
              <form onSubmit={agree} className="p-card mt-8 space-y-4" aria-label="Akkoord geven">
                <p>
                  Je gaat akkoord met {[c.totals.once.net > 0 && `${euro(c.totals.once.net)} eenmalig`, c.totals.month.net > 0 && `${euro(c.totals.month.net)} per maand`].filter(Boolean).join(' en ')}, excl. btw.
                </p>
                <label className="block">
                  <span className="mb-1 block text-sm">Je naam</span>
                  {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
                  <input className="p-input min-h-12" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} required autoFocus />
                </label>
                <label className="flex min-h-12 items-start gap-3">
                  <input type="checkbox" className="mt-1 size-5" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
                  <span>Ik ga akkoord namens {c.client.company}.</span>
                </label>
                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                <button type="submit" className="p-button min-h-12 w-full" disabled={busy || !confirm || name.trim() === ''}>{busy ? 'Bezig…' : 'Bevestig akkoord'}</button>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  )
}
