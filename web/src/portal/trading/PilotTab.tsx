import { useCallback, useState } from 'react'
import { Link, Navigate, Route, Routes, useParams } from 'react-router'
import { apiFetch } from '../../lib/api'
import { useAuth } from '../auth'
import { reaches } from '../company/levels'
import { useSection } from '../company/section/section'
import { Markdown } from '../Markdown'
import { LiveState, Loading, Notice, TabHead, Tag } from '../ui'
import { formatTime } from '../types'
import { usePolling } from '../usePolling'
import { getPilot, pilotError, problemOf, type Problem } from './api'
import { JobList } from './JobList'
import { JobPage } from './JobPage'
import { PILOT_STATUS, PILOT_TONE, TRADING } from './names'
import { PilotSettings } from './PilotSettings'
import { ReportView } from './ReportView'
import { ChangeCard } from './Reviews'
import type { Job, Pilot, TrialJob } from './types'
import { useTitle } from './hooks'
import { Confirm, Gone, SubNav } from './ui'
import '../worlds.css'

const BASE = `${TRADING}/pilot`
const POLL_MS = 30_000

/** The automatic practice agent: how it is doing, its settings, and trial runs over old prices. Fake money, always. */
export default function PilotTab() {
  return (
    <>
      <SubNav label="Onderdelen van de Pilot" base={BASE} items={[{ path: '', label: 'Hoe het gaat' }, { path: 'settings', label: 'Instellingen' }, { path: 'trials', label: 'Proefritten' }]} />
      <Routes>
        <Route path="trials" element={<Trials />} />
        <Route path="trials/:uuid" element={<Trial />} />
        <Route path="*" element={<Live />} />
      </Routes>
    </>
  )
}

/** The page with the state and the page with the settings read the same answer. */
function Live() {
  const { '*': page = '' } = useParams()
  const [pilot, setPilot] = useState<Pilot | null>(null)
  const [at, setAt] = useState<Date | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const take = useCallback((p: Pilot) => { setPilot(p); setAt(new Date()); setProblem(null) }, [])
  const load = useCallback(() => getPilot().then(take, (err) => setProblem(problemOf(err))), [take])
  usePolling(load, POLL_MS)

  if (page !== '' && page !== 'settings') return <Navigate to={BASE} replace />
  if (!pilot) return problem ? <Gone problem={problem} missing="De Pilot staat hier nog niet klaar." onRetry={() => void load()} /> : <Loading tall />
  return page === 'settings'
    ? <PilotSettings pilot={pilot} onSaved={take} reload={load} />
    : <State pilot={pilot} at={at} stale={problem !== null} onChange={take} reload={load} />
}

type Act = (name: string, path: string, said: string, json?: unknown) => Promise<void>

