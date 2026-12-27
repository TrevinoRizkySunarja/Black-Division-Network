import { useId, useState, type FormEvent } from 'react'
import { Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router'
import { ApiError, fieldErrors } from '../../lib/api'
import { DISCLAIMER } from '../company/labels'
import { reaches } from '../company/levels'
import { useSection } from '../company/section/section'
import { SIDE, TIMEFRAME, day, params as paramWords } from '../lab/lab'
import { ResultBody } from '../lab/LabDetailPage'
import { Markdown } from '../Markdown'
import { formatTime, type Timeframe } from '../types'
import { Field, Notice, TabHead } from '../ui'
import { jobError, startJob } from './api'
import { JobList } from './JobList'
import { JobPage } from './JobPage'
import { MARKETS, RULES, TOKEN_NOTE, TRADING, framesFor, isToken, marketLabel, ruleName, ruleOf } from './names'
import type { Job, TestInput, TestJob } from './types'
import { useTitle } from './hooks'
import { CopyButton } from './ui'
import '../worlds.css'

const BASE = `${TRADING}/tests`
const TITLE_MAX = 160

/** "Strategie laten testen": somebody brings a rule, the lab tests it, and the answer is a report. */
export default function TestsTab() {
  return (
    <Routes>
      <Route index element={<Bench />} />
      <Route path=":uuid" element={<Report />} />
      <Route path="*" element={<Bench />} />
    </Routes>
  )
}

function Bench() {
  useTitle('Tests')
  const may = reaches(useSection().level, 'edit')
  return (
    <>
      <TabHead title="Een strategie testen" sub="Je brengt een regel, het lab speelt hem na op oude koersen en schrijft op wat er klopt en wat niet. Je krijgt geen tip om te kopen of te verkopen." />
      <p className="pt-notice" data-tone="warn">Alleen voor intern gebruik. Dit verkopen is in voorbereiding, tot een jurist heeft nagekeken of het mag.</p>
      {may ? <NewTest /> : <p className="ds-quiet">Je kunt hier de rapporten lezen. Een test starten doet wie bij Trading mag meewerken.</p>}
      <JobList title="Eerdere tests" kinds={['test']} base={BASE} empty="Nog geen tests." />
    </>
  )
}

function NewTest() {
  const navigate = useNavigate()
  // From the page of a strategy: that rule is already chosen.
  const [query] = useSearchParams()
  const asked = query.get('regel') ?? ''
  const id = useId()
  const [strategy, setStrategy] = useState(ruleOf(asked) ? asked : 'ema_trend')
  const [market, setMarket] = useState('BTC/EUR')
  const [wanted, setTimeframe] = useState<Timeframe>('4h')
  const [side, setSide] = useState<TestInput['side']>('long')
  const [own, setOwn] = useState(false)
  const [numbers, setNumbers] = useState<Record<string, string>>({})
  const [title, setTitle] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const rule = ruleOf(strategy)!
  const frames = framesFor(strategy, market)
  const timeframe = frames.includes(wanted) ? wanted : frames[frames.length - 1]
  const token = isToken(market)
  const read = (key: string, start: number) => (numbers[key] ?? String(start)).trim().replace(',', '.')

  async function start(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const chosen = own && rule.params.length > 0 ? Object.fromEntries(rule.params.map((p) => [p.key, read(p.key, p.start) === '' ? NaN : Number(read(p.key, p.start))])) : null
    const wrong = Object.fromEntries(rule.params.filter((p) => chosen && !(chosen[p.key] >= p.min && chosen[p.key] <= p.max && (p.step < 1 || Number.isInteger(chosen[p.key])))).map((p) => [p.key, `Vul een ${p.step < 1 ? 'getal' : 'heel getal'} in van ${p.min} tot ${p.max}.`.replaceAll('.5', ',5')]))
    if (chosen && 'fast' in chosen && 'slow' in chosen && chosen.fast >= chosen.slow) wrong.fast ??= 'Het snelle gemiddelde moet korter zijn dan het trage.'
    setErrors(wrong)
    const first = Object.keys(wrong)[0]
    if (first) return document.getElementById(`${id}-${first}`)?.focus()
    setBusy(true)
    try {
      const job = await startJob({
        kind: 'test', title: title.trim() || `${rule.name} op ${market}, ${TIMEFRAME[timeframe]}`,
        input: { strategy, market, timeframe, side: token ? 'long' : side, params: chosen },
      })
      void navigate(`${BASE}/${job.uuid}`)
    } catch (err) {
      const fields = Object.fromEntries(Object.entries(fieldErrors(err)).map(([k, v]) => [k.split('.').at(-1)!, v]))
      setErrors(fields)
      if (!(err instanceof ApiError && err.status === 422) || !Object.keys(fields).some((k) => rule.params.some((p) => p.key === k))) setError(jobError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void start(e)} noValidate aria-labelledby={`${id}-title`} className="p-card pt-key grid gap-6">
      <h3 id={`${id}-title`} className="text-lg font-semibold">Nieuwe test</h3>
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        <Field label="Regel">
          <select className="p-input" value={strategy} onChange={(e) => { setStrategy(e.target.value); setNumbers({}); setErrors({}) }}>
            {RULES.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
          </select>
          <span className="text-[0.8125rem] text-pretty text-muted">{rule.does}</span>
        </Field>
        <Field label="Markt">
          <select className="p-input" value={market} onChange={(e) => setMarket(e.target.value)}>
            <optgroup label="Crypto">{MARKETS.filter((m) => m.kind === 'crypto').map((m) => <option key={m.key} value={m.key}>{m.name} ({m.key})</option>)}</optgroup>
            <optgroup label="Aandelen-tokens">{MARKETS.filter((m) => m.kind === 'stocks').map((m) => <option key={m.key} value={m.key}>{m.name} ({m.key})</option>)}</optgroup>
          </select>
        </Field>
        <Pick title="Candle" name={`${id}-frame`} value={timeframe} options={frames.map((f) => [f, TIMEFRAME[f]])} onChange={setTimeframe} />
        {token ? <p className="self-end text-sm text-pretty text-muted">{TOKEN_NOTE} Daarom alleen long.</p>
          : <Pick title="Kant" name={`${id}-side`} value={side} options={[['long', 'Alleen long'], ['long_short', 'Long en short (nagebootst)']]} onChange={setSide} />}
      </div>

      {rule.params.length > 0 && (
        <div className="grid gap-4">
          <Pick title="Instelling" name={`${id}-own`} value={own ? 'own' : 'lab'} options={[['lab', 'Laat het lab kiezen'], ['own', 'Eigen getallen']]} onChange={(v) => setOwn(v === 'own')} />
          {own ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rule.params.map((p) => (
                <Field key={`${strategy}-${p.key}`} label={p.label} error={errors[p.key]}>
                  <input id={`${id}-${p.key}`} className="p-input bd-num" inputMode="decimal" value={numbers[p.key] ?? String(p.start).replace('.', ',')} aria-invalid={!!errors[p.key]} onChange={(e) => setNumbers({ ...numbers, [p.key]: e.target.value })} />
                </Field>
              ))}
            </div>
          ) : <p className="tr-help">Het lab probeert een klein aantal instellingen op de oefenperiode, en test alleen op koersen daarna. Hoe meer het probeert, hoe strenger het oordeel.</p>}
        </div>
      )}

      <Field label="Naam van de test (mag leeg)" error={errors.title}>
        <input className="p-input" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <button type="submit" className="p-button" disabled={busy}>{busy ? 'Bezig met starten…' : 'Start de test'}</button>
        <p className="text-[0.8125rem] text-muted">Alleen oude, openbare koersen. Er wordt niets gekocht of verkocht.</p>
      </div>
    </form>
  )
}

function Pick<T extends string>({ title, name, value, options, onChange }: { title: string; name: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={title} className="grid content-start gap-1.5">
      <p aria-hidden="true" className="text-sm text-soft">{title}</p>
      <div className="ds-kinds">
        {options.map(([key, label]) => <label key={key} className="pt-chip"><input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} />{label}</label>)}
      </div>
    </div>
  )
}

