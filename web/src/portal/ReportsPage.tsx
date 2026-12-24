import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { useAuth } from './auth'
import { Markdown } from './Markdown'
import type { Paginated, Report } from './types'
import { PageHeader } from './ui'

export function ReportsPage() {
  const canGenerate = useAuth().can('generate-reports')
  const [reports, setReports] = useState<Report[]>([])
  const [selected, setSelected] = useState<Report | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const r = await apiFetch<Paginated<Report>>('/api/reports')
    setReports(r.data)
    setSelected((current) => current ?? r.data[0] ?? null)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function generate() {
    setBusy(true)
    try {
      const r = await apiFetch<{ data: Report }>('/api/reports/generate', { method: 'POST' })
      setSelected(r.data)
      await load()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <PageHeader label="Elke ochtend 07:00" title="Rapporten">
        {canGenerate && <button type="button" className="p-button" disabled={busy} onClick={generate}>{busy ? 'Bezig…' : 'Nu genereren'}</button>}
      </PageHeader>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <nav aria-label="Rapporten per dag" className="-mx-1 flex gap-2 overflow-x-auto p-1 lg:max-h-[70svh] lg:flex-col lg:overflow-y-auto">
          {reports.map((r) => (
            <button key={r.id} type="button" onClick={() => setSelected(r)} aria-current={selected?.id === r.id} className="pt-chip bd-num shrink-0">{r.date}</button>
          ))}
        </nav>
        <article className="p-card pt-key min-h-48 self-start sm:p-8!">
          {selected ? <div key={selected.id} className="bd-page-in"><Markdown source={selected.body} /></div> : <p className="text-soft">Nog geen rapport.{canGenerate && ' Klik op “Nu genereren”.'}</p>}
        </article>
      </div>
    </section>
  )
}
