import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { ApiError, apiFetch, fieldErrors } from '../../lib/api'
import { useAuth } from '../auth'
import { eur, pct } from '../company/labels'
import { reaches } from '../company/levels'
import { useSection } from '../company/section/section'
import { Field, Notice, TabHead } from '../ui'
import { PUT_BACK, keptWork, throwAway, useLeaveGuard } from '../useLeaveGuard'
import { jobError, pilotError, startJob } from './api'
import { MARKETS, PRESETS, RULES, STYLES, TOKEN_NOTE, TRADING, marketLabel, marketName, presetOf, rangeOf, riskText, ruleName, styleName } from './names'
import type { Pilot, Settings } from './types'
import { useTitle } from './hooks'

type Draft = { settings: Settings; revision: number }
const same = (a: Settings, b: Settings) => (Object.keys(a) as (keyof Settings)[]).every((k) => {
  const [x, y] = [a[k], b[k]]
  return Array.isArray(x) && Array.isArray(y) ? [...x].sort().join() === [...y].sort().join() : x === y
})
const toggle = (list: string[], key: string, order: string[]) => (list.includes(key) ? list.filter((k) => k !== key) : order.filter((k) => k === key || list.includes(k)))
const round = (v: number) => Math.round(v * 1e6) / 1e6

/** What is fixed in the code. Nobody can change it here, so it stands next to the form to read. */
const FIXED: [string, string][] = [
  ['Geld', 'Altijd nepgeld. Er is geen koppeling met een beurs of broker.'],
  ['Kosten', '0,25% per order plus de halve spread, bij kopen en bij verkopen.'],
  ['Stop', 'Elke positie heeft een stop. Zonder stop geen trade.'],
  ['Bijsturen', 'Hooguit twee wijzigingen per terugblik, uit een vaste lijst, en nooit over jouw grenzen heen.'],
  ['Noodrem', 'Is het diepste dal bereikt, dan sluit hij alles. Alleen een mens kan hem weer starten.'],
]

/** The settings: a starting point for the risk, and then each setting with what it does. Also starts a trial run. */
export function PilotSettings({ pilot, onSaved, reload }: { pilot: Pilot; onSaved: (p: Pilot) => void; reload: () => Promise<unknown> }) {
  useTitle('Instellingen van de Pilot')
  const { level } = useSection()
  const leads = reaches(level, 'lead')
  return (
    <>
      <TabHead title="Instellingen" sub={leads ? 'Jij zet de grenzen, de Pilot blijft erbinnen. Een nieuwe instelling houdt zijn geld en zijn dagboek.' : 'Dit zijn de grenzen waar de Pilot binnen blijft. Bewaren doet wie Trading leidt.'} />
      {reaches(level, 'edit') ? <Form pilot={pilot} leads={leads} onSaved={onSaved} reload={reload} /> : <ReadOnly settings={pilot.settings} />}
      <section aria-labelledby="fixed-title">
        <h3 id="fixed-title" className="mb-3 text-lg font-semibold">Wat vastligt</h3>
        <dl className="pt-rows ds-fixed">{FIXED.map(([name, text]) => <div key={name}><dt>{name}</dt><dd className="text-soft">{text}</dd></div>)}</dl>
      </section>
    </>
  )
}

