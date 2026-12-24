import { useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { DeptKey } from '../../three/layout'
import { DepartmentExplorer } from '../../three/zoom/DepartmentExplorer'
import { CATALOGUE, COUNTS } from '../catalogue'
import { departmentFromHash, departmentHash } from '../departmentHash'
import { useScrollProgress } from '../motion'

/** The headquarters to look into. The opened department is in the address: #afdeling=sales. */
export function Explore() {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const dept = departmentFromHash(hash)
  const stage = useRef<HTMLDivElement>(null)
  useScrollProgress(stage, 1, 0.45)

  function onChange(key: DeptKey | null) {
    // Opening from the overview is a step back button can undo; switching and closing are not.
    navigate({ hash: departmentHash(key) }, { replace: key === null || dept !== null, preventScrollReset: true })
  }

  return (
    <section id="afdelingen" aria-labelledby="afdelingen-kop" className="site-section">
      <div className="mx-auto max-w-[90rem] px-[var(--bd-gutter)]">
        <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
          <h2 id="afdelingen-kop" className="bd-display text-display">Kijk binnen bij elke afdeling.</h2>
          <p className="max-w-[34rem] text-pretty text-soft">
            Het hoofdkantoor telt {COUNTS.total} agents. Nu <Status dot="bg-status-running">draaien er {COUNTS.running}</Status>, waarvan {COUNTS.runningTrading} met nepgeld op de handelsdesk. Voor {COUNTS.ready} ligt een <Status dot="bg-status-ready">workflow klaar</Status>, en {COUNTS.needsTool} <Status dot="bg-status-needs-tool">wachten op een tool</Status>.
          </p>
        </div>
        <div className="mt-10 lg:mt-14">
          <div ref={stage} className="site-open">
            <DepartmentExplorer agents={CATALOGUE} initial={dept} onChange={onChange} className="[--explorer-top:4.5rem]" />
          </div>
        </div>
        <p className="mt-8 max-w-[44rem] text-pretty text-muted">
          Wat je nu kunt afnemen, is het werk van de afdeling Klant: de chatbot, het contactformulier en het ochtendrapport. De andere afdelingen laten zien hoe we zelf werken en waar we aan bouwen.
        </p>
      </div>
    </section>
  )
}

function Status({ dot, children }: { dot: string; children: React.ReactNode }) {
  return (
    <span className="font-medium whitespace-nowrap text-text">
      <span aria-hidden="true" className={`mr-1.5 inline-block size-1.5 rounded-full align-middle ${dot}`} />
      {children}
    </span>
  )
}
