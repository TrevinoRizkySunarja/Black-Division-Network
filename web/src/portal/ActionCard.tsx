import { reasonLabel } from './reasons'
import { useState } from 'react'
import { ApiError, apiFetch } from '../lib/api'
import { formatTime, type Action } from './types'
import { Tag } from './ui'

const typeLabel: Record<Action['type'], string> = {
  chat_handoff: 'Chat overgedragen',
  email_reply: 'Antwoord op contactformulier',
  kb_suggestion: 'Nieuwe FAQ voorgesteld',
}

type Props = { action: Action; onDone: (message: string) => void; canApprove: boolean }

export function ActionCard({ action, onDone, canApprove }: Props) {
  const isFaq = action.type === 'kb_suggestion'
  const [text, setText] = useState(isFaq ? (action.payload.body ?? '') : (action.payload.suggested_reply ?? ''))
  const [title, setTitle] = useState(action.payload.title ?? '')
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function decide(kind: 'approve' | 'reject') {
    setBusy(true)
    setError(null)
    try {
      const json = kind === 'reject' ? { reason } : isFaq ? { text, title } : { text }
      // Only the static demo sends a message of its own, because nothing really goes out there.
      const res = await apiFetch<{ message?: string } | null>(`/api/actions/${action.id}/${kind}`, { method: 'POST', json })
      onDone(res?.message ?? (kind === 'reject' ? 'Afgewezen.' : isFaq ? 'Toegevoegd aan de kennisbank.' : 'Goedgekeurd en verstuurd.'))
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        onDone('Al afgehandeld (bijvoorbeeld op je telefoon).')
        return
      }
      setError(err instanceof ApiError && err.status === 422 ? 'Schrijf eerst een antwoord.' : 'Dat lukte niet. Probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  const context = isFaq ? null : (action.payload.question ?? action.payload.subject)

  return (
    <article className="p-card bd-reveal grid gap-4">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="p-label">{typeLabel[action.type]} · #{action.id}</p>
          {context && <h2 className="mt-2 text-xl font-semibold text-pretty">{context}</h2>}
          {action.payload.to && <p className="mt-1 text-sm break-words text-muted">Aan: {action.payload.to}</p>}
        </div>
        <div className="flex items-baseline gap-3 sm:flex-col sm:items-end sm:gap-1">
          <Tag tone="warn">wacht op jou</Tag>
          <time dateTime={action.created_at} className="pt-meta">{formatTime(action.created_at)}</time>
        </div>
      </header>
      {action.reason && <p className="text-sm text-muted">Waarom: <span className="text-text">{reasonLabel(action.reason)}</span> · voorgesteld door {action.proposed_by}</p>}
      {isFaq && (
        <label className="pt-field">
          <span>Titel</span>
          <input className="p-input" value={title} readOnly={!canApprove} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </label>
      )}
      <label className="pt-field">
        <span>{isFaq ? 'FAQ-tekst' : 'Antwoord aan klant'}</span>
        <textarea
          className="p-input min-h-32 leading-relaxed"
          readOnly={!canApprove}
          value={text}
          placeholder={isFaq ? action.payload.hint : undefined}
          onChange={(e) => setText(e.target.value)}
          maxLength={5000}
        />
      </label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {!canApprove ? (
        <p className="text-sm text-muted">Alleen lezen: je rol mag niet goedkeuren of afwijzen.</p>
      ) : rejecting ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="pt-field min-w-full flex-1 sm:min-w-48">
            <span>Reden</span>
            <input className="p-input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} />
          </label>
          <button type="button" className="p-button-danger" disabled={busy || reason.trim() === ''} onClick={() => decide('reject')}>Bevestig afwijzen</button>
          <button type="button" className="p-button-ghost" onClick={() => setRejecting(false)}>Annuleer</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="p-button flex-1 sm:flex-none" disabled={busy} onClick={() => decide('approve')}>Goedkeuren</button>
          <button type="button" className="p-button-ghost flex-1 sm:flex-none" disabled={busy} onClick={() => setRejecting(true)}>Afwijzen</button>
        </div>
      )}
    </article>
  )
}
