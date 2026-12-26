import { Suspense, lazy, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apiFetch } from '../../lib/api'
import { Ticker } from '../Ticker'
import type { AgentStatus, Company, DepartmentSummary, LockedDepartment, Paginated, RunRow } from '../types'
import { Loading, Notice, PageHeader, Tag } from '../ui'
import { HeadquartersWait } from './HeadquartersWait'
import { Icon } from '../icons'
import { useAuth } from '../auth'
import { isActive } from '../runs/runs'
import { accentStyle, KNOWLEDGE, STATUS_LABEL, STATUS_TONE, TOOL_LABEL, TOOL_TONE } from './labels'
import '../worlds.css'

const STATUS_ORDER: AgentStatus[] = ['running', 'ready', 'needs_tool']

/** The 3D view loads on this page only, after the page itself. If it cannot load, the lists carry on alone. */
const CompanyExplorer = lazy(() =>
  import('./CompanyExplorer').catch(() => ({
    default: () => <p role="status" className="pt-rows p-4 text-[0.9375rem]">De kaart kon niet laden. De lijst hieronder werkt gewoon.</p>,
  })),
)

/** Assignments per department: with the team now, and waiting for the owner. */
type Work = Record<string, { running: number; review: number }>

/** The company: the headquarters to look into, and under it the same company as plain lists. */
export function CompanyPage() {
  const [company, setCompany] = useState<Company | null>(null)
  const [work, setWork] = useState<Work>({})
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiFetch<Company>('/api/company')
      .then((c) => !cancelled && setCompany(c))
      .catch(() => !cancelled && setError(true))
    // The map only counts approvals in the inbox. Without this answer the page leaves the assignments out.
    Promise.all(['page=1', 'status=review&page=1'].map((query) => apiFetch<Paginated<RunRow>>(`/api/team-runs?${query}`)))
      .then((pages) => {
        const runs = new Map(pages.flatMap((p) => p.data).map((r) => [r.uuid, r]))
        const count: Work = {}
        for (const run of runs.values()) {
          const own = (count[run.department] ??= { running: 0, review: 0 })
          if (isActive(run)) own.running++
          if (run.status === 'review') own.review++
        }
        if (!cancelled) setWork(count)
      })
      .catch(() => undefined)
    return () => { cancelled = true }
  }, [])

  return (
    <section>
      <PageHeader label="Bedrijfskaart" title="Bedrijf" sub="Negen afdelingen rond Claude, op één kennisbank. Acht werken voor klanten; Trading is je eigen lab, op papier." />
      {error && <Notice tone="danger">Laden lukte niet.</Notice>}
      {!company && !error && <Loading tall />}
      {company && (
        <>
          <section aria-labelledby="hq-title">
            <h2 id="hq-title" className="sr-only">Hoofdkantoor</h2>
            <Suspense fallback={<HeadquartersWait />}><CompanyExplorer departments={company.departments} /></Suspense>
          </section>
          <CompanyMap company={company} work={work} />
        </>
      )}
    </section>
  )
}

