import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { FlatList, View } from 'react-native'
import { api } from '../lib/api'
import { hitSize, radius, space, useTheme } from '../lib/theme'
import { type Form, FORM_STATUS_TONE, formLabel, statusLabel } from './formMeta'
import { CardLink, ListHead, Refresh, Screen, Status, styles, Tap, Txt, useListStyle } from './ui'

type Counts = { new: number; in_progress: number; mine: number; unassigned: number }
type Response = { data: Form[]; counts: Counts }
type Segment = 'open' | 'mine' | 'unassigned'

// Every segment shows only work that is still open (new + in progress), matching the counts.
const query: Record<Segment, string> = { open: 'status=open', mine: 'status=open&assigned=me', unassigned: 'status=open&assigned=unassigned' }
const segments: { key: Segment; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'mine', label: 'Mijn' },
  { key: 'unassigned', label: 'Niet toegewezen' },
]

export function FormsScreen() {
  const { c } = useTheme()
  const listStyle = useListStyle()
  const [segment, setSegment] = useState<Segment>('open')
  const [items, setItems] = useState<Form[]>([])
  const [counts, setCounts] = useState<Counts | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await api<Response>(`/api/forms?${query[segment]}`)
      setItems(res.data)
      setCounts(res.counts)
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [segment])
  useEffect(() => {
    setLoading(true)
  }, [segment])
  // Reload whenever the screen gets focus again (e.g. back from a form you just changed).
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  return (
    <Screen>
      <FlatList
        data={items}
        keyExtractor={(f) => String(f.id)}
        contentContainerStyle={listStyle}
        refreshControl={
          <Refresh
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              void load()
            }}
          />
        }
        ListHeaderComponent={
          <ListHead label="Openstaand werk" title="Formulieren">
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {segments.map((s) => {
                const active = s.key === segment
                const count = counts ? (s.key === 'open' ? counts.new + counts.in_progress : counts[s.key]) : null
                const text = count === null ? s.label : `${s.label} · ${count}`
                return (
                  <Tap
                    key={s.key}
                    accessibilityState={{ selected: active }}
                    onPress={() => setSegment(s.key)}
                    style={{ flexGrow: 1, minHeight: hitSize, paddingHorizontal: space.sm, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderColor: active ? c.signal : c.line, backgroundColor: active ? c.signalDim : 'transparent' }}
                  >
                    <Txt kind="small" tone={active ? 'text' : 'soft'} style={{ fontWeight: '600' }}>{text}</Txt>
                  </Tap>
                )
              })}
            </View>
            {loading && <Txt tone="muted">Laden…</Txt>}
            {error && <Txt tone="danger">Kon de formulieren niet laden. Trek omlaag om opnieuw te proberen.</Txt>}
          </ListHead>
        }
        ListEmptyComponent={!loading && !error ? <Txt tone="muted">Geen formulieren hier.</Txt> : undefined}
        renderItem={({ item }) => (
          <CardLink onPress={() => router.push(`/forms/${item.id}`)}>
            <View style={styles.split}>
              <Txt kind="small" tone="muted">{formLabel[item.form]}</Txt>
              <Status tone={FORM_STATUS_TONE[item.status]}>{statusLabel[item.status]}</Status>
            </View>
            <Txt kind="heading">{item.name}</Txt>
            <Txt numberOfLines={1} tone="soft">{item.message.split('\n')[0]}</Txt>
            <Txt kind="small" tone="muted">{item.assigned_to ? item.assigned_to.name : 'Niet toegewezen'}</Txt>
          </CardLink>
        )}
      />
    </Screen>
  )
}
