import { useCallback, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { ApiError, apiFetch } from '../../lib/api'
import type { LabResult } from '../types'
import { Crumbs, Loading, Notice, TabHead } from '../ui'
import { usePolling } from '../usePolling'
import { CandleChart } from './CandleChart'
import { EquityChart } from './EquityChart'
import { IntervalPlot } from './IntervalPlot'
import { MIN_TRADES, SIDE, TIMEFRAME, change, change2, currencyOf, day, number, params, share } from './lab'
import { TOKEN_NOTE, isToken, marketLabel } from '../trading/names'
import { Verdict } from './Verdict'
import '../worlds.css'

/** One result of the lab: the verdict, the trades on the candles, the curve, and why the evidence is what it is. */
export function LabDetailPage() {
  const { id = '' } = useParams()
  return <Detail key={id} id={id} />
}

function Detail({ id }: { id: string }) {
  const [data, setData] = useState<LabResult | null>(null)
  const [error, setError] = useState<'missing' | 'failed' | null>(null)
  const load = useCallback(async () => {
    try {
      // The other lab endpoint answers without a wrapper; a wrapped answer is read just as well.
      const res = await apiFetch<LabResult | { data: LabResult }>(`/api/trading/lab/${encodeURIComponent(id)}`)
      setData('data' in res ? res.data : res)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'missing' : 'failed')
    }
  }, [id])
  usePolling(load, null)

  return (
    <>
      <Crumbs label="Plek in het lab" trail={[{ to: '/portal/company/trading/lab', label: 'Strategielab' }]} here={data?.name} />
      {error === 'missing' && <Notice tone="danger">Deze uitslag bestaat niet meer. Elke nieuwe proef vervangt de vorige; kijk in het lab voor de laatste.</Notice>}
      {error === 'failed' && (
        <div className="flex flex-wrap items-center gap-3">
          <Notice tone="danger">Laden lukte niet.</Notice>
          <button type="button" className="p-button-ghost" onClick={() => void load()}>Opnieuw proberen</button>
        </div>
      )}
      {!data && !error && <Loading tall />}
      {data && <Result r={data} />}
    </>
  )
}

function Result({ r }: { r: LabResult }) {
  return (
    <>
      <TabHead title={r.name} sub={r.rule}>
        <p className="pt-meta">{marketLabel(r.pair)}, candles van {TIMEFRAME[r.timeframe]}</p>
      </TabHead>
      <ResultBody r={r} />
    </>
  )
}

/** Everything the lab knows about one result. Also the body of a test that somebody asked for. */
export function ResultBody({ r, own = false, children }: { r: LabResult; own?: boolean; children?: ReactNode }) {
  return (
    <>
      <div className="p-card pt-key grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
        <div>
          <h3 className="sr-only">Oordeel</h3>
          <p><Verdict value={r.verdict} large /></p>
          <p className="mt-3 text-[0.9375rem] text-pretty text-soft">{r.why}</p>
          <p className="mt-2 text-sm text-pretty text-muted">Dit gaat over oude koersen van {day(r.from)} tot {day(r.to)}. Het zegt niet wat de regel morgen doet.</p>
        </div>
        <dl className="grid grid-cols-2 content-start gap-x-8 gap-y-5">
          <Fact label="Resultaat na kosten">{change(r.net_return)}</Fact>
          <Fact label="Kopen en vasthouden">{change(r.benchmark_return)}</Fact>
          <Fact label="Diepste dal">{share(r.max_drawdown)}</Fact>
          <Fact label="Dal bij vasthouden">{share(r.benchmark_drawdown)}</Fact>
        </dl>
        {isToken(r.pair) && <p className="text-sm text-pretty text-muted lg:col-span-2">{TOKEN_NOTE}</p>}
      </div>

      {children}

      <section aria-labelledby="candles-title" className="p-card tr-candles">
        <h3 id="candles-title" className="p-label mb-4">De trades op de koers</h3>
        <CandleChart candles={r.candles} trades={r.trades_list} timeframe={r.timeframe} currency={currencyOf(r.pair)} label={`Koers van ${r.pair} met ${r.trades_list.length} trades`} />
      </section>

      <section aria-labelledby="equity-title" className="p-card">
        <h3 id="equity-title" className="p-label mb-4">Naast kopen en vasthouden</h3>
        <EquityChart points={r.equity} />
      </section>

      <Evidence r={r} />

      <section aria-labelledby="numbers-title">
        <h3 id="numbers-title" className="p-label mb-3">Overige cijfers</h3>
        <dl className="pt-cells sm:grid-cols-2 lg:grid-cols-3">
          <Small label="Trades met een plus" value={r.trades ? share(r.win_rate) : '–'}>Zegt alleen iets samen met hoe groot de plussen en minnen zijn.</Small>
          <Small label="Plussen gedeeld door minnen" value={number(r.profit_factor)}>Onder 1 kostten de minnen meer dan de plussen opbrachten.</Small>
          <Small label="Sharpe" value={number(r.sharpe)}>Opbrengst gedeeld door de schommelingen. Rond 0 bleef er voor het risico niets over.</Small>
          <Small label="Kant" value={SIDE[r.side]} text>{r.side === 'long' ? 'De regel koopt of staat aan de kant.' : 'De shorts zijn nagebootst; op deze rekening kunnen ze niet echt.'}</Small>
          <Small label={own ? 'Instelling' : 'Laatst gekozen instelling'} value={params(r.params) || '–'} text>{own ? 'Vooraf opgegeven, dus er is niets gekozen.' : 'Elke testperiode kreeg de instelling die in de periode ervoor het best werkte.'}</Small>
          <Small label="Testperiode" value={`${day(r.from)} tot ${day(r.to)}`} text>Alleen koersen die de regel bij het afstellen niet had gezien.</Small>
        </dl>
      </section>
    </>
  )
}

