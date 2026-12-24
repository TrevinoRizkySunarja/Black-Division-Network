import { reasonLabel } from './reasons'
import { useRef, useState } from 'react'
import { View } from 'react-native'
import { ApiError, api } from '../lib/api'
import { decisionHaptic } from '../lib/haptics'
import { space } from '../lib/theme'
import type { Action } from './types'
import { Button, Card, Field, Label, Notice, Status, Txt } from './ui'

const typeLabel = { chat_handoff: 'Chat overgedragen', email_reply: 'Contactformulier', kb_suggestion: 'Nieuwe FAQ' } as const

export function ActionItem({ action, onDone, canApprove }: { action: Action; onDone: (message: string) => void; canApprove: boolean }) {
  const [text, setText] = useState(action.type === 'kb_suggestion' ? (action.payload.body ?? '') : (action.payload.suggested_reply ?? ''))
  const [reason, setReason] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false) // guards double taps before React re-renders

  async function decide(kind: 'approve' | 'reject') {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      await api(`/api/actions/${action.id}/${kind}`, { method: 'POST', json: kind === 'approve' ? { text } : { reason } })
      decisionHaptic(kind)
      onDone(kind === 'reject' ? 'Afgewezen.' : action.type === 'kb_suggestion' ? 'Toegevoegd aan de kennisbank.' : 'Goedgekeurd en verstuurd.')
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) onDone('Al afgehandeld (bijvoorbeeld in het portaal).')
      else setError(err instanceof ApiError && err.status === 422 ? 'Schrijf eerst een antwoord.' : 'Dat lukte niet.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <Card>
      <Label>{`${typeLabel[action.type]} · #${action.id}`}</Label>
      <Txt kind="heading">{action.payload.question ?? action.payload.title ?? action.payload.subject}</Txt>
      {action.payload.to && <Txt tone="muted">Aan: {action.payload.to}</Txt>}
      {action.reason && <Status tone="warn">{reasonLabel(action.reason)}</Status>}
      <Field accessibilityLabel="Antwoord" editable={canApprove} placeholder={action.type === 'kb_suggestion' ? action.payload.hint : undefined} multiline value={text} onChangeText={setText} />
      {error && <Notice>{error}</Notice>}
      {!canApprove ? (
        <Txt kind="small" tone="muted">Alleen lezen: je rol mag niet goedkeuren of afwijzen.</Txt>
      ) : rejecting ? (
        <View style={{ gap: space.sm }}>
          <Field accessibilityLabel="Reden" value={reason} onChangeText={setReason} placeholder="Reden" />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button title="Bevestig afwijzen" variant="danger" disabled={busy || reason.trim() === ''} onPress={() => decide('reject')} style={{ flex: 1 }} />
            <Button title="Annuleer" variant="ghost" onPress={() => setRejecting(false)} />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button title="Goedkeuren" disabled={busy} onPress={() => decide('approve')} style={{ flex: 1 }} />
          <Button title="Afwijzen" variant="ghost" disabled={busy} onPress={() => setRejecting(true)} />
        </View>
      )}
    </Card>
  )
}
