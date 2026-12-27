import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Outlet, useLocation, useNavigationType, useParams } from 'react-router'
import { ApiError, apiFetch } from '../../../lib/api'
import { WORLDS } from '../../../worlds/worlds'
import { useAuth } from '../../auth'
import { Icon } from '../../icons'
import type { DepartmentDetail } from '../../types'
import { Crumbs, Loading, Notice } from '../../ui'
import { accentStyle } from '../labels'
import { LEVEL_LABEL, reaches } from '../levels'
import { PaperBanner } from '../ui'
import { sectionApi, sectionPath, type Section } from './section'
import '../../worlds.css'
import './section.css'

type Tab = { path: string; label: string; count?: number; asks?: boolean }
/** These have a menu of their own that stays while only the part under it changes. */
const WITH_MENU = new Set(['pilot', 'tests', 'learn'])
const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

/** One department as a small site of its own: a head in its colour, and tabs that are real addresses. */
export function DepartmentSection() {
  const { key = '' } = useParams()
  // Keyed by the department: another one starts fresh, another tab does not.
  return <SectionView key={key} department={key} />
}

function SectionView({ department }: { department: string }) {
  const { user, levelAt } = useAuth()
  const world = WORLDS.find((w) => w.key === department)
  const [data, setData] = useState<DepartmentDetail | null>(null)
  const [problem, setProblem] = useState<'locked' | 'missing' | 'failed' | null>(null)

  const load = useCallback(
    () =>
      apiFetch<DepartmentDetail>(sectionApi(department)).then(
        (d) => { setData(d); setProblem(null) },
        (err) => {
          const status = err instanceof ApiError ? err.status : 0
          if (status === 403) { setData(null); setProblem('locked') }
          else setProblem(status === 404 ? 'missing' : 'failed')
        },
      ),
    [department],
  )
  useEffect(() => { void load() }, [load])

  const name = data?.department.name ?? world?.name ?? department
  const paper = department === 'trading'
  const level = data?.access ?? levelAt(department)
  const handsOut = user?.role === 'owner' || user?.role === 'director'
  const counts = data?.counts

  const tabs: Tab[] = [
    { path: '', label: 'Overzicht' },
    { path: 'team', label: 'Team' },
    ...(paper ? [{ path: 'desk', label: 'Desk' }, { path: 'lab', label: 'Lab' }, { path: 'pilot', label: 'Pilot' }, { path: 'tests', label: 'Tests' }, { path: 'learn', label: 'Leren' }] : [{ path: 'runs', label: 'Opdrachten', count: counts?.runs_review, asks: true }]),
    { path: 'board', label: 'Bord', count: counts?.board },
    { path: 'knowledge', label: 'Kennis', count: counts?.knowledge },
    { path: 'website', label: 'Website' },
    ...(handsOut ? [{ path: 'access', label: 'Toegang' }] : []),
  ]
  const { pathname } = useLocation()
  const rest = pathname.replace(/\/+$/, '').slice(sectionPath(department).length + 1)
  const current = tabs.find((t) => (t.path === '' ? rest === '' : rest === t.path || rest.startsWith(`${t.path}/`)))

  const title = problem || !current ? name : current.path === '' ? name : `${current.label}, ${name}`
  useEffect(() => { document.title = `${title} · ${brand}` }, [title])

  const waiting = !paper && counts && counts.runs_review > 0 ? counts.runs_review : 0
  return (
    <section className="ds" style={accentStyle(department)}>
      {paper && <PaperBanner />}
      <header className="ds-head" data-locked={problem === 'locked' || undefined}>
        {world && <div aria-hidden="true" className="ds-cover" style={{ '--cover': `url("${import.meta.env.BASE_URL}worlds/${department}/cover.webp")` } as CSSProperties} />}
        <Crumbs trail={[{ to: '/portal/company', label: 'Bedrijf' }]} here={name} />
        <h1 className="pt-title">{name}</h1>
        <p className="ds-line">
          {problem === 'locked' ? <span className="inline-flex items-center gap-2"><Icon name="lock" size={16} /> Op slot</span> : (
            <>
              {waiting > 0 && (
                <Link to={sectionPath(department, 'runs')}>
                  {waiting === 1 ? '1 opdracht wacht' : `${waiting} opdrachten wachten`} op {reaches(level, 'lead') ? 'jou' : 'een keuze'}
                </Link>
              )}
              {waiting === 0 && data && <span>{paper ? 'Eigen lab, op papier en niet te koop' : 'Er wacht geen opdracht op een keuze'}</span>}
              {level && <span className="ds-level">Jij mag hier: {LEVEL_LABEL[level].toLowerCase()}</span>}
            </>
          )}
        </p>
      </header>

      {problem === 'locked' && <Locked name={name} />}
      {problem === 'missing' && <Notice tone="danger">Afdeling niet gevonden.</Notice>}
      {problem === 'failed' && !data && (
        <div className="flex flex-wrap items-center gap-3">
          <Notice tone="danger">Laden lukte niet.</Notice>
          <button type="button" className="p-button-ghost" onClick={() => void load()}>Opnieuw proberen</button>
        </div>
      )}
      {!data && !problem && <Loading />}
      {data && level && (
        <>
          <Tabs department={department} name={name} tabs={tabs} current={current} />
          <Page key={current && WITH_MENU.has(current.path) ? current.path : rest} place={rest}>
            <Outlet context={{ department, name, data, level, update: (change) => setData((d) => d && change(d)), refresh: () => void load() } satisfies Section} />
          </Page>
        </>
      )}
    </section>
  )
}

