import { reasonLabel } from './reasons'
import { useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { ApiError, api } from '../lib/api'
import { mono, useTheme } from '../lib/theme'
import type { Action } from './types'
import { Button, Label, styles } from './ui'

const typeLabel = { chat_handoff: 'Chat overgedragen', email_reply: 'Contactformulier', kb_suggestion: 'Nieuwe FAQ' } as const

export function ActionItem({ action, onDone, canApprove }: { action: Action; onDone: (message: string) => void; canApprove: boolean }) {
  const { c } = useTheme()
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
      onDone(kind === 'reject' ? 'Afgewezen.' : action.type === 'kb_suggestion' ? 'Toegevoegd aan de kennisbank.' : 'Goedgekeurd en verstuurd.')
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) onDone('Al afgehandeld (bijvoorbeeld in het portaal).')
      else setError(err instanceof ApiError && err.status === 422 ? 'Schrijf eerst een antwoord.' : 'Dat lukte niet.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const input = [styles.input, { borderColor: c.line, backgroundColor: c.raised, color: c.text }]
  return (
    <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}>
      <Label>{`${typeLabel[action.type]} · #${action.id}`}</Label>
      <Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{action.payload.question ?? action.payload.title ?? action.payload.subject}</Text>
      {action.payload.to && <Text style={{ color: c.muted }}>Aan: {action.payload.to}</Text>}
      {action.reason && <Text style={[{ color: c.warn, fontSize: 12 }, mono]}>{reasonLabel(action.reason)}</Text>}
      <TextInput accessibilityLabel="Antwoord" editable={canApprove} placeholder={action.type === 'kb_suggestion' ? action.payload.hint : undefined} placeholderTextColor={c.muted} multiline style={[input, { minHeight: 90, textAlignVertical: 'top' }]} value={text} onChangeText={setText} />
      {error && <Text style={{ color: c.danger }}>{error}</Text>}
      {!canApprove ? (
        <Text style={{ color: c.muted }}>Alleen lezen: je rol mag niet goedkeuren of afwijzen.</Text>
      ) : rejecting ? (
        <View style={{ gap: 8 }}>
          <TextInput accessibilityLabel="Reden" style={input} value={reason} onChangeText={setReason} placeholder="Reden" placeholderTextColor={c.muted} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Bevestig afwijzen" variant="danger" disabled={busy || reason.trim() === ''} onPress={() => decide('reject')} style={{ flex: 1 }} />
            <Button title="Annuleer" variant="ghost" onPress={() => setRejecting(false)} />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Goedkeuren" disabled={busy} onPress={() => decide('approve')} style={{ flex: 1 }} />
          <Button title="Afwijzen" variant="ghost" disabled={busy} onPress={() => setRejecting(true)} />
        </View>
      )}
    </View>
  )
}
