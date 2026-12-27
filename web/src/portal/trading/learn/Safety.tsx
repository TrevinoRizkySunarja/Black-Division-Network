import { useId, useRef, useState } from 'react'
import { day } from '../../lab/lab'
import type { Broker, Check } from '../types'
import { Out, Points, Sources } from './Blocks'
import { Part } from './Page'
import { judge, type Answer } from './checks'

export function RugPulls() {
  return (
    <Part name="rugpulls" title="Rug pulls" sub="Bij een rug pull halen de makers van een munt het geld eruit en blijft de koper met niets zitten. Zo herken je hem, en dit doe je als het al is gebeurd.">
      {({ types, checks, cases, after }) => (
        <>
          <section aria-labelledby="types-title" className="grid gap-3">
            <h3 id="types-title" className="text-xl font-semibold">Hoe het gaat</h3>
            <ul role="list" className="grid gap-3 md:grid-cols-2">
              {types.map((t) => <li key={t.key} className="p-card grid content-start gap-3"><h4 className="font-semibold">{t.name}</h4><p className="text-[0.9375rem] text-pretty text-soft">{t.how}</p><Points points={t.signs} /></li>)}
            </ul>
          </section>
          <Checker checks={checks} />
          <section aria-labelledby="cases-title" className="grid gap-3">
            <h3 id="cases-title" className="text-xl font-semibold">Echt gebeurd</h3>
            <ul role="list" className="pt-rows">
              {cases.map((c) => <li key={c.name} className="grid gap-1.5 p-4"><h4 className="font-semibold">{c.name} <span className="bd-num font-normal text-muted">{c.year}</span></h4><p className="max-w-3xl text-[0.9375rem] text-pretty text-soft">{c.what}</p><p className="max-w-3xl text-[0.9375rem] text-pretty"><span className="text-muted">Les: </span>{c.lesson}</p><Sources sources={[c.source]} /></li>)}
            </ul>
          </section>
          <section aria-labelledby="after-title" className="p-card grid gap-3"><h3 id="after-title" className="text-xl font-semibold">Is het al gebeurd?</h3><Points points={after} /></section>
        </>
      )}
    </Part>
  )
}

const CHOICES: [Answer, string][] = [['yes', 'Ja'], ['no', 'Nee'], ['unknown', 'Weet ik niet']]

export function Checker({ checks }: { checks: Check[] }) {
  const [answers, setAnswers] = useState<Partial<Record<string, Answer>>>({})
  const id = useId()
  const first = useRef<HTMLInputElement>(null)
  const result = judge(checks, answers)
  const begun = Object.keys(answers).length > 0
  return (
    <section aria-labelledby={`${id}-title`} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div><h3 id={`${id}-title`} className="text-xl font-semibold">Loop een munt na</h3><p className="tr-help max-w-3xl">Beantwoord de vragen over één munt. De antwoorden blijven op deze pagina en worden niet bewaard. De uitslag noemt waarschuwingen. Hij keurt nooit iets goed.</p></div>
      <ol role="list" className="pt-rows">
        {checks.map((c, i) => (
          <li key={c.key} className="p-4">
            <fieldset className="tr-question" aria-describedby={`${id}-${c.key}`}>
              <legend className="font-medium text-pretty">{c.question}</legend>
              <p id={`${id}-${c.key}`} className="tr-help">{c.why} <span className="block">Waar je kijkt: {c.where}</span></p>
              <div className="ds-kinds">
                {CHOICES.map(([key, text], j) => <label key={key} className="pt-chip"><input ref={i === 0 && j === 0 ? first : undefined} type="radio" name={`${id}-${c.key}`} checked={answers[c.key] === key} onChange={() => setAnswers({ ...answers, [c.key]: key })} />{text}</label>)}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      <div role="status" className="p-card tr-outcome" data-level={result.level}>
        <h4 className="text-lg font-semibold">{result.title}</h4>
        <p className="max-w-3xl text-pretty text-soft">{result.text}</p>
        {result.bad.length > 0 && <div><p className="mb-2 text-sm font-medium">Dit viel op</p><Points points={result.bad.map((c) => `${c.question} ${answers[c.key] === 'yes' ? 'Ja' : 'Nee'}. ${c.why}`)} /></div>}
        {result.unknown.length > 0 && result.level !== 'open' && <div><p className="mb-2 text-sm font-medium">Dit weet je nog niet</p><Points points={result.unknown.map((c) => c.question)} /></div>}
      </div>
      {begun && <p><button type="button" className="p-button-ghost" onClick={() => { setAnswers({}); first.current?.focus() }}>Begin opnieuw met een andere munt</button></p>}
    </section>
  )
}

const TYPE: Record<Broker['type'], string> = { broker: 'Brokers voor aandelen', crypto: 'Cryptobeurzen', cfd: "Brokers met cfd's" }

export function Brokers() {
  return (
    <Part name="brokers" title="Brokers en beurzen" sub="Wat er bestaat, op alfabet. Dit is geen ranglijst en geen aanbeveling, en wij verdienen niets aan een link.">
      {({ note, items, choose, fake }) => (
        <>
          <p className="ds-quiet">{note}</p>
          <div className="grid gap-5 md:grid-cols-2">
            <section aria-labelledby="choose-title" className="p-card grid content-start gap-3"><h3 id="choose-title" className="text-lg font-semibold">Waar je op let</h3><Points points={choose} /></section>
            <section aria-labelledby="fake-title" className="p-card grid content-start gap-3"><h3 id="fake-title" className="text-lg font-semibold">Zo herken je een neppe</h3><Points points={fake} /></section>
          </div>
          {(Object.keys(TYPE) as Broker['type'][]).map((type) => {
            const mine = items.filter((b) => b.type === type).sort((a, b) => a.name.localeCompare(b.name, 'nl'))
            return mine.length > 0 && (
              <section key={type} aria-labelledby={`brokers-${type}`} className="grid gap-3">
                <h3 id={`brokers-${type}`} className="text-xl font-semibold">{TYPE[type]}</h3>
                <ul role="list" className="grid grid-cols-[minmax(0,1fr)] gap-3">{mine.map((b) => <li key={b.key}><BrokerCard broker={b} /></li>)}</ul>
              </section>
            )
          })}
        </>
      )}
    </Part>
  )
}

function BrokerCard({ broker: b }: { broker: Broker }) {
  return (
    <article className="p-card grid grid-cols-[minmax(0,1fr)] gap-4">
      <header><h4 className="text-lg font-semibold">{b.name}</h4><p className="text-sm text-muted">{b.country}. {b.products.join(', ')}</p></header>
      <dl className="tr-facts">
        <div><dt>Toezicht</dt><dd>{b.supervision} <Out href={b.register_url}>Kijk in het register</Out></dd></div>
        <div><dt>Kosten</dt><dd>{b.costs}</dd></div>
        <div><dt>Oefenrekening</dt><dd>{b.demo ?? 'Niet gevonden'}</dd></div>
        <div><dt>Testkoppeling voor software</dt><dd>{b.api_test ?? 'Niet gevonden'}</dd></div>
        <div data-wide><dt>Let op</dt><dd>{b.watch}</dd></div>
      </dl>
      <div><Sources sources={b.sources} /><p className="text-[0.8125rem] text-muted">Nagekeken op {day(b.checked_at)}</p></div>
    </article>
  )
}
