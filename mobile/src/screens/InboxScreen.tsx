import { useCallback, useEffect, useState } from 'react'
import { FlatList, RefreshControl, Text } from 'react-native'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useTheme } from '../lib/theme'
import { ActionItem } from './ActionItem'
import type { Action, Paginated } from './types'
import { Label, Screen } from './ui'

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
