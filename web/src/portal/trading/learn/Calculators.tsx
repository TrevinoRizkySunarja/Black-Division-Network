import { useId, useState, type ReactNode } from 'react'
import type { ToolKey } from '../types'
import { costs, lossRecovery, parseNumber, positionSize, riskReward, streak } from './calc'

const eur = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
const pct = new Intl.NumberFormat('nl-NL', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 2 })
const num = new Intl.NumberFormat('nl-NL', { maximumSignificantDigits: 6 })
const share = (v: number | null) => (v === null ? null : v / 100)

/** The fields of one calculator: what is typed stays text, the sum reads the number in it. */
function useNumbers<K extends string>(start: Record<K, string>) {
  const [text, setText] = useState(start)
  const value = (key: K) => parseNumber(text[key])
  const field = (key: K) => ({ value: text[key], onChange: (v: string) => setText((t) => ({ ...t, [key]: v })) })
  return { value, field }
}

function Num({ label, unit, value, onChange }: { label: string; unit?: string; value: string; onChange: (v: string) => void }) {
  const id = useId()
  const wrong = value.trim() !== '' && parseNumber(value) === null
  return (
    <div className="grid content-start gap-1.5">
      <label className="pt-field"><span>{label}{unit && ` (${unit})`}</span>
        <input className="p-input bd-num" inputMode="decimal" autoComplete="off" value={value} aria-invalid={wrong} aria-describedby={wrong ? id : undefined} onChange={(e) => onChange(e.target.value)} />
      </label>
      {wrong && <p id={id} className="pt-error">Dit is geen getal.</p>}
    </div>
  )
}

function Tool({ title, about, fields, children }: { title: string; about: string; fields: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="p-card grid gap-5">
      <div><h4 id={id} className="text-lg font-semibold">{title}</h4><p className="tr-help mt-1">{about}</p></div>
      <div className="grid gap-4 min-[26rem]:grid-cols-2 lg:grid-cols-3">{fields}</div>
      <div role="status" className="tr-sum">{children}</div>
    </section>
  )
}
const Out = ({ label, value, children }: { label: string; value: string; children?: ReactNode }) => (
  <div><dt className="pt-cap">{label}</dt><dd className="pt-num mt-1 text-xl!">{value}</dd>{children && <dd className="mt-1 text-[0.8125rem] text-pretty text-muted">{children}</dd>}</div>
)
const Waiting = ({ children }: { children: ReactNode }) => <p className="text-sm text-pretty text-soft">{children}</p>

function Size() {
  const { value, field } = useNumbers({ account: '10000', risk: '0,5', entry: '100', stop: '95', fee: '0,25' })
  const r = positionSize({ account: value('account'), risk: share(value('risk')), entry: value('entry'), stop: value('stop'), fee: share(value('fee')) })
  return (
    <Tool title="Hoe groot mag een positie zijn?" about="Je kiest eerst wat je mag verliezen. De grootte volgt daaruit, niet andersom." fields={<>
      <Num label="Geld op de rekening" unit="euro" {...field('account')} /><Num label="Risico per trade" unit="%" {...field('risk')} /><Num label="Fee per order" unit="%" {...field('fee')} />
      <Num label="Instapkoers" {...field('entry')} /><Num label="Stop" {...field('stop')} />
    </>}>
      {!r ? <Waiting>Vul alle velden in. De stop moet anders zijn dan de instapkoers.</Waiting> : (
        <>
          <dl className="pt-cells sm:grid-cols-3">
            <Out label="Aantal stuks" value={num.format(r.pieces)}>{r.side === 'short' ? 'short, want de stop ligt hoger' : 'long, want de stop ligt lager'}</Out>
            <Out label="Waarde van de positie" value={eur.format(r.value)} />
            <Out label="Kwijt als de stop raakt" value={eur.format(r.atRisk)}>met beide fees erbij</Out>
          </dl>
          {r.capped && <p className="text-sm text-pretty text-soft">Je stop ligt zo dichtbij dat je meer zou kopen dan je hebt. Zonder geleend geld is dit het meeste. Je risico is dan kleiner dan je koos.</p>}
          <p className="text-sm text-pretty text-muted">Springt de koers over je stop heen, dan verlies je meer dan dit.</p>
        </>
      )}
    </Tool>
  )
}