function Form({ pilot, leads, onSaved, reload }: { pilot: Pilot; leads: boolean; onSaved: (p: Pilot) => void; reload: () => Promise<unknown> }) {
  const navigate = useNavigate()
  const place = `pilot:${useAuth().user?.id}`
  const [kept] = useState(() => keptWork<Draft>(place))
  const [draft, setDraft] = useState<Draft | null>(kept)
  const [back, setBack] = useState(kept !== null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [said, setSaid] = useState<{ tone: 'info' | 'danger'; text: string } | null>(null)
  const [busy, setBusy] = useState<'save' | 'trial' | null>(null)
  const id = useId()

  const s = draft?.settings ?? pilot.settings
  const dirty = draft !== null && !same(draft.settings, pilot.settings)
  const forget = useLeaveGuard(place, dirty ? draft : null)
  const set = (change: Partial<Settings>) => {
    setSaid(null)
    setErrors({})
    setDraft({ settings: { ...s, ...change }, revision: draft?.revision ?? pilot.revision })
  }
  const start = (text?: string) => { forget(); setDraft(null); setBack(false); setErrors({}); setSaid(text ? { tone: 'info', text } : null) }

  const intraday = (Array.isArray(pilot.limits?.intraday_only) ? pilot.limits.intraday_only : RULES.filter((r) => r.intraday).map((r) => r.key)) as string[]
  const crypto = s.markets.some((m) => MARKETS.find((x) => x.key === m)?.kind === 'crypto')
  const checked = (): Record<string, string> => {
    const [min, max] = rangeOf(pilot.limits, 'budget')
    return {
      ...(s.budget >= min && s.budget <= max ? {} : { budget: `Kies een bedrag van ${eur(min)} tot ${eur(max)}.` }),
      ...(s.markets.length > 0 ? {} : { markets: 'Kies minstens één markt.' }),
      ...(s.strategies.some((k) => s.style === 'day' || !intraday.includes(k)) ? {} : { strategies: s.strategies.length ? 'Deze regels werken alleen bij daytraden. Kies er nog een bij.' : 'Kies minstens één regel.' }),
    }
  }
  const input = (): Settings => ({ ...s, shorts: s.shorts && crypto })

  async function send(what: 'save' | 'trial') {
    const wrong = checked()
    setErrors(wrong)
    setSaid(null)
    if (Object.keys(wrong).length > 0) {
      document.getElementById(`${id}-${Object.keys(wrong)[0]}`)?.focus()
      return
    }
    setBusy(what)
    try {
      if (what === 'trial') {
        const job = await startJob({ kind: 'trial', title: `Proefrit ${styleName(s.style).toLowerCase()}, ${s.markets.map((m) => m.split('/')[0]).join(', ')}`.slice(0, 160), input: input() })
        void navigate(`${TRADING}/pilot/trials/${job.uuid}`)
        return
      }
      onSaved(await apiFetch<Pilot>('/api/trading/pilot', { method: 'PUT', json: { settings: input(), revision: draft?.revision ?? pilot.revision } }))
      start('Bewaard. De Pilot rekent er vanaf de volgende ronde mee.')
    } catch (err) {
      const fields = Object.fromEntries(Object.entries(fieldErrors(err)).map(([k, v]) => [k.replace(/^(settings|input)\./, '').split('.')[0], v]))
      setErrors(fields)
      if (what === 'save' && err instanceof ApiError && err.status === 409) {
        // Somebody else was first: keep what was typed, on top of the newest revision.
        const now = await apiFetch<Pilot>('/api/trading/pilot').catch(() => null)
        if (now) { onSaved(now); setDraft({ settings: s, revision: now.revision }) } else await reload()
        setSaid({ tone: 'danger', text: 'Iemand anders veranderde net iets aan de Pilot. Jouw keuzes staan er nog. Bewaar je nu, dan gelden die van jou.' })
      } else setSaid({ tone: 'danger', text: what === 'trial' ? jobError(err) : pilotError(err) })
    } finally {
      setBusy(null)
    }
  }

  const preset = presetOf(s)
  const lost = eur(s.budget * s.risk_per_trade)
  const range = (key: Parameters<typeof rangeOf>[1]) => rangeOf(pilot.limits, key)
  return (
    <form className="tr-form" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void send(leads ? 'save' : 'trial') }}>
      {back && <Notice>{PUT_BACK}</Notice>}
      <fieldset>
        <legend>Waar begin je?</legend>
        <p className="tr-help -mt-4">Deze drie zetten alleen het risico. De rest van je instellingen blijft staan.</p>
        <div className="tr-pick">
          {PRESETS.map((p) => (
            <label key={p.key}>
              <input type="radio" name="preset" checked={preset === p.key} onChange={() => set(p.risk)} />
              <span className="font-medium">{p.name}</span>
              <small>{p.does} Hooguit {riskText(p.risk.risk_per_trade)} per trade, stopt bij een dal van {pct(p.risk.max_drawdown)}.</small>
            </label>
          ))}
        </div>
        {preset === null && <p className="tr-help">Je risico staat nu op een eigen mix.</p>}
      </fieldset>

      <fieldset>
        <legend>Geld en risico</legend>
        <div className="max-w-sm">
          <Field label="Nepgeld om mee te beginnen (euro)" error={errors.budget}>
            <input
              id={`${id}-budget`} className="p-input bd-num" type="number" inputMode="numeric" step={500} min={range('budget')[0]} max={range('budget')[1]}
              value={s.budget || ''} onChange={(e) => set({ budget: Math.round(Number(e.target.value)) })} aria-invalid={!!errors.budget}
            />
          </Field>
          <p className="tr-help mt-1.5">Een nieuw bedrag telt pas na een reset.</p>
        </div>
        <div className="tr-sliders">
          <Slider label="Risico per trade" value={s.risk_per_trade} range={range('risk_per_trade')} step={0.0005} text={riskText(s.risk_per_trade)} error={errors.risk_per_trade} onChange={(v) => set({ risk_per_trade: v })}>
            Raakt een trade zijn stop, dan kost dat ongeveer {lost}. Een grote sprong in de koers kan meer kosten.
          </Slider>
          <Slider label="Geld tegelijk in de markt" value={s.max_exposure} range={range('max_exposure')} step={0.05} text={pct(s.max_exposure)} error={errors.max_exposure} onChange={(v) => set({ max_exposure: v })}>
            Dit telt op het moment van kopen: nu hooguit {eur(s.budget * s.max_exposure)}. Stijgt een positie daarna, dan kan het iets meer worden.
          </Slider>
          <Slider label="Posities tegelijk" value={s.max_positions} range={range('max_positions')} step={1} text={String(s.max_positions)} error={errors.max_positions} onChange={(v) => set({ max_positions: v })}>
            Meer posities spreiden het risico, maar crypto beweegt vaak samen.
          </Slider>
          <Slider label="Verlies per dag" value={s.daily_loss} range={range('daily_loss')} step={0.005} text={pct(s.daily_loss)} error={errors.daily_loss} onChange={(v) => set({ daily_loss: v })}>
            Is dit verloren, dan opent hij niets meer tot de volgende dag.
          </Slider>
          <Slider label="Diepste dal" value={s.max_drawdown} range={range('max_drawdown')} step={0.01} text={pct(s.max_drawdown)} error={errors.max_drawdown} onChange={(v) => set({ max_drawdown: v })}>
            Zakt het geld zo ver onder zijn hoogste stand, dan sluit hij alles en stopt hij tot iemand hem start.
          </Slider>
        </div>
      </fieldset>

      <fieldset>
        <legend>Hoe vaak handelt hij?</legend>
        <div className="tr-pick">
          {STYLES.map((x) => (
            <label key={x.key}><input type="radio" name="style" checked={s.style === x.key} onChange={() => set({ style: x.key })} /><span className="font-medium">{x.name}</span><small>{x.does}</small></label>
          ))}
        </div>
      </fieldset>

      <fieldset aria-describedby={errors.markets ? `${id}-markets-error` : undefined}>
        <legend>Welke markten?</legend>
        <div className="tr-pick" id={`${id}-markets`} tabIndex={-1}>
          {MARKETS.map((m) => (
            <label key={m.key}><input type="checkbox" checked={s.markets.includes(m.key)} onChange={() => set({ markets: toggle(s.markets, m.key, MARKETS.map((x) => x.key)) })} /><span className="font-medium">{marketName(m.key)}</span><small>{m.key}{m.kind === 'stocks' && ', aandelen-token'}</small></label>
          ))}
        </div>
        {errors.markets && <p id={`${id}-markets-error`} role="alert" className="pt-error">{errors.markets}</p>}
        <p className="tr-help max-w-3xl">{TOKEN_NOTE}</p>
        <div className="tr-pick">
          <label>
            <input type="checkbox" checked={s.shorts && crypto} disabled={!crypto} onChange={() => set({ shorts: !s.shorts })} />
            <span className="font-medium">Ook short</span>
            <small>Hij oefent dan ook op een daling, alleen bij crypto en nagebootst.{!crypto && ' Kies eerst Bitcoin of Ether.'}</small>
          </label>
        </div>
      </fieldset>

      <fieldset aria-describedby={errors.strategies ? `${id}-strategies-error` : undefined}>
        <legend>Uit welke regels mag hij kiezen?</legend>
        <p className="tr-help -mt-4">Per markt neemt hij de regel die in de oefenperiode na kosten het best werkte. Meer keuze betekent ook meer kans op een gelukstreffer.</p>
        <div className="tr-pick" id={`${id}-strategies`} tabIndex={-1}>
          {RULES.map((r) => {
            const no = intraday.includes(r.key) && s.style !== 'day'
            return (
              <label key={r.key}>
                <input type="checkbox" checked={s.strategies.includes(r.key)} disabled={no && !s.strategies.includes(r.key)} onChange={() => set({ strategies: toggle(s.strategies, r.key, RULES.map((x) => x.key)) })} />
                <span className="font-medium">{r.name}</span><small>{r.does}{no && ' Alleen bij daytraden.'}</small>
              </label>
            )
          })}
        </div>
        {errors.strategies && <p id={`${id}-strategies-error`} role="alert" className="pt-error">{errors.strategies}</p>}
      </fieldset>

      <fieldset>
        <legend>Hoe leert hij?</legend>
        <Choice name="evidence" title="Hoeveel bewijs heeft hij nodig?" value={s.evidence} onChange={(evidence) => set({ evidence })} options={[
          ['explore', 'Verkennen', 'Hij oefent ook met regels zonder bewijs. Daar is het nepgeld voor.'],
          ['strict', 'Streng', 'Hij handelt alleen met een regel die in het lab minstens zwak bewijs heeft. Meestal zal hij dus niets doen.'],
        ]} />
        <Choice name="adjust" title="Mag hij zichzelf bijstellen?" value={s.adjust} onChange={(adjust) => set({ adjust })} options={[
          ['auto', 'Zelf bijstellen', 'Hij voert zijn wijzigingen meteen door en schrijft op waarom.'],
          ['ask', 'Eerst vragen', 'Elke wijziging wacht op een ja of nee van wie Trading leidt.'],
        ]} />
        <Choice name="review_every" title="Wanneer kijkt hij terug?" value={s.review_every} onChange={(review_every) => set({ review_every })} options={[
          ['day', 'Elke dag', 'Sneller bijsturen, maar op weinig trades.'],
          ['week', 'Elke week', 'Rustiger, met meer trades om van te leren.'],
        ]} />
      </fieldset>

      <div className="ds-actions">
        {dirty && <p className="mr-auto text-sm text-soft">Nog niet bewaard.</p>}
        {dirty && <button type="button" className="pt-quiet" disabled={busy !== null} onClick={() => { if (throwAway()) start() }}>Terug naar bewaard</button>}
        <button type={leads ? 'button' : 'submit'} className={leads ? 'p-button-ghost' : 'p-button'} disabled={busy !== null} onClick={leads ? () => void send('trial') : undefined}>{busy === 'trial' ? 'Bezig met starten…' : 'Proefrit met deze instellingen'}</button>
        {leads && <button type="submit" className="p-button" disabled={busy !== null || !dirty}>{busy === 'save' ? 'Bezig…' : 'Instellingen bewaren'}</button>}
      </div>
      {said && <Notice key={said.text} tone={said.tone}>{said.text}</Notice>}
    </form>
  )
}

