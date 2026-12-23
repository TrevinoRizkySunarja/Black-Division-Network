import { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { api } from '../lib/api'
import { mono, useTheme } from '../lib/theme'
import { AGENT_STATUS, lockLabel } from './companyMeta'
import { stamp } from './format'
import type { AgentDetail } from './types'
import { Label, Screen, styles } from './ui'

const inline = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`(.+?)`/g, '$1')

/** Just enough markdown for the 7-section workflows: headings, bullet and numbered lists, paragraphs. */
function Workflow({ source }: { source: string }) {
  const { c } = useTheme()
  return (
    <View style={{ gap: 6 }}>
      {source.split('\n').map((raw, i) => {
        const line = raw.trim()
        if (!line) return null
        const heading = /^#{1,6}\s+(.*)$/.exec(line)
        if (heading) {
          return (
            <Text key={i} accessibilityRole="header" style={{ color: c.text, fontSize: 16, fontWeight: '700', marginTop: i === 0 ? 0 : 8 }}>
              {inline(heading[1])}
            </Text>
          )
        }
        const bullet = /^[-*]\s+(.*)$/.exec(line)
        if (bullet) return <Text key={i} style={{ color: c.text, paddingLeft: 8 }}>{`▸ ${inline(bullet[1])}`}</Text>
        const numbered = /^(\d+)[.)]\s+(.*)$/.exec(line)
        if (numbered) return <Text key={i} style={{ color: c.text, paddingLeft: 8 }}>{`${numbered[1]}. ${inline(numbered[2])}`}</Text>
        return <Text key={i} style={{ color: c.text }}>{inline(line)}</Text>
      })}
    </View>
  )
}

export function AgentScreen({ agentKey }: { agentKey: string }) {
  const { c } = useTheme()
  const [data, setData] = useState<AgentDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api<AgentDetail>(`/api/agents/${encodeURIComponent(agentKey)}`))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [agentKey])
  useEffect(() => {
    void load()
  }, [load])

  const a = data?.agent
  return (
    <Screen>
      <ScrollView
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
      >
        <Label>Agent</Label>
        {loading && !data && <Text style={{ color: c.muted }}>Laden…</Text>}
        {error && <Text style={{ color: c.danger }}>Kon de agent niet laden. Trek omlaag om opnieuw te proberen.</Text>}
        {a && data && (
          <>
            <Text style={{ color: c.text, fontSize: 28, fontWeight: '800' }}>{a.name}</Text>
            <Text style={{ color: c.text, fontSize: 16 }}>{a.job}</Text>
            <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel, gap: 4 }]}>
              <Text style={{ color: c.muted }}>{`Status: ${AGENT_STATUS[a.status]} · ${a.enabled ? 'aan' : 'uit'}`}</Text>
              <Text style={{ color: c.muted }}>{`Wanneer: ${a.trigger}`}</Text>
              <Text style={{ color: c.muted }}>{`Leest: ${a.tools.length ? a.tools.join(', ') : 'geen tools'}`}</Text>
              <Text style={{ color: a.needs_approval ? c.warn : c.muted }}>{a.needs_approval ? 'Goedkeuring nodig' : 'Geen goedkeuring nodig'}</Text>
              {a.locked && <Text style={{ color: c.muted }}>{lockLabel(a.locked_reason)}</Text>}
            </View>

            <Label>Workflow</Label>
            {a.workflow_edited_at && <Text style={{ color: c.muted, fontSize: 12 }}>{`Aangepast op ${stamp(a.workflow_edited_at)}`}</Text>}
            <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}>
              <Workflow source={a.workflow} />
            </View>

            <Label>Laatste gebeurtenissen</Label>
            {data.events.length === 0 && <Text style={{ color: c.muted }}>Nog geen gebeurtenissen.</Text>}
            {data.events.map((e) => (
              <View key={e.id} style={{ borderBottomWidth: 1, borderColor: c.line, paddingVertical: 8, gap: 2 }}>
                <Text style={{ color: c.muted, fontSize: 12, ...mono }}>{`${stamp(e.created_at)} · ${e.type}`}</Text>
                <Text style={{ color: c.text }}>{e.summary}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
