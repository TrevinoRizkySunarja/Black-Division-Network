import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { reaches } from '../../company/levels'
import { useSection } from '../../company/section/section'
import { Tag } from '../../ui'
import { TRADING, ruleOf, styleName } from '../names'
import type { StrategyInfo } from '../types'
import { Points } from './Blocks'
import { Filter, Part, Single } from './Page'
import { KIND, LEARN } from './places'
import { Stage } from './Stage'

const KINDS = Object.entries(KIND) as [StrategyInfo['kind'], string][]

export function Strategies() {
  const [query, setQuery] = useSearchParams()
  const kind = (KINDS.find(([k]) => k === query.get('soort'))?.[0] ?? '') as StrategyInfo['kind'] | ''
  const [play, setPlay] = useState('ema_trend')
  return (
    <Part name="strategies" title="Strategieën" sub="Een strategie is een vaste regel voor instappen, uitstappen en je verlies beperken. Geen enkele werkt altijd. Bij elke regel staat ook wanneer hij verliest.">
      {({ items }) => {
        const name = items.find((s) => s.key === play)
        return (
          <>
            <Stage compact play={play} onPlay={setPlay} />
            {name && <p className="-mt-3 text-sm text-soft">In beeld: {name.name}. <Link className="tr-link" to={`${LEARN}/strategies/${name.key}`}>Lees de hele regel</Link></p>}
            <Filter label="Soort strategie" value={kind} options={KINDS.filter(([k]) => items.some((s) => s.kind === k))} onChange={(k) => setQuery(k ? { soort: k } : {}, { replace: true, preventScrollReset: true })} />
            <ul role="list" className="pt-rows">
              {items.filter((s) => !kind || s.kind === kind).map((s) => (
                <li key={s.key} className="tr-row">
                  <div className="min-w-0"><h3><Link to={`${LEARN}/strategies/${s.key}`} className="pt-stretch font-medium">{s.name}</Link></h3><p className="mt-0.5 text-sm text-pretty text-soft">{s.idea}</p></div>
                  <Tag tone={s.tested ? 'signal' : 'muted'}>{s.tested ? 'in ons lab' : 'niet getest'}</Tag>
                </li>
              ))}
            </ul>
          </>
        )
      }}
    </Part>
  )
}

export function StrategyPage() {
  const { key = '' } = useParams()
  const navigate = useNavigate()
  const may = reaches(useSection().level, 'edit')
  return (
    <Single name="strategies" id={key} items={(d) => d.items} titleOf={(s) => s.name} missing="Deze strategie staat hier niet.">
      {(s, { items }) => (
        <article className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <header>
            <h2 className="text-[length:var(--bd-fs-h2)] leading-tight font-bold">{s.name}</h2>
            <p className="mt-2 max-w-3xl text-pretty text-soft">{s.idea}</p>
            <p className="mt-2 text-[0.8125rem] text-muted">{KIND[s.kind]}. {s.styles.map(styleName).join(', ')}. {s.markets.map((m) => (m === 'stocks' ? 'Aandelen' : 'Crypto')).join(' en ')}</p>
          </header>
          {s.warning && <p className="pt-notice" data-tone="warn">{s.warning}</p>}
          {ruleOf(s.key) && <Stage compact play={s.key} onPlay={(k) => { if (items.some((i) => i.key === k)) void navigate(`${LEARN}/strategies/${k}`, { preventScrollReset: true }) }} />}
          <div className="grid gap-5 md:grid-cols-3">
            <section><h3 className="mb-2 font-semibold">Instappen</h3><Points points={s.rules.in} /></section>
            <section><h3 className="mb-2 font-semibold">Uitstappen</h3><Points points={s.rules.out} /></section>
            <section><h3 className="mb-2 font-semibold">Stop</h3><p className="text-[0.9375rem] text-pretty text-soft">{s.rules.stop}</p></section>
          </div>
          <dl className="pt-rows ds-fixed">
            <div><dt>Past bij</dt><dd>{s.fits}</dd></div>
            <div><dt>Gaat mis bij</dt><dd>{s.fails}</dd></div>
            <div><dt>Kosten</dt><dd>{s.costs}</dd></div>
          </dl>
          <section aria-labelledby="own-numbers" className="p-card grid gap-3">
            <h3 id="own-numbers" className="text-lg font-semibold">Onze eigen cijfers</h3>
            {ruleOf(s.key) ? (
              <>
                <p className="max-w-3xl text-[0.9375rem] text-pretty text-soft">Het lab speelde deze regel na op oude koersen, met kosten. Vergelijk hem altijd met niets doen en vasthouden.</p>
                <div className="tr-buttons"><Link className="p-button-ghost" to={`${TRADING}/lab?regel=${s.key}`}>Bekijk de testresultaten</Link>{may && <Link className="p-button-ghost" to={`${TRADING}/tests?regel=${s.key}`}>Test hem zelf</Link>}</div>
              </>
            ) : <p className="max-w-3xl text-[0.9375rem] text-pretty text-soft">Deze regel hebben wij niet getest. We zeggen dus ook niet of hij werkt.</p>}
          </section>
        </article>
      )}
    </Single>
  )
}
