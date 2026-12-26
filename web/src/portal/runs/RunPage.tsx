import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { ApiError, apiFetch, fieldErrors } from '../../lib/api'
import { useAuth } from '../auth'
import { DEPARTMENT_NAME, accentStyle } from '../company/labels'
import { Markdown } from '../Markdown'
import { formatTime, type Run } from '../types'
import { Crumbs, Field, LiveState, Loading, Notice, PageHeader, Tag, type Tone } from '../ui'
import { usePolling } from '../usePolling'
import { DOES, RUN_LABEL, RUN_TONE, chain, demoMessage, duration, isActive, isUnknown, labelFor, lastVerdict, preview, progress, type Link as Pass } from './runs'
import '../worlds.css'

const POLL_MS = 3_000
type Said = { tone: 'info' | 'warn' | 'danger'; text: string }

/** One assignment: where the team is, what every step wrote, the result, and the owner's yes or no. */
export function RunPage() {
  const { uuid = '' } = useParams()
  return <RunView key={uuid} uuid={uuid} />
}

function RunView({ uuid }: { uuid: string }) {
  const path = `/api/team-runs/${encodeURIComponent(uuid)}`
  const arrived = (useLocation().state as { said?: string } | null)?.said
  const [run, setRun] = useState<Run | null>(null)
  const [at, setAt] = useState<Date | null>(null)
  const [stale, setStale] = useState(false)
  const [missing, setMissing] = useState(false)
  const [said, setSaid] = useState<Said | null>(arrived ? { tone: 'info', text: arrived } : null)
  const [reasonError, setReasonError] = useState<string>()
  const [busy, setBusy] = useState(false)

  /** The true state, or null when it could not be read. The last known state stays on the page then. */
  const load = useCallback(async (): Promise<Run | null> => {
    try {
      const { data } = await apiFetch<{ data: Run }>(path)
      setRun(data)
      setAt(new Date())
      setStale(false)
      return data
    } catch (err) {
      // 403: an assignment of a department that is locked for this person.
      if (err instanceof ApiError && (err.status === 404 || err.status === 403)) setMissing(true)
      setStale(true)
      return null
    }
  }, [path])

  const active = run !== null && isActive(run)
  // No first answer yet: keep asking too, unless the assignment does not exist.
  usePolling(load, active || (!run && !missing && stale) ? POLL_MS : null)

  async function decide(kind: 'approve' | 'reject', reason?: string) {
    setBusy(true)
    setSaid(null)
    setReasonError(undefined)
    const wanted = kind === 'approve' ? 'approved' : 'rejected'
    try {
      const res = await apiFetch<{ message?: string } | null>(`${path}/${kind}`, { method: 'POST', json: reason === undefined ? undefined : { reason } })
      setSaid({ tone: 'info', text: res?.message ?? (kind === 'approve' ? 'Goedgekeurd. Er is niets verstuurd: het resultaat staat hieronder klaar om te gebruiken.' : 'Afgewezen. Je reden is bewaard.') })
      if (!(await load())) setRun((r) => r && { ...r, status: wanted })
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setReasonError(fieldErrors(err).reason ?? 'Schrijf in een paar woorden waarom.')
      } else if (demoMessage(err)) {
        setSaid({ tone: 'warn', text: demoMessage(err)! })
      } else if (err instanceof ApiError && err.status === 403) {
        setSaid({ tone: 'danger', text: 'Geen toegang: je mag bij deze afdeling niet goedkeuren of afwijzen.' })
      } else if (err instanceof ApiError && err.status === 429) {
        setSaid({ tone: 'danger', text: 'Te veel verzoeken achter elkaar. Je keuze is niet opgeslagen; wacht een minuut en probeer het opnieuw.' })
      } else {
        // 409, a crash or no answer at all: look what the server really has before saying anything.
        const now = await load()
        if (!now) setSaid({ tone: 'danger', text: 'De verbinding viel weg. We weten niet of je keuze is aangekomen. Ververs deze pagina voordat je opnieuw kiest.' })
        else if (isUnknown(err) && now.status === wanted) setSaid({ tone: 'info', text: 'De verbinding viel even weg, maar je keuze is aangekomen.' })
        else if (now.status === 'review') setSaid({ tone: 'danger', text: 'Je keuze is niet aangekomen. De opdracht wacht nog op jou; probeer het opnieuw.' })
        else setSaid({ tone: 'warn', text: `Deze opdracht wachtte niet meer op jou. De stand is nu: ${RUN_LABEL[now.status]}.` })
      }
    } finally {
      setBusy(false)
    }
  }

  const department = run?.department ?? ''
  const canApprove = useAuth().may(department, 'lead')
  return (
    <section>
      <Crumbs
        trail={run ? [{ to: `/portal/company/${department}`, label: DEPARTMENT_NAME[department] ?? department }, { to: `/portal/company/${department}/runs`, label: 'Opdrachten' }] : [{ to: '/portal/runs', label: 'Opdrachten' }]}
        here={run?.title}
      />
      {missing && <Notice tone="danger">Deze opdracht bestaat niet, of hoort bij een afdeling waar je geen toegang hebt.</Notice>}
      {!run && !missing && !stale && <Loading tall />}
      {!run && !missing && stale && <Notice tone="danger">Laden lukte niet. We proberen het elke paar seconden opnieuw.</Notice>}
      {run && (
        <>
          <PageHeader
            label="Opdracht" title={run.title}
            sub={<><Link to={`/portal/company/${department}`} className="wd-name" style={accentStyle(department)}>{DEPARTMENT_NAME[department] ?? department}</Link> · gestart {formatTime(run.created_at)}</>}
          >
            {active ? <LiveState at={at} stale={stale} /> : <Tag tone={RUN_TONE[run.status]}>{labelFor(run.status, canApprove)}</Tag>}
          </PageHeader>
          {said && active && <Notice key={said.text} tone={said.tone}>{said.text}</Notice>}
          {active && stale && <Notice tone="warn">Geen verbinding. Dit is de laatst bekende stand; we blijven het proberen. Het team werkt door.</Notice>}

          <div className="rn">
            <Baton run={run} decides={canApprove} />
            {run.result !== null && run.status !== 'failed' && <Result run={run} />}
            {run.status === 'failed' && <Failed run={run} />}
            {!active && (
              <div className="rn-choice">
                {/* Next to the buttons: on a phone the top of the page is a long way up. */}
                {said && <Notice key={said.text} tone={said.tone}>{said.text}</Notice>}
                {run.status !== 'failed' && <Decision run={run} canApprove={canApprove} busy={busy} reasonError={reasonError} onDecide={decide} />}
              </div>
            )}
            <Steps run={run} />
            <section aria-labelledby="brief-title" className="rn-brief p-card">
              <h2 id="brief-title" className="p-label mb-3">De opdracht</h2>
              <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-soft [overflow-wrap:anywhere]">{run.brief}</p>
            </section>
          </div>
        </>
      )}
    </section>
  )
}

