import { useId, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { Notice, Tag } from '../../ui'
import type { Assignment } from '../types'
import { Out } from './Blocks'
import { isRight, rightAnswer } from './checks'
import { Part, Single } from './Page'
import { LEARN, linkOf } from './places'
import { useProgress } from './progress'

const LEVEL = { 1: 'Begin', 2: 'Verder', 3: 'Lastig' } as const

export function Assignments() {
  const { done, kept } = useProgress()
  return (
    <Part name="assignments" title="Opdrachten" sub="Elke opdracht heeft een vraag en uitleg. Fout antwoorden kan geen kwaad: je ziet meteen waarom.">
      {({ items }) => {
        const mine = items.filter((a) => done.has(a.key)).length
        return (
          <>
            <div className="p-card tr-progress">
              <p><b className="bd-num">{mine}</b> van <span className="bd-num">{items.length}</span> gedaan</p>
              <div role="progressbar" aria-label="Opdrachten gedaan" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={mine}><i style={{ transform: `scaleX(${items.length ? mine / items.length : 0})` }} /></div>
              {!kept && <p className="tr-help">Je voortgang telt nu alleen op deze pagina. Bewaren kan wie bij Trading mag meewerken.</p>}
            </div>
            {([1, 2, 3] as const).filter((l) => items.some((a) => a.level === l)).map((l) => (
              <section key={l} aria-labelledby={`level-${l}`}>
                <h3 id={`level-${l}`} className="mb-3 text-lg font-semibold">{LEVEL[l]}</h3>
                <ul role="list" className="pt-rows">
                  {items.filter((a) => a.level === l).map((a) => <li key={a.key} className="tr-row"><div className="min-w-0"><Link to={`${LEARN}/assignments/${a.key}`} className="pt-stretch font-medium">{a.title}</Link><p className="text-[0.8125rem] text-muted">{a.topic}</p></div>{done.has(a.key) && <Tag tone="ok">gedaan</Tag>}</li>)}
                </ul>
              </section>
            ))}
          </>
        )
      }}
    </Part>
  )
}

export function AssignmentPage() {
  const { key = '' } = useParams()
  return (
    <Single name="assignments" id={key} items={(d) => d.items} titleOf={(a) => a.title} missing="Deze opdracht bestaat niet.">
      {(a) => (
        <article className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <header><h2 className="text-[length:var(--bd-fs-h2)] leading-tight font-bold text-balance">{a.title}</h2><p className="mt-1 text-sm text-muted">{a.topic}, {LEVEL[a.level]?.toLowerCase()}</p></header>
          <p className="max-w-3xl text-pretty whitespace-pre-line text-soft">{a.task}</p>
          <Try key={a.key} assignment={a} />
        </article>
      )}
    </Single>
  )
}

function Try({ assignment: a }: { assignment: Assignment }) {
  const { done, mark } = useProgress()
  const [given, setGiven] = useState('')
  const [checked, setChecked] = useState<{ right: boolean | null; saved: boolean } | 'empty' | null>(null)
  const [show, setShow] = useState(false)
  const id = useId()
  const change = (v: string) => { setGiven(v); setChecked(null) }
  const result = checked === 'empty' ? null : checked
  const open = show || result?.right === true || (result !== null && a.kind === 'open')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (given.trim() === '') return setChecked('empty')
    const right = isRight(a, given)
    setChecked({ right, saved: true })
    if (right !== false && !done.has(a.key)) setChecked({ right, saved: await mark(a.key, true) })
  }

  const links = a.links.map(linkOf).filter((l) => l !== null)
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="p-card pt-key grid gap-4">
      {a.kind === 'choice' ? (
        <fieldset className="grid gap-3">
          <legend className="mb-3 text-lg font-medium text-pretty">{a.question}</legend>
          <div className="tr-pick tr-options">{(a.options ?? []).map((o) => <label key={o}><input type="radio" name={id} checked={given === o} onChange={() => change(o)} /><span>{o}</span></label>)}</div>
        </fieldset>
      ) : (
        <label className="pt-field max-w-xl"><span className="text-lg! font-medium text-pretty text-text!">{a.question}</span>
          {a.kind === 'number' ? <input className="p-input bd-num max-w-xs" inputMode="decimal" autoComplete="off" value={given} onChange={(e) => change(e.target.value)} />
            : <textarea className="p-input" rows={5} value={given} onChange={(e) => change(e.target.value)} />}
        </label>
      )}
      <div className="tr-buttons">
        <button type="submit" className="p-button">{a.kind === 'open' ? 'Klaar, toon de uitleg' : 'Kijk na'}</button>
        {!open && a.kind !== 'open' && result?.right === false && <button type="button" className="p-button-ghost" onClick={() => setShow(true)}>Toon het antwoord</button>}
        {done.has(a.key) && <><Tag tone="ok">gedaan</Tag><button type="button" className="pt-quiet" onClick={() => { void mark(a.key, false); setGiven(''); setChecked(null); setShow(false) }}>Zet terug op niet gedaan</button></>}
      </div>
      <div role="status" className="grid gap-3">
        {checked === 'empty' && <p className="text-soft">{a.kind === 'choice' ? 'Kies eerst een antwoord.' : 'Vul eerst een antwoord in.'}</p>}
        {result && <p className="text-lg font-medium">{result.right === null ? 'Vergelijk je antwoord met de uitleg.' : result.right ? 'Dat klopt.' : 'Dat klopt niet. Probeer het nog eens, of bekijk het antwoord.'}</p>}
        {open && (
          <div className="grid gap-2">
            {result?.right !== true && a.answer !== undefined && a.kind !== 'open' && <p><span className="text-muted">Antwoord: </span>{rightAnswer(a)}</p>}
            <p className="max-w-3xl text-pretty whitespace-pre-line text-soft">{a.explain}</p>
          </div>
        )}
      </div>
      {result && !result.saved && <Notice tone="warn">Je voortgang is niet bewaard. Hij telt alleen zolang deze pagina open is.</Notice>}
      {links.length > 0 && <p className="text-sm text-muted">Hulp nodig? {links.map((l, i) => <span key={l.to ?? l.href}>{i > 0 && ', '}{l.to ? <Link className="tr-link" to={l.to}>{l.title}</Link> : <Out href={l.href!}>{l.title}</Out>}</span>)}</p>}
    </form>
  )
}
