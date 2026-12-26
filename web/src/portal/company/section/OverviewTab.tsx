import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { apiFetch } from '../../../lib/api'
import { Icon } from '../../icons'
import { RUN_LABEL, RUN_TONE } from '../../runs/runs'
import { formatTime, type Company, type Paginated, type RunRow } from '../../types'
import { Notice, Tag } from '../../ui'
import { reaches } from '../levels'
import { Handbook } from './Handbook'
import { sectionPath, useSection } from './section'

const LATEST = 5
const day = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' })

/** First what needs a decision, then where things stand, then how this department works. */
export function OverviewTab() {
  const { department, data, level } = useSection()
  const paper = department === 'trading'
  const leads = reaches(level, 'lead')
  const [review, setReview] = useState<RunRow[]>([])
  const [latest, setLatest] = useState<RunRow[] | null>(paper ? [] : null)
  const [inbox, setInbox] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let here = true
    const ask = async () => {
      if (!paper) {
        const list = (query: string) => apiFetch<Paginated<RunRow>>(`/api/team-runs?department=${department}&${query}page=1`)
        try {
          const [open, all] = await Promise.all([list('status=review&'), list('')])
          if (!here) return
          setReview(open.data.filter((r) => r.status === 'review'))
          setLatest(all.data.slice(0, LATEST))
        } catch {
          if (here) setFailed(true)
        }
      }
    }
    void ask()
    // Only the map counts what waits in the inbox. Without it this line is simply not there.
    apiFetch<Company>('/api/company').then(
      (c) => {
        const own = c.departments.find((d) => d.key === department)
        if (here && own?.access) setInbox(own.pending_approvals)
      },
      () => undefined,
    )
    return () => { here = false }
  }, [department, paper])

  const draft = !!data.page?.has_draft
  const nothing = review.length === 0 && inbox === 0 && !(draft && leads)
  const settled = latest !== null || failed
  const { counts } = data
  const on = data.agents.filter((a) => a.enabled).length

  return (
    <>
      <section aria-labelledby="waits-title">
        <h2 id="waits-title" className="mb-3 text-xl font-semibold">{leads ? 'Wacht op jou' : 'Wacht op een keuze'}</h2>
        {failed && <Notice tone="danger">De opdrachten laden niet. Ververs de pagina om het opnieuw te proberen.</Notice>}
        {settled && nothing && !failed && <p className="ds-quiet">{leads ? 'Er wacht niets op je.' : 'Er wacht niets op een keuze.'}</p>}
        {!settled && <p className="ds-quiet">Laden…</p>}
        {!nothing && (
          <ul role="list" className="pt-rows ds-waits">
            {review.map((r) => (
              <Waits key={r.uuid} to={`/portal/runs/${r.uuid}`} title={r.title} meta={`opdracht, ${formatTime(r.created_at)}`}>{leads ? 'Bekijk en kies' : 'Bekijk'}</Waits>
            ))}
            {inbox > 0 && <Waits to="/portal" title={inbox === 1 ? '1 antwoord wacht in de inbox' : `${inbox} antwoorden wachten in de inbox`} meta="voorgesteld door dit team">Naar de inbox</Waits>}
            {draft && leads && <Waits to={sectionPath(department, 'website')} title="Er ligt een concept van de websitetekst" meta="nog niet online">Lees en publiceer</Waits>}
          </ul>
        )}
      </section>

      <section aria-labelledby="stand-title">
        <h2 id="stand-title" className="mb-3 text-xl font-semibold">Zo staat het ervoor</h2>
        <ul role="list" className="pt-cells ds-stand">
          <Stand to="board" label="Op het bord" value={counts.board} note={counts.files === 0 ? 'geen bestanden' : counts.files === 1 ? 'waarvan 1 bestand' : `waarvan ${counts.files} bestanden`} />
          <Stand to="knowledge" label="Eigen kennis" value={counts.knowledge} note={counts.knowledge === 1 ? 'tekst' : 'teksten'} />
          <Stand to="team" label="Agents aan" value={`${on}/${data.agents.length}`} note={on === data.agents.length ? 'allemaal' : `${data.agents.length - on} uit`} />
          <Stand to="website" label="Websitetekst" value={data.page?.published_at ? day.format(new Date(data.page.published_at)) : 'basis'} note={data.page?.published_at ? 'eigen tekst online' : 'de tekst van de site zelf'} />
        </ul>
      </section>

      {!paper && latest && (
        <section aria-labelledby="latest-title">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
            <h2 id="latest-title" className="text-xl font-semibold">Laatste opdrachten</h2>
            <Link to={sectionPath(department, 'runs')} className="pt-quiet -mr-3 inline-flex items-center" data-tone="signal">Alle opdrachten</Link>
          </div>
          <ul role="list" className="pt-rows">
            {latest.map((r) => (
              <li key={r.uuid} className="wd-run">
                <Link to={`/portal/runs/${r.uuid}`} className="pt-stretch font-medium [overflow-wrap:anywhere]">{r.title}</Link>
                <Tag tone={RUN_TONE[r.status]}>{r.status === 'review' && !leads ? 'wacht op een keuze' : RUN_LABEL[r.status]}</Tag>
                <time dateTime={r.created_at} className="pt-meta">{formatTime(r.created_at)}</time>
              </li>
            ))}
            {latest.length === 0 && <li className="pt-empty">Nog geen opdrachten voor deze afdeling.</li>}
          </ul>
        </section>
      )}

      <Handbook />
    </>
  )
}

function Waits({ to, title, meta, children }: { to: string; title: string; meta: string; children: ReactNode }) {
  return (
    <li>
      <span className="min-w-0">
        <Link to={to} className="pt-stretch font-medium [overflow-wrap:anywhere]">{title}</Link>
        <span className="block text-[0.8125rem] text-muted">{meta}</span>
      </span>
      <span aria-hidden="true" className="ds-go">{children} <Icon name="next" size={16} /></span>
    </li>
  )
}

function Stand({ to, label, value, note }: { to: string; label: string; value: ReactNode; note: string }) {
  const { department } = useSection()
  return (
    <li className="pt-go">
      <Link to={sectionPath(department, to)} className="pt-stretch pt-cap">{label}</Link>
      <p className="pt-num mt-1">{value}</p>
      <p className="mt-0.5 text-[0.8125rem] text-muted">{note}</p>
    </li>
  )
}