function Evidence({ r }: { r: LabResult }) {
  // Without trades the API sends zeros; that is no average. A range from a few trades comes out far too narrow, so it stays away.
  const interval = r.trades >= MIN_TRADES ? r.interval : null
  const mean = r.trades > 0 ? r.mean_trade : null
  const meaning = !interval ? null
    : interval[0] > 0 ? 'Het hele bereik ligt boven nul. In deze test hield de regel dus iets over; of dat zo blijft, weet niemand.'
      : interval[1] < 0 ? 'Het hele bereik ligt onder nul. In deze test kostte de regel geld.'
        : 'Nul ligt in dat bereik. Wat je ziet kan dus net zo goed toeval zijn.'
  return (
    <section aria-labelledby="evidence-title" className="p-card grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
      <div className="grid content-start gap-4">
        <h3 id="evidence-title" className="p-label">Hoe zeker is dit?</h3>
        <h3 className="text-lg font-semibold">De gemiddelde trade: {change2(mean)}</h3>
        {interval && mean !== null ? (
          <>
            <IntervalPlot mean={mean} interval={interval} />
            <p className="text-[0.9375rem] text-pretty text-soft">
              We stelden heel vaak een nieuwe reeks samen uit stukken van deze trades. In 90% van die reeksen lag het gemiddelde tussen {change2(interval[0])} en {change2(interval[1])}. {meaning}
            </p>
          </>
        ) : <p className="text-[0.9375rem] text-pretty text-soft">Er waren te weinig trades om te berekenen hoe zeker dit gemiddelde is. Het kan toeval zijn.</p>}
      </div>
      <dl className="lb-why">
        <div>
          <dt><span className="pt-num">{r.trades}</span> {r.trades === 1 ? 'trade telde mee' : 'trades telden mee'}</dt>
          <dd>{r.trades < MIN_TRADES ? `Dat is te weinig. Onder de ${MIN_TRADES} trades is het oordeel altijd "Geen bewijs".` : `De ondergrens is ${MIN_TRADES}. Meer trades maken het bereik smaller, en het antwoord zekerder.`}</dd>
        </div>
        <div>
          <dt><span className="pt-num">{r.combinations}</span> {r.combinations === 1 ? 'instelling geprobeerd' : 'instellingen geprobeerd'}</dt>
          <dd>
            {r.combinations === 1 ? 'Deze regel staat vast, dus er viel niets te kiezen. ' : 'Wie vaak genoeg probeert, vindt altijd iets dat er bij toeval goed uitziet. '}
            Het oordeel telt alles mee wat het lab probeerde, bij alle regels, paren en candles samen. Hoe meer dat er zijn, hoe sterker het bewijs moet zijn.
          </dd>
        </div>
        <div>
          <dt><span className="pt-num">0,25%</span> kosten per order</dt>
          <dd>Plus de halve spread, bij het kopen en bij het verkopen. Een trade begint dus ruim een half procent achter. Dat zit al in alle cijfers hier.</dd>
        </div>
      </dl>
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="pt-cap">{label}</dt><dd className="pt-num mt-1">{children}</dd></div>
}

function Small({ label, value, text = false, children }: { label: string; value: string; text?: boolean; children: ReactNode }) {
  return (
    <div>
      <dt className="pt-cap">{label}</dt>
      <dd className={text ? 'mt-1 font-medium' : 'pt-num mt-1 text-xl!'}>{value}</dd>
      <dd className="mt-1.5 text-[0.8125rem] text-pretty text-muted">{children}</dd>
    </div>
  )
}