const stateOf = (run: Run, { step }: Pass): { word: string; tone: Tone; now: 'waiting' | 'running' | 'done' | 'failed' } => {
  if (!step || step.status === 'waiting') return { word: isActive(run) ? 'wacht' : 'niet gestart', tone: 'muted', now: 'waiting' }
  if (step.status === 'running') return isActive(run) ? { word: 'bezig', tone: 'ok', now: 'running' } : { word: 'gestopt', tone: 'danger', now: 'failed' }
  if (step.status === 'failed') return { word: 'mislukt', tone: 'danger', now: 'failed' }
  return { word: 'klaar', tone: 'soft', now: 'done' }
}

/** The five in a row, passing the job on. The sentence under it is what a screen reader hears. */
function Baton({ run, decides }: { run: Run; decides: boolean }) {
  const links = chain(run.steps)
  const revising = links.length > 5
  return (
    <div className="rn-baton p-card pt-key" style={accentStyle(run.department)}>
      <ol role="list" aria-label="Het team" className="wd-baton">
        {links.slice(0, 5).map((l) => {
          // During the revision the light goes back to the Maker and the Reflector.
          const newest = links.findLast((x) => x.role === l.role)!
          const { word, now } = stateOf(run, newest)
          return (
            <li key={l.id} data-now={now} aria-current={now === 'running' ? 'step' : undefined}>
              <span className="name">{l.label}</span>
              <span className="word">{word}</span>
            </li>
          )
        })}
      </ol>
      <p role="status" className="mt-4 text-[0.9375rem] text-pretty">{progress(run, decides)}</p>
      {revising && <p className="mt-1 text-[0.8125rem] text-muted">De Reflector stuurde het werk één keer terug naar de Maker.</p>}
    </div>
  )
}

function Result({ run }: { run: Run }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  async function copy() {
    setCopied(null)
    try {
      await navigator.clipboard.writeText(run.result ?? '')
      setCopied('yes')
    } catch {
      setCopied('no')
    }
  }
  return (
    <section aria-labelledby="result-title" className="rn-result p-card">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
        <h2 id="result-title" className="p-label">Resultaat</h2>
        <div className="flex items-center gap-3">
          <span role="status" className={`text-[0.8125rem] ${copied === 'no' ? 'text-danger' : 'text-soft'}`}>
            {copied === 'yes' ? 'Gekopieerd' : copied === 'no' ? 'Kopiëren lukte niet. Selecteer de tekst zelf.' : ''}
          </span>
          <button type="button" className="p-button-ghost" onClick={() => void copy()}>Kopieer tekst</button>
        </div>
      </div>
      <Markdown source={run.result ?? ''} level={3} />
    </section>
  )
}

