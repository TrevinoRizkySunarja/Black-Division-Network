import { useEffect, useState } from 'react'
import { FlatList, Text, View } from 'react-native'
import { api } from '../lib/api'
import { mono, useTheme } from '../lib/theme'
import type { AgentEvent, Paginated } from './types'
import { Label, Screen } from './ui'

export function ActivityScreen() {
  const { c } = useTheme()
  const [events, setEvents] = useState<AgentEvent[]>([])
  useEffect(() => {
    api<Paginated<AgentEvent>>('/api/events').then((r) => setEvents(r.data)).catch(() => undefined)
  }, [])

  return (
    <Screen>
      <FlatList
        data={events}
        keyExtractor={(e) => String(e.id)}
        contentContainerStyle={{ paddingBottom: 96 }}
        ListHeaderComponent={<><Label>Live</Label><Text style={{ color: c.text, fontSize: 28, fontWeight: '800', marginBottom: 8 }}>Activiteit</Text></>}
        renderItem={({ item }) => (
          <View style={{ borderBottomWidth: 1, borderColor: c.line, paddingVertical: 10 }}>
            <Text style={[{ color: item.agent === 'commander' ? c.signal : c.muted, fontSize: 12 }, mono]}>{item.agent} · {item.type}</Text>
            <Text style={{ color: c.text }}>{item.summary}</Text>
          </View>
        )}
      />
    </Screen>
  )
}
