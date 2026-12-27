import type { ReactNode } from 'react'
import { eur } from '../company/labels'
import { change2 as signed, moment } from '../lab/lab'
import { Tag } from '../ui'
import { CHANGE_STATUS, CHANGE_TONE, changeName, marketLabel, valueText } from './names'
import type { Change, Review } from './types'
import { useMore } from './hooks'

const PAGE = 6

/** The diary: what went well, what went badly, what it changed and what that did. Newest first. */
export function Reviews({ reviews }: { reviews: Review[] }) {
  const [shown, more] = useMore([...reviews].sort((a, b) => Number(b.ts) - Number(a.ts)), PAGE)
  return (
    <section aria-labelledby="reviews-title" className="grid gap-3">
      <div>
        <h3 id="reviews-title" className="text-lg font-semibold">Dagboek</h3>
        <p className="text-sm text-pretty text-muted">Na elke terugblik schrijft de Pilot op wat er gebeurde. Hij verandert hooguit twee dingen, en soms bewust niets.</p>
      </div>
      {reviews.length === 0 ? <p className="pt-rows pt-empty">Nog geen terugblik. De eerste komt na de eerste hele dag of week.</p> : (
        <ol role="list" className="tr-diary">{shown.map((r) => <Entry key={r.id} review={r} />)}</ol>
      )}
      {more}
    </section>
  )
}

function Entry({ review: r }: { review: Review }) {
  return (
    <li>
      <article aria-labelledby={`review-${r.id}`} className="grid gap-4">
        <header>
          <p className="flex flex-wrap gap-x-4 text-[0.8125rem] text-muted">
            <time className="bd-num">{moment(r.ts)}</time>
            {r.by && <span>{r.by === 'claude' ? 'gekozen door Claude, uit wat de regels toestaan' : 'gekozen door de vaste regels'}</span>}
          </p>
          <h4 id={`review-${r.id}`} className="mt-1 max-w-3xl font-medium text-pretty">{r.summary}</h4>
        </header>
        <dl className="tr-figures">
          <div><dt>Resultaat</dt><dd>{signed(r.numbers.net)}</dd></div>
          <div><dt>Vasthouden</dt><dd>{signed(r.numbers.benchmark)}</dd></div>
          <div><dt>Kosten</dt><dd>{eur(r.numbers.costs)}</dd></div>
          <div><dt>Trades</dt><dd>{r.numbers.trades}</dd></div>
        </dl>
        {(r.good.length > 0 || r.bad.length > 0) && (
          <div className="grid gap-4 md:grid-cols-2">
            <Points title="Ging goed" points={r.good} none="Niets bijzonders." />
            <Points title="Ging niet goed" points={r.bad} none="Niets bijzonders." />
          </div>
        )}
        {r.changes.length === 0 ? <p className="text-sm text-soft">Niets veranderd.</p> : (
          <ul role="list" className="grid gap-3">{r.changes.map((c) => <li key={c.id}><ChangeCard change={c} /></li>)}</ul>
        )}
      </article>
    </li>
  )
}

function Points({ title, points, none }: { title: string; points: string[]; none: string }) {
  return (
    <div>
      <h5 className="text-sm font-medium">{title}</h5>
      {points.length === 0 ? <p className="mt-1 text-sm text-muted">{none}</p> : <ul className="wd-hints mt-1.5 text-[0.9375rem]">{points.map((p) => <li key={p}>{p}</li>)}</ul>}
    </div>
  )
}

/** One change: before and after next to each other, why, and later what it did. */
export function ChangeCard({ change: c, children }: { change: Change; children?: ReactNode }) {
  return (
    <div className="tr-change">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-medium">{changeName(c.kind)}{c.market && <span className="font-normal text-soft">, {marketLabel(c.market)}</span>}</p>
        <Tag tone={CHANGE_TONE[c.status]}>{CHANGE_STATUS[c.status]}</Tag>
      </div>
      <dl className="tr-swap">
        <div><dt>{c.status === 'proposed' ? 'nu' : 'eerst'}</dt><dd>{valueText(c.before, c.kind)}</dd></div>
        <div data-new><dt>{c.status === 'proposed' || c.status === 'rejected' ? 'voorstel' : 'daarna'}</dt><dd>{valueText(c.after, c.kind)}</dd></div>
      </dl>
      <p className="text-sm text-pretty text-soft">{c.reason}</p>
      {c.effect ? <p className="text-sm text-pretty">{c.status !== 'rejected' && <span className="text-muted">Wat het deed: </span>}{c.effect}</p>
        : (c.status === 'applied' || c.status === 'accepted') && <p className="text-sm text-muted">Wat dit deed, staat er na een volgende terugblik bij.</p>}
      {children}
    </div>
  )
}