function Decision({ run, canApprove, busy, reasonError, onDecide }: {
  run: Run; canApprove: boolean; busy: boolean; reasonError?: string; onDecide: (kind: 'approve' | 'reject', reason?: string) => Promise<void>
}) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const verdict = lastVerdict(run.steps)
  useEffect(() => { if (rejecting) input.current?.focus() }, [rejecting])

  if (run.status !== 'review') {
    return (
      <section aria-labelledby="choice-title" className="p-card grid content-start gap-3">
        <h2 id="choice-title" className="p-label">{canApprove ? 'Jouw keuze' : 'De keuze'}</h2>
        <p className="font-display text-lg font-semibold">
          {run.status === 'approved' ? 'Goedgekeurd' : 'Afgewezen'}
          {run.decided_at && <span className="block text-[0.8125rem] font-normal text-muted">{formatTime(run.decided_at)}</span>}
        </p>
        {run.decision_note && <p className="text-[0.9375rem] text-pretty [overflow-wrap:anywhere]">Reden: {run.decision_note}</p>}
        <p className="text-sm text-pretty text-soft">
          {run.status === 'approved'
            ? 'Er is niets verstuurd of gepubliceerd. Kopieer de tekst en gebruik hem waar jij wilt.'
            : 'Het resultaat blijft hier staan om na te lezen, en is nergens gebruikt.'}
        </p>
        <Again run={run} />
      </section>
    )
  }

  return (
    <section aria-labelledby="choice-title" className="p-card grid content-start gap-4">
      <h2 id="choice-title" className="p-label">{canApprove ? 'Jouw keuze' : 'De keuze'}</h2>
      {verdict === 'approved' && <p className="text-sm text-pretty"><Tag tone="soft">De Reflector keurt het goed</Tag></p>}
      {verdict === 'revise' && (
        <p className="text-sm text-pretty text-warn">Let op: de Reflector is ook na de herziening niet tevreden. Lees eerst zijn redenen bij de stappen.</p>
      )}
      <p className="text-sm text-pretty text-soft">Goedkeuren verstuurt en publiceert niets. Je legt alleen vast dat dit resultaat klopt; jij bepaalt daarna wat ermee gebeurt.</p>
      {!canApprove ? (
        <p className="text-sm text-muted">Alleen lezen: goedkeuren of afwijzen doet wie deze afdeling leidt.</p>
      ) : rejecting ? (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (reason.trim()) void onDecide('reject', reason.trim())
          }}
        >
          <Field label="Waarom niet?" error={reasonError}>
            <textarea ref={input} className="p-input min-h-24" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} required />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="p-button-danger flex-1" disabled={busy || reason.trim() === ''}>{busy ? 'Bezig…' : 'Bevestig afwijzen'}</button>
            <button type="button" className="p-button-ghost" disabled={busy} onClick={() => setRejecting(false)}>Annuleer</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="p-button flex-1" disabled={busy} onClick={() => void onDecide('approve')}>{busy ? 'Bezig…' : 'Goedkeuren'}</button>
          <button type="button" className="p-button-ghost flex-1" disabled={busy} onClick={() => setRejecting(true)}>Afwijzen</button>
        </div>
      )}
    </section>
  )
}

function Failed({ run }: { run: Run }) {
  return (
    <section aria-labelledby="failed-title" className="rn-result p-card grid content-start gap-3">
      <h2 id="failed-title" className="p-label">Mislukt</h2>
      <p className="text-[0.9375rem] text-pretty [overflow-wrap:anywhere]">{run.error ?? 'Het team gaf geen reden door.'}</p>
      <p className="text-sm text-pretty text-soft">Er is niets verstuurd. Wat de stappen al schreven, staat hieronder.</p>
      <Again run={run} />
    </section>
  )
}

/** Back to the form with the same text, so a second try does not start from an empty page. */
function Again({ run }: { run: Run }) {
  if (!useAuth().may(run.department, 'edit')) return null
  return (
    <p>
      <Link to={`/portal/company/${run.department}/runs?nieuw`} state={{ title: run.title, brief: run.brief }} className="p-button-ghost">Nieuwe opdracht met deze tekst</Link>
    </p>
  )
}

function Steps({ run }: { run: Run }) {
  return (
    <section aria-labelledby="steps-title" className="rn-steps">
      <h2 id="steps-title" className="p-label mb-3">Stap voor stap</h2>
      <ol role="list" className="pt-rows">
        {chain(run.steps).map((l) => {
          const { word, tone } = stateOf(run, l)
          const took = duration(l.step?.started_at ?? null, l.step?.finished_at ?? null)
          const verdict = l.role === 'reflector' ? l.step?.verdict : null
          const head = (
            <>
              <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-medium">{l.label}</span>
                <span className="flex items-baseline gap-3">
                  {took && <span className="pt-meta">{took}</span>}
                  {verdict ? <Tag tone={verdict === 'approved' ? 'soft' : 'warn'}>{verdict === 'approved' ? 'akkoord' : 'stuurt terug'}</Tag> : <Tag tone={tone}>{word}</Tag>}
                </span>
              </span>
              <span className="wd-preview">{l.step?.output ? preview(l.step.output) : DOES[l.role]}</span>
            </>
          )
          return (
            <li key={l.id} aria-label={l.label} data-again={l.again || undefined}>
              {l.step?.output ? (
                <details className="wd-step">
                  <summary>{head}</summary>
                  <div className="px-4 pb-5"><Markdown source={l.step.output} level={3} /></div>
                </details>
              ) : <div className="wd-step-idle">{head}</div>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
