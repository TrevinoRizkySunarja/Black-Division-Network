import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { useAuth } from './auth'
import { Markdown } from './Markdown'
import type { Paginated, Report } from './types'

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
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="p-label">Elke ochtend 07:00</p><h1 className="mt-1 text-3xl font-bold">Rapporten</h1></div>
        {canGenerate && <button type="button" className="p-button" disabled={busy} onClick={generate}>{busy ? 'Bezig…' : 'Nu genereren'}</button>}
      </header>
      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <nav className="flex gap-2 overflow-x-auto md:flex-col">
          {reports.map((r) => (
            <button key={r.id} type="button" onClick={() => setSelected(r)} className={`rounded-md px-3 py-2 text-left font-mono text-sm ${selected?.id === r.id ? 'bg-raised text-signal' : 'text-muted hover:bg-panel'}`}>{r.date}</button>
          ))}
        </nav>
        <article className="p-card min-h-48">{selected ? <Markdown source={selected.body} /> : <p className="text-muted">Nog geen rapport. Klik op "Nu genereren".</p>}</article>
      </div>
    </section>
  )
}
