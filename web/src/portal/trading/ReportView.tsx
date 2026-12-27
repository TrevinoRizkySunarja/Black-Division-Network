import { useMemo } from 'react'
import { amount, eur, eurSigned, pct } from '../company/labels'
import { EquityChart } from '../lab/EquityChart'
import { MIN_TRADES, between, change, change2, currencyOf, day, moment, params, price, share } from '../lab/lab'
import { Verdict } from '../lab/Verdict'
import { Tag, type Tone } from '../ui'
import { LOG_KIND, TIMEFRAME, TOKEN_NOTE, isToken, marketLabel, riskText, ruleName } from './names'
import { Reviews } from './Reviews'
import type { PilotMarket, PilotReport } from './types'
import { useMore } from './hooks'
import { Cell, Table, Td } from './ui'

const side = (s: 'long' | 'short') => (s === 'short' ? 'short (gesimuleerd)' : 'long')
const STATE: Record<PilotMarket['state'], [string, Tone]> = { active: ['in een positie of op zoek', 'ok'], paused: ['gepauzeerd', 'warn'], cash: ['wacht aan de kant', 'soft'] }

/** The report of the Pilot, live or over old prices: the curve first, then the numbers, and then how it got there. */
export function ReportView({ report: r }: { report: PilotReport }) {
  const curve = useMemo(
    () => r.equity_curve.map(([at, own, hold]) => [at, own / r.start, hold / r.start] as [typeof at, number, number]),
    [r.equity_curve, r.start],
  )
  const enough = r.trades_count >= MIN_TRADES
  return (
    <>
      <section aria-labelledby="curve-title" className="p-card">
        <h3 id="curve-title" className="p-label mb-4">Naast kopen en vasthouden</h3>
        <EquityChart points={curve} name="pilot" label="Verloop van de Pilot naast kopen en vasthouden" />
        <p className="mt-3 text-sm text-pretty text-muted">{r.benchmark}, zonder iets te doen. Van {day(r.from)} tot {day(r.to)}, na kosten.</p>
      </section>

      <section aria-label="Cijfers" className="grid gap-3">
        <dl className="pt-cells grid-cols-2 lg:grid-cols-4">
          <Cell label="Waarde (nepgeld)" value={eur(r.equity)}>begon met {eur(r.start)}</Cell>
          <Cell label="Resultaat na kosten" value={change(r.net_return)}>vasthouden {change(r.benchmark_return)}</Cell>
          <Cell label="Kosten" value={eur(r.costs)}>fee en halve spread, bij elke order</Cell>
          <Cell label="Diepste dal" value={share(r.max_drawdown)}>stopt bij {share(r.settings.max_drawdown)}</Cell>
          <Cell label="Trades" value={r.trades_count}>{enough ? 'genoeg om iets te zeggen' : `onder de ${MIN_TRADES} zegt niets`}</Cell>
          <Cell label="Met een plus" value={share(r.win_rate)}>zegt alleen iets met de grootte erbij</Cell>
          <Cell label="Gemiddelde trade" value={change2(r.mean_trade)}>{enough && r.interval ? `marge ${between(r.interval)}` : 'te weinig trades voor een marge'}</Cell>
          <Cell label="Risico per trade nu" value={riskText(r.risk.per_trade)}>jouw grens is {riskText(r.risk.setting)}</Cell>
        </dl>
        <div className="p-card grid gap-1.5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-8">
          <Verdict value={r.verdict} />
          <p className="text-[0.9375rem] text-pretty text-soft">{r.why} Het zegt niets over morgen.</p>
        </div>
      </section>

      <section aria-labelledby="markets-title">
        <h3 id="markets-title" className="mb-3 text-lg font-semibold">Per markt</h3>
        <Table label="Per markt" columns={['Markt', 'Regel', 'Stand', 'Koers', 'Trades', 'Resultaat']} right={['Koers', 'Trades', 'Resultaat']}>
          {r.markets.map((m) => (
            <tr key={m.market} role="row">
              <Td label="Markt" wide><span className="font-medium">{marketLabel(m.market)}</span><span className="block text-[0.8125rem] text-muted">candles van {TIMEFRAME[m.timeframe]}</span></Td>
              <Td label="Regel" wide>{m.rule_name ?? ruleName(m.rule)}<span className="block text-[0.8125rem] text-muted">{params(m.params)}</span></Td>
              <Td label="Stand" wide><Tag tone={STATE[m.state][1]}>{STATE[m.state][0]}</Tag><span className="block max-w-md text-[0.8125rem] text-pretty text-soft">{m.why}</span></Td>
              <Td label="Koers" num>{m.price === null ? '–' : price(m.price, currencyOf(m.market))}</Td>
              <Td label="Trades" num>{m.trades}</Td>
              <Td label="Resultaat" num>{change2(m.net)}</Td>
            </tr>
          ))}
        </Table>
        {r.markets.some((m) => isToken(m.market)) && <p className="mt-3 max-w-3xl text-sm text-pretty text-muted">{TOKEN_NOTE}</p>}
      </section>

      <Positions report={r} />
      <Reviews reviews={r.reviews} />
      <Trades report={r} />
      <Log report={r} />
    </>
  )
}

