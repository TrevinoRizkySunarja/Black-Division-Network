import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { ActionCard } from './ActionCard'
import { useAuth } from './auth'
import type { Action, Paginated } from './types'

export function InboxPage() {
  const { can } = useAuth()
  const [actions, setActions] = useState<Action[] | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<Paginated<Action>>('/api/actions?status=pending')
      setActions(res.data)
      setError(false)
    } catch {
      setError(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <section className="space-y-6">
      <header>
        <p className="p-label">Goedkeuren</p>
        <h1 className="mt-1 text-3xl font-bold">Inbox</h1>
        <p className="mt-1 text-sm text-muted">Niets gaat naar een klant zonder jouw akkoord.</p>
      </header>
      {notice && <p role="status" className="rounded-md border border-line bg-raised px-3 py-2 text-sm">{notice}</p>}
      {error && <p role="alert" className="text-danger">Laden lukte niet.</p>}
      {actions === null && !error && <p className="text-muted">Laden…</p>}
      {actions?.length === 0 && <p className="p-card text-muted">Niets te keuren. De agents houden het bij.</p>}
      {actions?.map((action) => (
        <ActionCard
          key={action.id}
          action={action}
          canApprove={can('approve-actions')}
          onDone={(message) => {
            setNotice(message)
            void load()
          }}
        />
      ))}
    </section>
  )
}