function Costs() {
  const { value, field } = useNumbers({ amount: '1000', fee: '0,25', spread: '0,05', trades: '20' })
  const r = costs({ amount: value('amount'), fee: share(value('fee')), spread: share(value('spread')), trades: value('trades') })
  return (
    <Tool title="Wat kosten je trades?" about="Je betaalt bij kopen en bij verkopen. De spread is het verschil tussen de koop- en de verkoopkoers." fields={<>
      <Num label="Bedrag per trade" unit="euro" {...field('amount')} /><Num label="Fee per order" unit="%" {...field('fee')} /><Num label="Spread" unit="%" {...field('spread')} /><Num label="Trades per maand" {...field('trades')} />
    </>}>
      {!r ? <Waiting>Vul alle velden in.</Waiting> : (
        <>
          <dl className="pt-cells sm:grid-cols-3">
            <Out label="Nodig om quitte te spelen" value={pct.format(r.breakEven)}>zoveel moet de koers eerst jouw kant op</Out>
            <Out label="Kosten per trade" value={eur.format(r.once)}>kopen en weer verkopen</Out>
            <Out label="Kosten per maand" value={eur.format(r.month)}>{pct.format(r.month / (value('amount') || 1))} van je bedrag per trade</Out>
          </dl>
          <p className="text-sm text-pretty text-muted">Minder trades is de enige kostenbesparing die altijd werkt.</p>
        </>
      )}
    </Tool>
  )
}

function RiskReward() {
  const { value, field } = useNumbers({ entry: '100', stop: '95', target: '110', fee: '0,25' })
  const r = riskReward({ entry: value('entry'), stop: value('stop'), target: value('target'), fee: share(value('fee')) })
  return (
    <Tool title="Wat staat er tegenover je risico?" about="Hoe vaak een trade goed moet gaan, hangt af van wat je kunt winnen tegen wat je kunt verliezen." fields={<>
      <Num label="Instapkoers" {...field('entry')} /><Num label="Stop" {...field('stop')} /><Num label="Doel" {...field('target')} /><Num label="Fee per order" unit="%" {...field('fee')} />
    </>}>
      {!r ? <Waiting>Vul alle velden in. Het doel moet aan de andere kant van de instapkoers liggen dan de stop.</Waiting> : (
        <>
          <dl className="pt-cells sm:grid-cols-3">
            <Out label="Risico tegen winst" value={`1 : ${new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 }).format(r.ratio)}`}>zonder kosten</Out>
            <Out label="Moet goed gaan" value={r.needed === null ? 'kan niet' : pct.format(r.needed)}>{r.needed === null ? 'de kosten zijn groter dan de winst' : 'van de trades, om op nul uit te komen'}</Out>
            <Out label="Per stuk" value={`+${num.format(Math.max(0, r.win))} / -${num.format(r.loss)}`}>winst en verlies, na kosten</Out>
          </dl>
          <p className="text-sm text-pretty text-muted">Een hoge verhouding klinkt mooi, maar een ver doel wordt ook minder vaak gehaald.</p>
        </>
      )}
    </Tool>
  )
}

function LossRecovery() {
  const { value, field } = useNumbers({ loss: '20', risk: '1', times: '10' })
  const gain = lossRecovery(share(value('loss')))
  const gone = streak(share(value('risk')), value('times'))
  return (
    <Tool title="Hoe kom je terug van een verlies?" about="Na een verlies heb je minder geld. Daarom moet de winst daarna groter zijn dan het verlies was." fields={<>
      <Num label="Verlies" unit="%" {...field('loss')} /><Num label="Risico per trade" unit="%" {...field('risk')} /><Num label="Verliezen op rij" {...field('times')} />
    </>}>
      <dl className="pt-cells sm:grid-cols-2">
        <Out label="Winst nodig om terug te komen" value={gain === null ? '–' : pct.format(gain)}>{gain === null ? 'vul een verlies in van 0 tot 100%' : `na een verlies van ${pct.format((value('loss') ?? 0) / 100)}`}</Out>
        <Out label="Kwijt na die reeks" value={gone === null ? '–' : pct.format(gone)}>{gone === null ? 'vul een risico en een heel aantal in' : `om dat terug te halen is ${pct.format(lossRecovery(gone) ?? 0)} winst nodig`}</Out>
      </dl>
    </Tool>
  )
}

const TOOL: Record<ToolKey, () => ReactNode> = { size: Size, costs: Costs, rr: RiskReward, loss_recovery: LossRecovery }
export function Calculator({ tool }: { tool: ToolKey }) {
  const One = Object.hasOwn(TOOL, tool) ? TOOL[tool] : null
  return One && <One />
}
