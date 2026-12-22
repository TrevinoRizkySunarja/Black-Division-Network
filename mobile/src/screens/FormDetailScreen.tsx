import { useCallback, useEffect, useRef, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useTheme } from '../lib/theme'
import { ACTION_LABEL, ACTION_STATUS, type Form, type FormStatus, formLabel, statusLabel } from './formMeta'
import { Button, Label, Screen, styles } from './ui'

const statuses: FormStatus[] = ['in_progress', 'answered', 'closed', 'spam']

export function FormDetailScreen({ id }: { id: string }) {
  const { c } = useTheme()
  const { me, can } = useAuth()
  const [form, setForm] = useState<Form | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false) // guards double taps before React re-renders

  const load = useCallback(async () => {
    try {
      setForm((await api<{ data: Form }>(`/api/forms/${id}`)).data)
      setError(null)
    } catch {
      setError('Kon het formulier niet laden.')
    } finally {
      setLoading(false)
    }
  }, [id])
  useEffect(() => {
    void load()
  }, [load])

  async function patch(json: { status: FormStatus } | { assigned_to: number }) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      const res = await api<{ data: Form }>(`/api/forms/${id}`, { method: 'PATCH', json })
      setForm((prev) => ({ ...res.data, actions: res.data.actions ?? prev?.actions }))
      setError(null)
    } catch {
      setError('Dat lukte niet.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const manage = can('manage-forms')
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 96 }}>
        {loading && <Text style={{ color: c.muted }}>Laden…</Text>}
        {error && <Text style={{ color: c.danger }}>{error}</Text>}
        {form && (
          <>
            <Label>{`${formLabel[form.form]} · #${form.id}`}</Label>
            <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{form.name}</Text>
              <Text style={{ color: c.muted }}>{form.email}</Text>
              <Text style={{ color: c.text }}>{form.message}</Text>
            </View>
            <Text style={{ color: c.warn }}>{`Status: ${statusLabel[form.status]}`}</Text>
            <Text style={{ color: c.muted }}>{`Toegewezen aan: ${form.assigned_to?.name ?? 'niemand'}`}</Text>
            {form.actions && form.actions.length > 0 && (
              <View style={{ gap: 4 }}>
                <Label>Gekoppelde acties</Label>
                {form.actions.map((a) => (
                  <Text key={a.id} style={{ color: c.muted }}>{`${ACTION_LABEL[a.type] ?? a.type} · ${ACTION_STATUS[a.status] ?? a.status}`}</Text>
                ))}
              </View>
            )}
            {manage ? (
              <View style={{ gap: 8 }}>
                {/* Already yours: nothing to take over. */}
                {(!me || form.assigned_to?.id !== me.id) && (
                  <Button title="Neem op mij" disabled={busy || !me} onPress={() => me && patch({ assigned_to: me.id })} />
                )}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {statuses.map((s) => (
                    <Button key={s} title={statusLabel[s]} variant="ghost" disabled={busy} onPress={() => patch({ status: s })} />
                  ))}
                </View>
              </View>
            ) : (
              <Text style={{ color: c.muted }}>Alleen lezen: je rol mag formulieren niet wijzigen.</Text>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
