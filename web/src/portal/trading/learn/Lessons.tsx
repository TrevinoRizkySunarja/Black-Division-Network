import { useState } from 'react'
import { Link, useParams } from 'react-router'
import type { LessonGroup } from '../types'
import { Blocks } from './Blocks'
import { Part, Single } from './Page'
import { LEARN } from './places'

const GROUP: Record<LessonGroup, string> = { start: 'Begin hier', daytrading: 'Daytraden', stocks: 'Aandelen', crypto: 'Crypto', risk: 'Risico', mind: 'Je hoofd', tax: 'Belasting' }

export function Lessons() {
  return (
    <Part name="basics" title="De basis" sub="Korte lessen, van wat traden is tot wat de belasting ervan vindt. Je hoeft niets te weten om te beginnen.">
      {({ lessons }) => (Object.keys(GROUP) as LessonGroup[]).filter((g) => lessons.some((l) => l.group === g)).map((g) => (
        <section key={g} aria-labelledby={`lessons-${g}`}>
          <h3 id={`lessons-${g}`} className="mb-3 text-lg font-semibold">{GROUP[g]}</h3>
          <ul role="list" className="pt-rows">
            {lessons.filter((l) => l.group === g).map((l) => (
              <li key={l.key} className="tr-row"><Link to={`${LEARN}/basics/${l.key}`} className="pt-stretch font-medium">{l.title}</Link><span className="bd-num text-[0.8125rem] text-muted">{l.minutes} min</span></li>
            ))}
          </ul>
        </section>
      ))}
    </Part>
  )
}

export function LessonPage() {
  const { key = '' } = useParams()
  return (
    <Single name="basics" id={key} items={(d) => d.lessons} titleOf={(l) => l.title} missing="Deze les bestaat niet. Misschien heeft hij een andere naam gekregen.">
      {(l) => (
        <article className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <header><h2 className="text-[length:var(--bd-fs-h2)] leading-tight font-bold text-balance">{l.title}</h2><p className="mt-2 text-sm text-muted">{GROUP[l.group]}, <span className="bd-num">{l.minutes}</span> minuten lezen</p></header>
          <Blocks body={l.body} />
        </article>
      )}
    </Single>
  )
}

export function Prices() {
  const [asked, setAsked] = useState('')
  const find = asked.trim().toLowerCase()
  return (
    <Part name="prices" title="Koersen en tekens" sub="Wat een koers is, waar hij vandaan komt en wat de afkortingen betekenen.">
      {({ topics, symbols }) => {
        const shown = symbols.filter((s) => `${s.symbol} ${s.name} ${s.means}`.toLowerCase().includes(find))
        return (
          <>
            {topics.map((t) => <section key={t.key} id={t.key} aria-labelledby={`price-${t.key}`} className="grid grid-cols-[minmax(0,1fr)] gap-3"><h3 id={`price-${t.key}`} className="text-xl font-semibold">{t.title}</h3><Blocks body={t.body} /></section>)}
            <section aria-labelledby="symbols-title" className="grid gap-3">
              <h3 id="symbols-title" className="text-xl font-semibold">Tekens en afkortingen</h3>
              <label className="pt-field max-w-sm"><span>Zoek een teken</span><input type="search" className="p-input" value={asked} onChange={(e) => setAsked(e.target.value)} /></label>
              <p role="status" className="sr-only">{find && `${shown.length} gevonden`}</p>
              {shown.length === 0 ? <p className="pt-rows pt-empty">Niets gevonden voor "{asked}".</p> : (
                <dl className="pt-rows ds-fixed">{shown.map((s) => <div key={s.symbol}><dt><span className="bd-num">{s.symbol}</span><span className="font-normal text-soft">, {s.name}</span></dt><dd>{s.means}</dd></div>)}</dl>
              )}
            </section>
          </>
        )
      }}
    </Part>
  )
}
