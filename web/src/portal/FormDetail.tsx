import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apiFetch } from '../lib/api'
import { useAuth } from './auth'
import { formatTime, type Assignee, type FormItem, type FormStatus } from './types'

export const STATUS_LABEL: Record<FormStatus, string> = {
  new: 'Nieuw',
  in_progress: 'Bezig',
  answered: 'Beantwoord',
  closed: 'Gesloten',
  spam: 'Spam',
}
const ACTION_LABEL: Record<string, string> = { email_reply: 'E-mailantwoord', chat_handoff: 'Chat-overdracht', kb_suggestion: 'Kennisbank-voorstel' }
const ACTION_STATUS: Record<string, string> = { pending: 'wacht op goedkeuring', approved: 'goedgekeurd', rejected: 'afgewezen', done: 'afgehandeld' }

type Props = { id: number; onChanged: () => void }

export function FormDetail({ id, onChanged }: Props) {
  const { user, can } = useAuth()
  const canManage = can('manage-forms')
  const [item, setItem] = useState<FormItem | null>(null)
  const [assignees, setAssignees] = useState<Assignee[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    setItem(null)
    setError(null)
    apiFetch<{ data: FormItem }>(`/api/forms/${id}`)
      .then((r) => !cancelled && setItem(r.data))
      .catch(() => !cancelled && setError('Formulier kon niet laden.'))
    return () => { cancelled = true }
  }, [id])

  useEffect(() => {
    if (!canManage) return
    let cancelled = false
    apiFetch<{ data: Assignee[] }>('/api/forms/assignees')
      .then((r) => !cancelled && setAssignees(r.data))
      .catch(() => undefined)
    return () => { cancelled = true }
  }, [canManage])

  async function patch(body: { status?: FormStatus; assigned_to?: number | null }) {
    setSaving(true)
    setError(null)
    try {
      const r = await apiFetch<{ data: FormItem }>(`/api/forms/${id}`, { method: 'PATCH', json: body })
      setItem((current) => ({ ...(current ?? r.data), ...r.data, actions: r.data.actions ?? current?.actions }))
      onChanged()
    } catch {
      setError('Opslaan mislukt. Probeer het opnieuw.')
    } finally {
      setSaving(false)
    }
  }

  const options = item?.assigned_to && !assignees.some((a) => a.id === item.assigned_to!.id) ? [...assignees, item.assigned_to] : assignees

  return (
    <section aria-label="Details" className="p-card space-y-4">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {!item && !error && <p className="text-muted">Laden…</p>}
      {item && (
        <>
          <header>
            <p className="font-semibold">{item.name} <span className="font-normal text-muted">· {item.email}</span></p>
            <p className="mt-1 font-mono text-xs text-muted">{formatTime(item.created_at)} · {item.form === 'handoff' ? 'Chat' : 'Contact'}</p>
          </header>
          <p className="text-sm whitespace-pre-wrap">{item.message}</p>
          {item.conversation_id !== null && (
            <Link className="inline-block text-sm text-signal underline" to={`/portal/conversations/${item.conversation_id}`}>Bekijk gesprek</Link>
          )}
          {item.actions && item.actions.length > 0 && (
            <div>
              <p className="p-label">Gekoppelde acties</p>
              <ul className="mt-1 space-y-1 text-sm">
                {item.actions.map((a) => (
                  <li key={a.id}>{ACTION_LABEL[a.type] ?? a.type} <span className="text-muted">· {ACTION_STATUS[a.status] ?? a.status}</span></li>
                ))}
              </ul>
            </div>
          )}
          {canManage ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="p-label">Status</span>
                <select className="p-input mt-1 w-full" value={item.status} disabled={saving} onChange={(e) => void patch({ status: e.target.value as FormStatus })}>
                  {(Object.keys(STATUS_LABEL) as FormStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="p-label">Toegewezen aan</span>
                <select
                  className="p-input mt-1 w-full"
                  value={item.assigned_to?.id ?? ''}
                  disabled={saving}
                  onChange={(e) => void patch({ assigned_to: e.target.value === '' ? null : Number(e.target.value) })}
                >
                  <option value="">Niemand</option>
                  {options.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
              {user && item.assigned_to?.id !== user.id && (
                <button type="button" className="p-button-ghost sm:col-span-2" disabled={saving} onClick={() => void patch({ assigned_to: user.id })}>Neem op mij</button>
              )}
            </div>
          ) : (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="p-label">Status</dt><dd>{STATUS_LABEL[item.status]}</dd></div>
              <div><dt className="p-label">Toegewezen aan</dt><dd>{item.assigned_to?.name ?? 'Niemand'}</dd></div>
            </dl>
          )}
        </>
      )}
    </section>
  )
}
