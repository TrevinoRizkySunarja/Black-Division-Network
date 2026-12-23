import { useEffect, useState } from 'react'
import { FlatList } from 'react-native'
import { api } from '../lib/api'
import { mono } from '../lib/theme'
import type { AgentEvent, Paginated } from './types'
import { ListHead, Row, Screen, Txt, useListStyle } from './ui'

export function ActivityScreen() {
  const listStyle = useListStyle()
  const [events, setEvents] = useState<AgentEvent[]>([])
  useEffect(() => {
    api<Paginated<AgentEvent>>('/api/events').then((r) => setEvents(r.data)).catch(() => undefined)
  }, [])

  return (
    <Screen>
      <FlatList
        data={events}
        keyExtractor={(e) => String(e.id)}
        contentContainerStyle={[listStyle, { gap: 0 }]}
        ListHeaderComponent={<ListHead label="Live" title="Activiteit" />}
        renderItem={({ item }) => (
          <Row>
            <Txt kind="small" tone={item.agent === 'commander' ? 'signal' : 'muted'} style={mono}>{item.agent} · {item.type}</Txt>
            <Txt>{item.summary}</Txt>
          </Row>
        )}
      />
    </Screen>
  )
}
