import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { FlatList, ScrollView } from 'react-native'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { hitSize, space, useTheme } from '../lib/theme'
import { ActionItem } from './ActionItem'
import type { Action, Paginated } from './types'
import { ListHead, Notice, Refresh, Screen, Tap, Txt, useListStyle } from './ui'

const NAV = [
  { href: '/report', label: 'Rapport' },
  { href: '/runs', label: 'Opdrachten' },
  { href: '/hub', label: 'Hub' },
  { href: '/activity', label: 'Activiteit' },
  { href: '/forms', label: 'Formulieren' },
  { href: '/documents', label: 'Voorstellen' },
  { href: '/company', label: 'Bedrijf' },
  { href: '/trading', label: 'Trading' },
] as const

/** Eight links do not fit a 1080-px phone (about 411 dp), so the row scrolls sideways instead of wrapping. */
function NavRow() {
  const { c } = useTheme()
  return (
    <ScrollView
      testID="nav-row"
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, marginHorizontal: -space.gutter, borderBottomWidth: 1, borderColor: c.line }}
      contentContainerStyle={{ gap: space.xs, paddingHorizontal: space.sm }}
    >
      {NAV.map((n) => (
        <Tap
          key={n.href}
          accessibilityRole="link"
          accessibilityLabel={n.label}
          onPress={() => router.push(n.href)}
          style={{ minHeight: hitSize, justifyContent: 'center', paddingHorizontal: space.sm }}
        >
          <Txt tone="soft" style={{ fontWeight: '600' }}>{n.label}</Txt>
        </Tap>
      ))}
    </ScrollView>
  )
}

export function InboxScreen() {
  const { can } = useAuth()
  const listStyle = useListStyle()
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
        contentContainerStyle={listStyle}
        keyboardShouldPersistTaps="handled"
        refreshControl={<Refresh refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}
        ListHeaderComponent={<ListHead label="Goedkeuren" title="Inbox">{notice && <Notice tone="ok">{notice}</Notice>}</ListHead>}
        ListEmptyComponent={actions === null ? undefined : <Txt tone="muted">Niets te keuren.</Txt>}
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
