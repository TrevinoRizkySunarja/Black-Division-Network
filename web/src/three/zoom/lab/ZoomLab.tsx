import { useEffect, useState } from 'react'
import { DEPARTMENTS, type DeptKey } from '../../layout'
import { DepartmentExplorer } from '../DepartmentExplorer'
import { CATALOGUE } from './catalogue'

/**
 * Dev only, at /lab/zoom: the explorer in a page that scrolls, tied to #afdeling=<key> as the site will do it.
 * ?panel=custom shows renderPanel, ?pending=1 the approval glow, ?off=1 a switched-off agent.
 */
const fromHash = (): DeptKey | null => {
  const key = new URLSearchParams(window.location.hash.slice(1)).get('afdeling')
  return DEPARTMENTS.find((d) => d.key === key)?.key ?? null
}
const query = new URLSearchParams(window.location.search)
const agents = query.has('off')
  ? { ...CATALOGUE, trading: CATALOGUE.trading.map((a) => (a.name === 'Scalper' ? { ...a, enabled: false } : a)) }
  : CATALOGUE
const pending = query.has('pending') ? { customer: 2, sales: 1 } : undefined
const custom = (key: DeptKey) => (
  <div className="grid gap-3 text-sm">
    <p>Eigen inhoud voor {key}.</p>
    <a className="p-button-ghost" href="/portal/company">Open afdeling</a>
  </div>
)

export function ZoomLab() {
  const [dept, setDept] = useState(fromHash)
  useEffect(() => {
    const follow = () => setDept(fromHash())
    window.addEventListener('popstate', follow)
    return () => window.removeEventListener('popstate', follow)
  }, [])
  return (
    <main className="min-h-svh bg-ink px-5 py-16 md:px-12">
      <div className="mx-auto max-w-[75rem]">
        <h1 className="bd-heading mb-6 text-title">Kijk binnen bij elke afdeling</h1>
        <DepartmentExplorer
          agents={agents}
          pending={pending}
          initial={dept}
          renderPanel={query.get('panel') === 'custom' ? custom : undefined}
          onChange={(key) => {
            window.history.pushState(null, '', key ? `#afdeling=${key}` : window.location.pathname + window.location.search)
            setDept(key)
          }}
        />
        <p className="h-[70svh] pt-8 text-muted">Ruimte om te scrollen.</p>
      </div>
    </main>
  )
}