function State({ pilot: p, at, stale, onChange, reload }: { pilot: Pilot; at: Date | null; stale: boolean; onChange: (p: Pilot) => void; reload: () => Promise<unknown> }) {
  useTitle('Pilot')
  const leads = reaches(useSection().level, 'lead')
  const [busy, setBusy] = useState<string | null>(null)
  const [said, setSaid] = useState<{ tone: 'info' | 'danger'; text: string } | null>(null)
  const r = p.report
  const off = p.enabled === false
  const works = p.running && !off

  const act: Act = async (name, path, text, json) => {
    setBusy(name)
    setSaid(null)
    try {
      onChange(await apiFetch<Pilot>(`/api/trading/pilot/${path}`, { method: 'POST', json }))
      setSaid({ tone: 'info', text })
    } catch (err) {
      setSaid({ tone: 'danger', text: pilotError(err) })
      await reload()
    } finally {
      setBusy(null)
    }
  }

  const now = off ? 'De Pilot is uitgezet bij het team van Trading. Hij kijkt en handelt niet.'
    : !p.running ? (r?.status === 'stopped' ? r.now : 'De Pilot staat uit. Hij kijkt en handelt niet tot iemand hem start.')
      : r ? r.now : 'De Pilot is net gestart. Hij haalt de koersen op en kiest per markt een regel; dat duurt een paar minuten.'
  const status = works ? r?.status ?? 'waiting' : null

  return (
    <>
      <TabHead title="De Pilot" sub="Een agent die zelf oefent met nepgeld: hij kijkt, kiest, handelt, kijkt terug en stelt bij. Altijd binnen jouw instellingen.">
        <LiveState at={at} stale={stale} />
      </TabHead>
      {stale && <Notice tone="warn">Geen verbinding. Dit is de laatst bekende stand.</Notice>}

      <section aria-label="Wat de Pilot nu doet" className="p-card pt-key tr-now">
        <p role="status">{now}</p>
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-muted">
          <Tag tone={status ? PILOT_TONE[status] : 'muted'}>{status ? PILOT_STATUS[status] : r?.status === 'stopped' ? 'gestopt' : 'uit'}</Tag>
          {p.updated_at && <span>laatste ronde {formatTime(p.updated_at)}</span>}
          {works && p.started_at && <span>gestart {formatTime(p.started_at)}</span>}
        </p>
        {!works && r?.status === 'stopped' && <p className="max-w-3xl text-sm text-pretty text-soft">Het verlies werd groter dan je grens. Hij sloot alles en begint niet vanzelf opnieuw. Lees eerst het dagboek.</p>}
        <div className="tr-buttons">
          {leads && !off && (p.running
            ? <button type="button" className="p-button-ghost" disabled={busy !== null} onClick={() => void act('stop', 'stop', 'De Pilot staat uit. Open posities blijven staan zoals ze zijn; hij kijkt er niet naar tot je hem weer start.')}>{busy === 'stop' ? 'Bezig…' : 'Stop de Pilot'}</button>
            : <button type="button" className="p-button" disabled={busy !== null} onClick={() => void act('start', 'start', 'De Pilot is gestart. De eerste ronde kan een paar minuten duren.')}>{busy === 'start' ? 'Bezig…' : 'Start de Pilot'}</button>)}
          {off && <Link to="/portal/agents/trading.pilot" className="p-button-ghost">Naar de schakelaar</Link>}
          <Link to={`${BASE}/settings`} className="p-button-ghost">Instellingen en proefrit</Link>
        </div>
        {said && <Notice key={said.text} tone={said.tone}>{said.text}</Notice>}
      </section>

      {r && <Proposals pilot={p} leads={leads} busy={busy} act={act} />}
      {r ? <ReportView report={r} /> : (
        <p className="pt-rows pt-empty">Er is nog geen verslag. Na de eerste ronde staan hier het verloop, de posities en het dagboek. Wil je niet wachten? Doe een proefrit over oude koersen.</p>
      )}
      <Instructions text={p.instructions} />
      {leads && r && <Reset busy={busy === 'reset'} budget={p.settings.budget} onYes={() => act('reset', 'reset', 'De Pilot begint opnieuw. Het oude verslag staat bij Proefritten als "Afgesloten ronde".')} />}
    </>
  )
}