function Tabs({ department, name, tabs, current }: { department: string; name: string; tabs: Tab[]; current?: Tab }) {
  const row = useRef<HTMLUListElement>(null)
  // On a phone the row is wider than the screen: the open tab is always in sight.
  useEffect(() => {
    const list = row.current
    const tab = list?.querySelector<HTMLElement>('[aria-current]')
    if (list && tab) list.scrollLeft = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2
  }, [current?.path])
  return (
    <nav aria-label={`Onderdelen van ${name}`} className="ds-tabs">
      <ul ref={row} role="list">
        {tabs.map((t) => (
          <li key={t.path}>
            <Link to={sectionPath(department, t.path)} aria-current={t === current ? 'page' : undefined}>
              {t.label}
              {!!t.count && <span className="ds-count" data-asks={t.asks || undefined}>{t.count}{t.asks && <span className="sr-only"> te keuren</span>}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** The open tab. A step to another tab stays where the tabs are, and never leaves the focus in the void. */
function Page({ place, children }: { place: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const byBack = useNavigationType() === 'POP'
  useLayoutEffect(() => {
    const el = box.current
    if (!el || byBack) return
    const tabs = el.previousElementSibling as HTMLElement | null
    if (tabs && tabs.getBoundingClientRect().top < 0) tabs.scrollIntoView?.({ block: 'start' })
    if (document.activeElement === document.body) el.focus({ preventScroll: true })
  }, [byBack, place])
  return <div ref={box} tabIndex={-1} className="ds-page">{children}</div>
}

/** Not a dead end: why it is shut, who can open it, and where this person can go instead. */
function Locked({ name }: { name: string }) {
  const { levelAt } = useAuth()
  const open = WORLDS.filter((w) => levelAt(w.key))
  return (
    <div className="p-card grid max-w-3xl gap-4">
      <h2 className="text-xl font-semibold">Deze afdeling zit voor jou op slot</h2>
      <p className="text-pretty text-soft">
        Je ziet dat {name} bestaat, maar niet wat er binnen gebeurt. De eigenaar of de directie kan je toegang geven. Zeg erbij of je wilt meekijken of meewerken.
      </p>
      {open.length > 0 ? (
        <div>
          <p className="mb-2 text-sm text-muted">Deze afdelingen staan voor je open:</p>
          <ul role="list" className="flex flex-wrap gap-2">
            {open.map((w) => <li key={w.key}><Link to={sectionPath(w.key)} className="pt-chip wd-dot" style={accentStyle(w.key)}>{w.name}</Link></li>)}
          </ul>
        </div>
      ) : <p className="text-sm text-muted">Er staat nog geen afdeling voor je open.</p>}
    </div>
  )
}