const isTest = (job: Job): job is TestJob => job.kind === 'test'

function Report() {
  const { uuid = '' } = useParams()
  return (
    <JobPage key={uuid} uuid={uuid} back={{ to: BASE, label: 'Alle tests' }} waiting="Het lab speelt de regel na op oude koersen." is={isTest}>
      {(job) => <TestReport job={job} />}
    </JobPage>
  )
}

function TestReport({ job }: { job: TestJob }) {
  const { input: i, result: r } = job
  if (!r) return null
  const asked: [string, string][] = [
    ['Regel', r.name || ruleName(i.strategy)], ['Markt', marketLabel(i.market)], ['Candle', TIMEFRAME[i.timeframe]], ['Kant', SIDE[i.side]],
    ['Instelling', i.params ? paramWords(i.params) : `door het lab gekozen: ${paramWords(r.params) || 'ligt vast'}`], ['Koersen', `${day(r.from)} tot ${day(r.to)}`],
  ]
  return (
    <div className="tr-paper grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="tr-buttons tr-noprint">
        <button type="button" className="p-button-ghost" onClick={() => window.print()}>Print of bewaar als pdf</button>
        {r.report_text && <CopyButton text={`${r.report_text}\n\n${DISCLAIMER}`}>Kopieer de tekst</CopyButton>}
      </div>
      <dl className="pt-cells grid-cols-2 lg:grid-cols-3">
        {asked.map(([k, v]) => <div key={k}><dt className="pt-cap">{k}</dt><dd className="mt-1 font-medium text-pretty">{v}</dd></div>)}
      </dl>
      <ResultBody r={r} own={i.params !== null}>
        {r.report_text && (
          <section aria-labelledby="report-title" className="p-card">
            <h3 id="report-title" className="p-label mb-4">Het rapport</h3>
            <Markdown source={r.report_text} level={4} />
          </section>
        )}
      </ResultBody>
      <p className="text-sm text-pretty text-muted">
        {DISCLAIMER}. Test van {job.finished_at ? formatTime(job.finished_at) : formatTime(job.created_at)}. Dit rapport zegt wat een regel op oude koersen deed. Het is geen reden om iets te kopen of te verkopen.
      </p>
    </div>
  )
}