function Positions({ report: r }: { report: PilotReport }) {
  return (
    <section aria-labelledby="positions-title">
      <h3 id="positions-title" className="mb-3 text-lg font-semibold">Open posities</h3>
      {r.positions.length === 0 ? <p className="pt-rows pt-empty">Geen open posities. Er staat {eur(r.cash)} aan de kant.</p> : (
        <Table label="Open posities van de Pilot" columns={['Markt', 'Regel', 'Sinds', 'Instap', 'Stop', 'Waarde', 'Staat op']} right={['Instap', 'Stop', 'Waarde', 'Staat op']}>
          {r.positions.map((p) => (
            <tr key={`${p.market}-${p.opened_ts}`} role="row">
              <Td label="Markt" wide><span className="font-medium">{marketLabel(p.market)}</span><span className="block text-[0.8125rem] text-muted">{side(p.side)}, {amount(String(p.size))}</span></Td>
              <Td label="Regel">{ruleName(p.rule)}</Td>
              <Td label="Sinds">{moment(p.opened_ts)}</Td>
              <Td label="Instap" num>{price(p.entry, currencyOf(p.market))}</Td>
              <Td label="Stop" num>{price(p.stop, currencyOf(p.market))}{p.target !== null && <span className="block text-muted">doel {price(p.target, currencyOf(p.market))}</span>}</Td>
              <Td label="Waarde" num>{eur(p.value)}</Td>
              <Td label="Staat op" num>{eurSigned(p.pnl)}</Td>
            </tr>
          ))}
        </Table>
      )}
      <p className="mt-3 text-sm text-muted">{pct(r.risk.exposure)} van het geld staat in de markt. De grens is {pct(r.settings.max_exposure)}.</p>
    </section>
  )
}

function Trades({ report: r }: { report: PilotReport }) {
  const [shown, more] = useMore([...r.trades].sort((a, b) => Number(b.out_ts) - Number(a.out_ts)), 15)
  if (r.trades.length === 0) return null
  return (
    <details className="tr-fold">
      <summary>Gesloten trades <span className="bd-num text-muted">{r.trades.length}{r.trades.length < r.trades_count && ` van ${r.trades_count}`}</span></summary>
      <div className="grid gap-3">
        <Table label="Gesloten trades van de Pilot" columns={['Eruit', 'Markt', 'Regel', 'Instap', 'Uitstap', 'Kosten', 'Na kosten', 'Waarom']} right={['Instap', 'Uitstap', 'Kosten', 'Na kosten']}>
          {shown.map((t) => (
            <tr key={`${t.market}-${t.in_ts}-${t.out_ts}`} role="row">
              <Td label="Eruit">{moment(t.out_ts)}</Td>
              <Td label="Markt">{marketLabel(t.market)}{t.side === 'short' && <span className="block text-[0.8125rem] text-muted">{side(t.side)}</span>}</Td>
              <Td label="Regel">{ruleName(t.rule)}</Td>
              <Td label="Instap" num>{price(t.in_price, currencyOf(t.market))}</Td>
              <Td label="Uitstap" num>{price(t.out_price, currencyOf(t.market))}</Td>
              <Td label="Kosten" num>{eur(t.costs)}</Td>
              <Td label="Na kosten" num>{eurSigned(t.pnl)}<span className="block text-muted">{change2(t.net)}</span></Td>
              <Td label="Waarom" wide>{t.reason}</Td>
            </tr>
          ))}
        </Table>
        {more}
      </div>
    </details>
  )
}

function Log({ report: r }: { report: PilotReport }) {
  const [shown, more] = useMore([...r.log].sort((a, b) => Number(b.ts) - Number(a.ts)), 25)
  if (r.log.length === 0) return null
  return (
    <details className="tr-fold">
      <summary>Logboek <span className="bd-num text-muted">{r.log.length}</span></summary>
      <div className="grid gap-3">
        <ol role="list" className="pt-rows pt-log">
          {shown.map((l, i) => (
            <li key={`${l.ts}-${i}`}>
              <time>{moment(l.ts)}</time>
              <span className="min-w-0 break-words"><span className="text-muted">{LOG_KIND[l.kind] ?? l.kind}{l.market && `, ${marketLabel(l.market)}`}: </span>{l.text}</span>
            </li>
          ))}
        </ol>
        {more}
      </div>
    </details>
  )
}