function CompanyMap({ company, work }: { company: Company; work: Work }) {
  const { tools, claude, departments, knowledge } = company
  return (
    <>
      <section aria-labelledby="departments-title" className="mt-6">
        <h2 id="departments-title" className="p-label mb-3">Afdelingen</h2>
        <ul className="pt-cells wd-tiles sm:grid-cols-2 xl:grid-cols-3">
          {departments.map((d) => (d.access ? <DepartmentTile key={d.key} department={d} work={work[d.key]} /> : <LockedTile key={d.key} department={d} />))}
        </ul>
      </section>

      <section data-testid="claude-tile" aria-labelledby="claude-title" className="p-card pt-key grid items-center gap-x-10 gap-y-5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <h2 id="claude-title" className="text-2xl font-bold">Claude</h2>
          <p className="mt-1 text-[0.9375rem] text-soft">Leest de tools, de afdelingen en de kennisbank.</p>
        </div>
        <dl className="grid grid-cols-3 gap-x-8 sm:gap-x-12">
          <Stat testId="claude-total" value={claude.agents_total} label="agents" />
          <Stat testId="claude-enabled" value={claude.agents_enabled} label="aan" />
          <Stat testId="claude-running" value={claude.agents_running} label="draaien" />
        </dl>
      </section>

      <section aria-labelledby="tools-title">
        <h2 id="tools-title" className="p-label mb-3">Tools</h2>
        <ul className="pt-cells grid-cols-2 lg:grid-cols-4">
          {tools.map((t) => (
            <li key={t.key} data-testid={`tool-${t.key}`}>
              <p className="font-medium">{t.name}</p>
              <p className="mt-0.5"><Tag tone={TOOL_TONE[t.status]}>{TOOL_LABEL[t.status]}</Tag></p>
              {t.note && <p className="mt-1 text-[0.8125rem] text-pretty text-muted">{t.note}</p>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="knowledge-title">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="knowledge-title" className="p-label">Kennisbank</h2>
          <Link to="/portal/knowledge" className="pt-quiet -mr-3 inline-flex items-center" data-tone="signal">Naar de kennisbank</Link>
        </div>
        <ul className="pt-cells grid-cols-3 lg:grid-cols-6">
          {KNOWLEDGE.map((k) => (
            <li key={k.kind} data-testid={`kb-${k.kind}`}>
              <p className="pt-cap text-soft!">{k.label}</p>
              <p className="pt-num mt-1">{knowledge[k.kind] ?? 0}</p>
              <p className="mt-0.5 text-[0.8125rem] text-muted">{k.public ? 'publiek' : 'intern'}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-pretty text-muted">De websitechat leest alleen de publieke soorten. Werkwijzen, toon en contracten blijven intern.</p>
      </section>
    </>
  )
}

/** Not a dead end: the tile opens the page that says who can give access. */
function LockedTile({ department: d }: { department: LockedDepartment }) {
  return (
    <li data-testid={`dept-${d.key}`} data-locked className="pt-go wd-tile flex flex-col" style={accentStyle(d.key, d.accent)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold"><Link to={`/portal/company/${d.key}`} className="pt-stretch">{d.name}</Link></h3>
        <p className="flex shrink-0 items-center gap-1.5 text-[0.8125rem] text-muted"><Icon name="lock" size={14} />op slot</p>
      </div>
      <p className="wd-sale">{d.for_sale ? 'te koop' : 'eigen lab, niet te koop'}</p>
      <p className="mt-2 text-sm text-pretty text-muted">Je hebt hier geen toegang. De eigenaar of de directie kan die geven.</p>
    </li>
  )
}

function DepartmentTile({ department: d, work }: { department: DepartmentSummary; work?: Work[string] }) {
  const leads = useAuth().may(d.key, 'lead')
  return (
    <li data-testid={`dept-${d.key}`} className="pt-go wd-tile flex flex-col" style={accentStyle(d.key, d.accent)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold">
          {/* The link stretches over the whole tile, so the tile is one big tap target. */}
          <Link to={`/portal/company/${d.key}`} className="pt-stretch">{d.name}</Link>
        </h3>
        <p className="bd-num shrink-0 text-[0.8125rem] text-muted">{d.enabled}/{d.total} aan</p>
      </div>
      <p className="wd-sale">{d.for_sale ? 'te koop' : 'eigen lab, niet te koop'}</p>
      <p className="mt-2 mb-4 text-sm text-pretty text-soft">{d.mission}</p>
      <ul className="mt-auto flex flex-wrap gap-x-4 gap-y-1">
        {STATUS_ORDER.filter((s) => d.status[s] > 0).map((s) => (
          <li key={s}><Tag tone={STATUS_TONE[s]}>{`${d.status[s]} ${STATUS_LABEL[s]}`}</Tag></li>
        ))}
      </ul>
      {/* Links on top of the tile's own link: each number leads to where it can be settled. */}
      <p className="relative z-[1] mt-2 flex w-fit flex-wrap gap-x-4 text-sm font-medium empty:hidden">
        {d.pending_approvals > 0 && <Link to="/portal" className="wd-count text-warn">{d.pending_approvals === 1 ? '1 wacht op akkoord' : `${d.pending_approvals} wachten op akkoord`}</Link>}
        {!!work?.review && <Link to={`/portal/company/${d.key}/runs`} className="wd-count text-warn">{leads ? (work.review === 1 ? '1 resultaat te keuren' : `${work.review} resultaten te keuren`) : work.review === 1 ? '1 resultaat wacht op een keuze' : `${work.review} resultaten wachten op een keuze`}</Link>}
        {!!work?.running && <Link to={`/portal/company/${d.key}/runs`} className="wd-count text-ok">{work.running === 1 ? '1 opdracht loopt' : `${work.running} opdrachten lopen`}</Link>}
      </p>
    </li>
  )
}

function Stat({ testId, value, label }: { testId: string; value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="pt-cap">{label}</dt>
      <dd data-testid={testId}><Ticker value={value} className="pt-num text-3xl!" /></dd>
    </div>
  )
}
