import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { formatTime, type Paginated, type Submission } from './types'

export function SubmissionsPage() {
  const [list, setList] = useState<Submission[] | null>(null)
  useEffect(() => {
    apiFetch<Paginated<Submission>>('/api/contact-submissions').then((r) => setList(r.data)).catch(() => setList([]))
  }, [])

  return (
    <section className="space-y-6">
      <header><p className="p-label">Formulieren</p><h1 className="mt-1 text-3xl font-bold">Contactformulier</h1></header>
      {list?.length === 0 && <p className="p-card text-muted">Nog geen berichten.</p>}
      <div className="grid gap-4">
        {list?.map((s) => (
          <article key={s.id} className="p-card">
            <div className="flex flex-wrap justify-between gap-2">
              <p className="font-semibold">{s.name} <span className="font-normal text-muted">· {s.email}</span></p>
              <p className="font-mono text-xs text-muted">{formatTime(s.created_at)} · <span className={s.status === 'answered' ? 'text-ok' : 'text-warn'}>{s.status === 'answered' ? 'beantwoord' : 'nieuw'}</span></p>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm">{s.message}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
