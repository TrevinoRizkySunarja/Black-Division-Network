import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { ActionCard } from './ActionCard'
import { useAuth } from './auth'
import type { Action, Paginated } from './types'
import { Loading, Notice, PageHeader } from './ui'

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
    <section>
      <PageHeader label="Goedkeuren" title="Inbox" sub="Niets gaat naar een klant zonder jouw akkoord." />
      {notice && <Notice key={notice}>{notice}</Notice>}
      {error && <Notice tone="danger">Laden lukte niet.</Notice>}
      {actions === null && !error && <Loading rows={2} tall />}
      {actions?.length === 0 && <p className="pt-rows pt-empty">Niets te keuren. De agents houden het bij.</p>}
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
