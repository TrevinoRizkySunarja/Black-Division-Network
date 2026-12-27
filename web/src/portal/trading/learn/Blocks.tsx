import { Link } from 'react-router'
import { useLibrary } from '../api'
import type { Block, Source } from '../types'
import { Calculator } from './Calculators'
import { PatternThumb } from './PatternChart'
import { LEARN, webUrl } from './places'
import { Stage } from './Stage'

/** The text of a lesson. An unknown kind of block is left out: newer material never breaks an older page. */
export function Blocks({ body }: { body: Block[] }) {
  return <div className="tr-lesson">{body.map((b, i) => <One key={i} block={b} />)}</div>
}

function One({ block: b }: { block: Block }) {
  if ('p' in b) return <p>{b.p}</p>
  if ('h' in b) return <h3>{b.h}</h3>
  if ('list' in b) return <ul className="wd-hints">{b.list.map((t) => <li key={t}>{t}</li>)}</ul>
  if ('warn' in b) return <p className="pt-notice" data-tone="warn">{b.warn}</p>
  if ('tool' in b) return <Calculator tool={b.tool} />
  if ('candle' in b) return <Candle name={b.candle} />
  if ('play' in b) return <Stage play={b.play} compact />
  if ('example' in b) {
    return (
      <section aria-label={b.example.title} className="p-card">
        <h4 className="font-semibold">{b.example.title}</h4>
        <dl className="tr-example">{b.example.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
    )
  }
  return null
}

function Candle({ name }: { name: string }) {
  const p = useLibrary('candles').data?.patterns.find((x) => x.key === name)
  if (!p) return <p><Link className="tr-link" to={`${LEARN}/candles/${name}`}>Bekijk dit candle-patroon</Link></p>
  return (
    <Link to={`${LEARN}/candles/${p.key}`} className="p-card tr-patternlink">
      <PatternThumb rows={p.rows} mark={p.mark} />
      <span><b>{p.name}</b><span>{p.look}</span></span>
    </Link>
  )
}

/** A web page of somebody else. Without a proper address it is only text. */
export function Out({ href, children }: { href: string; children: string }) {
  const url = webUrl(href)
  return url ? <a href={url} target="_blank" rel="noopener noreferrer" className="tr-link">{children}<span className="sr-only"> (opent in een nieuw tabblad)</span></a> : <span>{children}</span>
}
export const Sources = ({ sources }: { sources: Source[] }) =>
  sources.length > 0 && <p className="text-[0.8125rem] text-muted">Bron: {sources.map((s, i) => <span key={s.url}>{i > 0 && ', '}<Out href={s.url}>{s.title}</Out></span>)}</p>

export const Points = ({ points }: { points: string[] }) => <ul className="wd-hints text-[0.9375rem]">{points.map((p) => <li key={p}>{p}</li>)}</ul>