function Slider({ label, value, range: [min, max], step, text, error, onChange, children }: { label: string; value: number; range: [number, number]; step: number; text: string; error?: string; onChange: (v: number) => void; children: ReactNode }) {
  const id = useId()
  return (
    <div className="tr-slider">
      <div><label htmlFor={id} className="font-medium">{label}</label><output htmlFor={id}>{text}</output></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} aria-describedby={`${id}-help`} aria-invalid={!!error} onChange={(e) => onChange(round(Number(e.target.value)))} />
      <p id={`${id}-help`} className="tr-help">{children}</p>
      {error && <p role="alert" className="pt-error">{error}</p>}
    </div>
  )
}

function Choice<T extends string>({ name, title, value, options, onChange }: { name: string; title: string; value: T; options: [T, string, string][]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={title} className="grid gap-2">
      <p aria-hidden="true" className="text-sm text-soft">{title}</p>
      <div className="tr-pick">
        {options.map(([key, label, does]) => (
          <label key={key}><input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} /><span className="font-medium">{label}</span><small>{does}</small></label>
        ))}
      </div>
    </div>
  )
}

function ReadOnly({ settings: s }: { settings: Settings }) {
  const rows: [string, string][] = [
    ['Nepgeld om mee te beginnen', eur(s.budget)], ['Risico per trade', riskText(s.risk_per_trade)], ['Geld tegelijk in de markt', `hooguit ${pct(s.max_exposure)}`],
    ['Posities tegelijk', `hooguit ${s.max_positions}`], ['Verlies per dag', `hooguit ${pct(s.daily_loss)}`], ['Diepste dal', `stopt bij ${pct(s.max_drawdown)}`],
    ['Stijl', styleName(s.style)], ['Markten', s.markets.map(marketLabel).join(', ')], ['Regels', s.strategies.map(ruleName).join(', ')], ['Short', s.shorts ? 'ja, nagebootst' : 'nee'],
    ['Bewijs', s.evidence === 'strict' ? 'streng: alleen regels met bewijs' : 'verkennen: ook regels zonder bewijs'], ['Bijstellen', s.adjust === 'ask' ? 'eerst vragen' : 'zelf'], ['Terugblik', s.review_every === 'week' ? 'elke week' : 'elke dag'],
  ]
  return <dl className="pt-cells sm:grid-cols-2 lg:grid-cols-3">{rows.map(([k, v]) => <div key={k}><dt className="pt-cap">{k}</dt><dd className="mt-1 font-medium text-pretty">{v}</dd></div>)}</dl>
}
