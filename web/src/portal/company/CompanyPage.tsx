import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apiFetch } from '../../lib/api'
import type { AgentStatus, Company, DepartmentSummary } from '../types'
import { KNOWLEDGE, STATUS_LABEL, STATUS_STYLE, TOOL_LABEL, TOOL_STYLE } from './labels'

const STATUS_ORDER: AgentStatus[] = ['running', 'ready', 'needs_tool']

/** The company map: tools on top, Claude in the middle, departments around it, one knowledge base below. */
export function CompanyPage() {
  const [company, setCompany] = useState<Company | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiFetch<Company>('/api/company')
      .then((c) => !cancelled && setCompany(c))
      .catch(() => !cancelled && setError(true))
    return () => { cancelled = true }
  }, [])

  return (
    <section className="space-y-8">
      <header>
        <p className="p-label">Bedrijfskaart</p>
        <h1 className="mt-1 text-3xl font-bold">Bedrijf</h1>
        <p className="mt-1 text-sm text-muted">De tools bovenaan, Claude in het midden, de afdelingen eromheen en één kennisbank die elke agent leest.</p>
      </header>
      {error && <p role="alert" className="text-danger">Laden lukte niet.</p>}
      {!company && !error && <p className="text-muted">Laden…</p>}
      {company && <CompanyMap company={company} />}
    </section>
  )
}

function CompanyMap({ company }: { company: Company }) {
  const { tools, claude, departments, knowledge } = company
  return (
    <>
      <section aria-labelledby="tools-title">
        <h2 id="tools-title" className="p-label mb-2">Tools</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tools.map((t) => (
            <li key={t.key} data-testid={`tool-${t.key}`} className="rounded-md border border-line bg-panel px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{t.name}</span>
                <span className={`rounded-full border px-2 py-0.5 font-mono text-[11px] whitespace-nowrap ${TOOL_STYLE[t.status]}`}>{TOOL_LABEL[t.status]}</span>
              </div>
              {t.note && <p className="mt-1 text-xs text-muted">{t.note}</p>}
            </li>
          ))}
        </ul>
      </section>

      <Connector />

      <section data-testid="claude-tile" aria-labelledby="claude-title" className="p-card mx-auto max-w-md text-center">
        <h2 id="claude-title" className="font-display text-2xl font-bold">Claude</h2>
        <p className="mt-1 text-sm text-muted">Leest de tools, de afdelingen en de kennisbank.</p>
        <dl className="mt-4 grid grid-cols-3 gap-2">
          <Stat testId="claude-total" value={claude.agents_total} label="agents" />
          <Stat testId="claude-enabled" value={claude.agents_enabled} label="aan" />
          <Stat testId="claude-running" value={claude.agents_running} label="draaien" />
        </dl>
      </section>

      <Connector />

      <section aria-labelledby="departments-title">
        <h2 id="departments-title" className="p-label mb-2">Afdelingen</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {departments.map((d) => <DepartmentTile key={d.key} department={d} />)}
        </ul>
      </section>

      <section aria-labelledby="knowledge-title" className="rounded-[10px] border border-line bg-panel p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="knowledge-title" className="p-label">Kennisbank</h2>
          <Link to="/portal/knowledge" className="text-xs text-signal hover:underline">Naar de kennisbank</Link>
        </div>
        <ul className="grid grid-cols-3 gap-2 md:grid-cols-6">
          {KNOWLEDGE.map((k) => (
            <li key={k.kind} data-testid={`kb-${k.kind}`} className="rounded-md border border-line bg-raised px-3 py-2">
              <p className="text-xs text-muted">{k.label}</p>
              <p className="font-mono text-xl font-semibold">{knowledge[k.kind] ?? 0}</p>
              <p className="font-mono text-[10px] tracking-wider text-muted uppercase">{k.public ? 'publiek' : 'intern'}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">De websitechat leest alleen de publieke soorten. Werkwijzen, toon en contracten blijven intern.</p>
      </section>
    </>
  )
}

function DepartmentTile({ department: d }: { department: DepartmentSummary }) {
  return (
    <li data-testid={`dept-${d.key}`} className="relative rounded-[10px] border border-line bg-panel p-4 transition hover:border-signal/60">
      <h3 className="font-semibold">
        {/* The link stretches over the whole tile, so the tile is one big tap target. */}
        <Link to={`/portal/company/${d.key}`} className="after:absolute after:inset-0 after:rounded-[10px] focus-visible:outline-none">{d.name}</Link>
      </h3>
      <p className="mt-1 line-clamp-2 text-xs text-muted">{d.mission}</p>
      <p className="mt-3 font-mono text-xs text-muted">{d.total} agents · {d.enabled} aan</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {STATUS_ORDER.filter((s) => d.status[s] > 0).map((s) => (
          <li key={s} className={`rounded-full border px-2 py-0.5 font-mono text-[11px] ${STATUS_STYLE[s]}`}>{`${d.status[s]} ${STATUS_LABEL[s]}`}</li>
        ))}
      </ul>
      {d.pending_approvals > 0 && (
        <p className="mt-2 text-xs text-warn">{d.pending_approvals === 1 ? '1 wacht op akkoord' : `${d.pending_approvals} wachten op akkoord`}</p>
      )}
    </li>
  )
}

function Stat({ testId, value, label }: { testId: string; value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse rounded-md border border-line bg-raised px-2 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd data-testid={testId} className="font-mono text-2xl font-semibold">{value}</dd>
    </div>
  )
}

function Connector() {
  return <div aria-hidden className="mx-auto h-6 w-px bg-line" />
}
