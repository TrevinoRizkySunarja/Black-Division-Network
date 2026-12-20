import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { api } from '../lib/api'
import { useTheme } from '../lib/theme'
import { type Form, formLabel, statusLabel } from './formMeta'
import { Screen, styles } from './ui'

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
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {segments.map((s) => {
          const active = s.key === segment
          const count = counts ? (s.key === 'open' ? counts.new + counts.in_progress : counts[s.key]) : null
          const text = count === null ? s.label : `${s.label} · ${count}`
          return (
            <Pressable
              key={s.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setSegment(s.key)}
              style={{ flex: 1, minHeight: 44, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderColor: active ? c.signal : c.line, backgroundColor: active ? c.signal : 'transparent' }}
            >
              <Text style={{ color: active ? c.onSignal : c.text, fontWeight: '600', fontSize: 12 }}>{text}</Text>
            </Pressable>
          )
        })}
      </View>
      {loading && <Text style={{ color: c.muted }}>Laden…</Text>}
      {error && <Text style={{ color: c.danger }}>Kon de formulieren niet laden. Trek omlaag om opnieuw te proberen.</Text>}
      <FlatList
        data={items}
        keyExtractor={(f) => String(f.id)}
        contentContainerStyle={{ gap: 12, paddingBottom: 96 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={c.signal}
            onRefresh={() => {
              setRefreshing(true)
              void load()
            }}
          />
        }
        ListEmptyComponent={!loading && !error ? <Text style={{ color: c.muted }}>Geen formulieren hier.</Text> : undefined}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/forms/${item.id}`)}
            style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ color: c.signal, fontSize: 12, fontWeight: '700' }}>{formLabel[item.form]}</Text>
              <Text style={{ color: c.warn, fontSize: 12 }}>{statusLabel[item.status]}</Text>
            </View>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{item.name}</Text>
            <Text numberOfLines={1} style={{ color: c.text }}>{item.message.split('\n')[0]}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>{item.assigned_to ? item.assigned_to.name : 'Niet toegewezen'}</Text>
          </Pressable>
        )}
      />
    </Screen>
  )
}
