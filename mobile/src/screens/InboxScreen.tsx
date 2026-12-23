import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, Text } from 'react-native'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useTheme } from '../lib/theme'
import { ActionItem } from './ActionItem'
import type { Action, Paginated } from './types'
import { Label, Screen } from './ui'

const NAV = [
  { href: '/report', label: 'Rapport' },
  { href: '/hub', label: 'Hub' },
  { href: '/activity', label: 'Activiteit' },
  { href: '/forms', label: 'Formulieren' },
  { href: '/company', label: 'Bedrijf' },
  { href: '/trading', label: 'Trading' },
] as const

/** Six links do not fit a 1080-px phone (about 411 dp), so the row scrolls sideways instead of wrapping. */
function NavRow() {
  const { c } = useTheme()
  return (
    <ScrollView
      testID="nav-row"
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, marginHorizontal: -16, marginTop: -16, marginBottom: 4 }}
      contentContainerStyle={{ gap: 4, paddingHorizontal: 12 }}
    >
      {NAV.map((n) => (
        <Pressable
          key={n.href}
          accessibilityRole="link"
          accessibilityLabel={n.label}
          onPress={() => router.push(n.href)}
          style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6, opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ color: c.signal, fontWeight: '600' }}>{n.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  )
}

export function InboxScreen() {
  const { can } = useAuth()
  const { c } = useTheme()
  const [actions, setActions] = useState<Action[] | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setActions((await api<Paginated<Action>>('/api/actions?status=pending')).data)
    } catch {
      setActions((a) => a ?? [])
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <Screen>
      <NavRow />
      <FlatList
        data={actions ?? []}
        keyExtractor={(a) => String(a.id)}
        contentContainerStyle={{ gap: 12, paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.signal} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}
        ListHeaderComponent={
          <>
            <Label>Goedkeuren</Label>
            <Text style={{ color: c.text, fontSize: 28, fontWeight: '800', marginTop: 4 }}>Inbox</Text>
            {notice && <Text style={{ color: c.ok, marginTop: 8 }}>{notice}</Text>}
          </>
        }
        ListEmptyComponent={actions === null ? undefined : <Text style={{ color: c.muted }}>Niets te keuren.</Text>}
        renderItem={({ item }) => (
          <ActionItem
            action={item}
            canApprove={can('approve-actions')}
            onDone={(message) => {
              setNotice(message)
              void load()
            }}
          />
        )}
      />
    </Screen>
  )
}
