import { useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { space } from '../lib/theme'
import { ACTION_LABEL, ACTION_STATUS, type Form, FORM_STATUS_TONE, type FormStatus, formLabel, statusLabel } from './formMeta'
import { Button, Card, Label, Notice, ScreenScroll, Section, Status, styles, Title, Txt } from './ui'

const statuses: FormStatus[] = ['in_progress', 'answered', 'closed', 'spam']

export function FormDetailScreen({ id }: { id: string }) {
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
    <ScreenScroll>
      {loading && <Txt tone="muted">Laden…</Txt>}
      {error && <Notice>{error}</Notice>}
      {form && (
        <>
          <Label>{`${formLabel[form.form]} · #${form.id}`}</Label>
          <Title>{form.name}</Title>
          <Txt tone="muted">{form.email}</Txt>
          <Card>
            <Txt>{form.message}</Txt>
          </Card>
          <Status tone={FORM_STATUS_TONE[form.status]}>{`Status: ${statusLabel[form.status]}`}</Status>
          <Txt tone="soft">{`Toegewezen aan: ${form.assigned_to?.name ?? 'niemand'}`}</Txt>
          {form.actions && form.actions.length > 0 && (
            <>
              <Section>Gekoppelde acties</Section>
              {form.actions.map((a) => (
                <Txt key={a.id} tone="soft">{`${ACTION_LABEL[a.type] ?? a.type} · ${ACTION_STATUS[a.status] ?? a.status}`}</Txt>
              ))}
            </>
          )}
          {manage ? (
            <View style={{ gap: space.sm, marginTop: space.md }}>
              {/* Already yours: nothing to take over. */}
              {(!me || form.assigned_to?.id !== me.id) && (
                <Button title="Neem op mij" disabled={busy || !me} onPress={() => me && patch({ assigned_to: me.id })} />
              )}
              <View style={[styles.wrap, { gap: space.sm }]}>
                {statuses.map((s) => (
                  <Button key={s} title={statusLabel[s]} variant="ghost" disabled={busy} onPress={() => patch({ status: s })} style={{ flexBasis: '47%', flexGrow: 1 }} />
                ))}
              </View>
            </View>
          ) : (
            <Txt kind="small" tone="muted">Alleen lezen: je rol mag formulieren niet wijzigen.</Txt>
          )}
        </>
      )}
    </ScreenScroll>
  )
}
