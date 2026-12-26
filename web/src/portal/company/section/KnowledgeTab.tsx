import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apiFetch } from '../../../lib/api'
import { categoryName, KnowledgeEditor } from '../../KnowledgeEditor'
import type { Knowledge, Paginated } from '../../types'
import { Loading, Notice, TabHead } from '../../ui'
import { reaches } from '../levels'
import { useSection } from './section'

/** What the teams read besides their own: the public kinds (docs/api-contract.md, Departments). */
const SHARED = ['faq', 'pricing', 'policy']

/** The knowledge of this department, and the general entries it uses as well. */
export function KnowledgeTab() {
  const { department, name, level, update } = useSection()
  const [own, setOwn] = useState<Knowledge[] | null>(null)
  const [general, setGeneral] = useState<Knowledge[] | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    const res = await apiFetch<Paginated<Knowledge>>(`/api/knowledge?department=${department}`)
    const mine = res.data.filter((k) => k.department === department)
    setOwn(mine)
    update((d) => ({ ...d, counts: { ...d.counts, knowledge: mine.length } }))
    // `update` is new at every render of the section, but always does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [department])

  useEffect(() => {
    load().catch(() => setFailed(true))
    apiFetch<Paginated<Knowledge>>('/api/knowledge').then((r) => setGeneral(r.data.filter((k) => !k.department && k.is_active && SHARED.includes(k.category))), () => undefined)
  }, [load])

  return (
    <>
      <TabHead title="Kennis" sub={`Wat alleen voor ${name} geldt. De chat op de website leest deze teksten niet.`} />
      <p className="ds-quiet -mt-4">Het team leest dit bij elke opdracht, en die tekst kan naar Claude gaan. Zet hier dus geen contracten of gegevens van klanten.</p>
      {failed && <Notice tone="danger">De kennis laadt niet. Ververs de pagina om het opnieuw te proberen.</Notice>}
      {!own && !failed && <Loading />}
      {own && <KnowledgeEditor entries={own} canEdit={reaches(level, 'edit')} department={department} onChanged={load} headings="h3" />}
      {general && (
        <section aria-labelledby="general-title">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
            <h2 id="general-title" className="text-xl font-semibold">Algemene kennis</h2>
            <Link to="/portal/knowledge" className="pt-quiet -mr-3 inline-flex items-center" data-tone="signal">Naar de kennisbank</Link>
          </div>
          <p className="mb-3 text-sm text-pretty text-muted">Deze openbare teksten leest het team ook: FAQ, prijzen en beleid. Toon, werkwijzen en contracten niet. Aanpassen doe je in de kennisbank.</p>
          {general.length === 0
            ? <p className="pt-rows pt-empty">Er staat nog niets openbaars in de kennisbank.</p>
            : (
              <ul role="list" className="pt-rows">
                {general.map((k) => (
                  <li key={k.id}>
                    <details className="ds-fold">
                      <summary><span className="min-w-0 [overflow-wrap:anywhere]">{k.title}</span><span className="shrink-0 text-[0.8125rem] text-muted">{categoryName(k.category)}</span></summary>
                      <p className="whitespace-pre-line text-soft [overflow-wrap:anywhere]">{k.body}</p>
                    </details>
                  </li>
                ))}
              </ul>
            )}
        </section>
      )}
    </>
  )
}
