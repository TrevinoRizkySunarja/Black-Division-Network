import { useCallback, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { apiFetch } from '../../../lib/api'
import { TIMEFRAME, between, change2, day } from '../../lab/lab'
import { Verdict } from '../../lab/Verdict'
import { Loading } from '../../ui'
import { usePolling } from '../../usePolling'
import { problemOf, type Problem } from '../api'
import type { CandleStats, Pattern } from '../types'
import { Gone, Table, Td } from '../ui'
import { Filter, Part, Single } from './Page'
import { PatternChart, PatternThumb } from './PatternChart'
import { CLAIM, LEARN, PATTERN_GROUP, TREND } from './places'

const GROUPS = Object.entries(PATTERN_GROUP) as [Pattern['group'], string][]

export function Candles() {
  const [query, setQuery] = useSearchParams()
  const group = (GROUPS.find(([g]) => g === query.get('groep'))?.[0] ?? '') as Pattern['group'] | ''
  return (
    <Part name="candles" title="Candle-patronen" sub="Een candle laat zien waar de koers begon, eindigde en hoe ver hij ging. Wat een patroon belooft, is een bewering. Bij elk patroon staat wat wij maten.">
      {({ patterns }) => (
        <>
          <Filter label="Aantal candles" value={group} options={GROUPS} onChange={(g) => setQuery(g ? { groep: g } : {}, { replace: true, preventScrollReset: true })} />
          <ul role="list" className="tr-gallery">
            {patterns.filter((p) => !group || p.group === group).map((p) => (
              <li key={p.key} className="p-card tr-card">
                <PatternThumb rows={p.rows} mark={p.mark} />
                <div>
                  <h3><Link to={`${LEARN}/candles/${p.key}`} className="pt-stretch font-semibold">{p.name}</Link></h3>
                  <p className="text-[0.8125rem] text-muted"><span lang="en">{p.english}</span>, zou wijzen op: {CLAIM[p.claims]}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Part>
  )
}

export function CandlePage() {
  const { key = '' } = useParams()
  return (
    <Single name="candles" id={key} items={(d) => d.patterns} titleOf={(p) => p.name} missing="Dit patroon staat hier niet.">
      {(p) => (
        <article className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <header>
            <h2 className="text-[length:var(--bd-fs-h2)] leading-tight font-bold">{p.name}</h2>
            <p className="mt-1 text-sm text-muted"><span lang="en">{p.english}</span>. {PATTERN_GROUP[p.group]}, {TREND[p.needs_trend]}</p>
          </header>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <PatternChart key={p.key} pattern={p} />
            <div className="tr-lesson content-start">
              <h3>Zo zie je hem</h3><p>{p.look}</p>
              <h3>Het verhaal erachter</h3><p>{p.story}</p>
              <h3>Waar het misgaat</h3><p>{p.trap}</p>
            </div>
          </div>
          <section aria-labelledby="measured" className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <h3 id="measured" className="text-xl font-semibold">Belofte en meting</h3>
            <div className="p-card"><p className="pt-cap">De belofte</p><p className="mt-1 text-pretty">{p.claim}</p></div>
            <Measured pattern={p} />
          </section>
        </article>
      )}
    </Single>
  )
}

/** Our own numbers for this pattern. They also hold the baseline: what any candle did after which nothing special happened. */
function Measured({ pattern }: { pattern: Pattern }) {
  const [stats, setStats] = useState<CandleStats | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const load = useCallback(() => apiFetch<CandleStats>('/api/trading/candle-stats').then((s) => { setStats(s); setProblem(null) }, (err) => setProblem(problemOf(err))), [])
  usePolling(load, null)
  if (!stats) return problem ? <Gone problem={problem} missing="Wij hebben dit nog niet gemeten." onRetry={() => void load()} /> : <Loading rows={2} />
  const mine = stats.results.filter((r) => r.pattern === pattern.key)
  if (mine.length === 0) return <p className="pt-rows pt-empty">Wij hebben dit patroon nog niet gemeten. Tot die tijd is het alleen een bewering.</p>
  const best = mine.some((r) => r.verdict !== 'none')
  return (
    <>
      <p className="max-w-3xl text-pretty text-soft">
        {best ? 'In onze meting was er op minstens één soort candle een verschil. Kijk hoe vaak het patroon voorkwam en hoe breed de marge is.' : 'In onze meting is er geen bewijs dat dit patroon iets voorspelt.'}
      </p>
      <Table label={`Meting van ${pattern.name}`} columns={['Candle', 'Kwam voor', 'Beweging erna', 'Gewone candle', 'Verschil', 'Oordeel']} right={['Kwam voor', 'Beweging erna', 'Gewone candle', 'Verschil']}>
        {mine.map((r) => (
          <tr key={r.timeframe} role="row">
            <Td label="Candle">{TIMEFRAME[r.timeframe]}</Td>
            <Td label="Kwam voor" num>{r.count}×</Td>
            <Td label="Beweging erna" num>{change2(r.mean_move)}</Td>
            <Td label="Gewone candle" num>{change2(r.baseline)}</Td>
            <Td label="Verschil" num>{change2(r.difference)}<span className="block text-muted">{r.interval ? between(r.interval) : 'geen marge'}</span></Td>
            <Td label="Oordeel" wide><Verdict value={r.verdict} /><span className="mt-1 block text-[0.8125rem] text-pretty text-soft">{r.why}</span></Td>
          </tr>
        ))}
      </Table>
      <p className="tr-help max-w-3xl">Beweging erna is de gemiddelde beweging in de 5 candles na het patroon, vóór kosten. {stats.made_at && `Gemeten op ${day(stats.made_at)}.`} Oude koersen zeggen niet wat er morgen gebeurt.</p>
    </>
  )
}