function Proposals({ pilot, leads, busy, act }: { pilot: Pilot; leads: boolean; busy: string | null; act: Act }) {
  const open = pilot.report?.reviews.flatMap((r) => r.changes.filter((c) => c.status === 'proposed')) ?? []
  if (open.length === 0) return null
  return (
    <section aria-labelledby="proposals-title" className="grid gap-3">
      <div>
        <h3 id="proposals-title" className="text-lg font-semibold">{leads ? 'Wacht op jou' : 'Wacht op een keuze'}</h3>
        <p className="text-sm text-pretty text-muted">De Pilot wil iets veranderen en vraagt het eerst. Tot die tijd gaat hij door zoals het was.</p>
      </div>
      <ul role="list" className="grid gap-3">
        {open.map((c) => (
          <li key={c.id}>
            <ChangeCard change={c}>
              {leads ? (
                <div className="tr-buttons">
                  <button type="button" className="p-button" disabled={busy !== null} onClick={() => void act(c.id, `changes/${encodeURIComponent(c.id)}`, 'Aangenomen. De Pilot voert het in de volgende ronde door.', { accept: true })}>Aannemen</button>
                  <button type="button" className="p-button-ghost" disabled={busy !== null} onClick={() => void act(c.id, `changes/${encodeURIComponent(c.id)}`, 'Afgewezen. Er verandert niets.', { accept: false })}>Afwijzen</button>
                </div>
              ) : <p className="text-sm text-muted">Kiezen doet wie Trading leidt.</p>}
            </ChangeCard>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Instructions({ text }: { text: string | null | undefined }) {
  const canEdit = useAuth().can('manage-agents')
  return (
    <section aria-labelledby="instructions-title" className="p-card grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 max-w-2xl">
          <h3 id="instructions-title" className="text-lg font-semibold">Wat we hem meegeven</h3>
          <p className="mt-1 text-sm text-pretty text-muted">Dit zijn wensen, boven op zijn vaste opdracht. Ze gaan nooit boven de regels en grenzen: die rekent de code uit, niet Claude.</p>
        </div>
        <Link to="/portal/agents/trading.pilot" className="p-button-ghost">{canEdit ? 'Instructies aanpassen' : 'Bekijk de agent'}</Link>
      </div>
      {text?.trim() ? <div className="tr-instructions"><Markdown source={text} level={4} /></div> : <p className="text-sm text-soft">Er staan nog geen eigen instructies.</p>}
    </section>
  )
}

function Reset({ budget, busy, onYes }: { budget: number; busy: boolean; onYes: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  return (
    <section aria-labelledby="reset-title">
      <h3 id="reset-title" className="mb-3 text-lg font-semibold">Opnieuw beginnen</h3>
      {asking ? (
        <Confirm title="De Pilot opnieuw laten beginnen?" yes="Ja, opnieuw beginnen" busy={busy} onYes={() => void onYes().then(() => setAsking(false))} onNo={() => setAsking(false)}>
          Hij vergeet zijn posities en dagboek en begint met {new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(budget)} nepgeld. Het oude verslag blijft bewaard bij Proefritten.
        </Confirm>
      ) : <button type="button" className="p-button-danger" onClick={() => setAsking(true)}>Reset de Pilot</button>}
    </section>
  )
}

function Trials() {
  useTitle('Proefritten')
  const may = reaches(useSection().level, 'edit')
  return (
    <>
      <TabHead title="Proefritten" sub="Dezelfde agent, maar dan over oude koersen die hij bij het kiezen niet had gezien. Zo zie je in een paar minuten wat een instelling had gedaan.">
        {may && <Link to={`${BASE}/settings`} className="p-button">Nieuwe proefrit</Link>}
      </TabHead>
      <JobList title="Eerdere proefritten" kinds={['trial', 'round']} base={`${BASE}/trials`} empty={`Nog geen proefritten.${may ? ' Kies je instellingen en start er een.' : ''}`} />
    </>
  )
}

const isTrial = (job: Job): job is TrialJob => job.kind === 'trial' || job.kind === 'round'

function Trial() {
  const { uuid = '' } = useParams()
  return (
    <JobPage key={uuid} uuid={uuid} back={{ to: `${BASE}/trials`, label: 'Alle proefritten' }} waiting="De Pilot loopt de oude koersen na, candle voor candle." is={isTrial}>
      {(job) => job.result && (
        <>
          <div className="p-card pt-key grid gap-2">
            <p className="text-lg font-medium text-pretty">{job.result.now}</p>
            <p className="text-sm text-pretty text-muted">{job.kind === 'round' ? 'Dit is een afgesloten ronde van de Pilot zelf.' : 'Dit zijn oude koersen. Wat hier gebeurde, zegt niet wat er morgen gebeurt.'}</p>
          </div>
          <ReportView report={job.result} />
        </>
      )}
    </JobPage>
  )
}

