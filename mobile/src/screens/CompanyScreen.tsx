import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { api } from '../lib/api'
import { mono, useTheme } from '../lib/theme'
import { AGENT_STATUS, AGENT_STATUSES, KNOWLEDGE, TOOL_STATUS } from './companyMeta'
import type { Company, DepartmentSummary, ToolStatus } from './types'
import { Label, Screen, styles } from './ui'

function DepartmentTile({ d }: { d: DepartmentSummary }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/company/${d.key}`)}
      style={({ pressed }) => [styles.card, { borderColor: c.line, backgroundColor: c.panel, gap: 6, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', flexShrink: 1 }}>{d.name}</Text>
        <Text style={{ color: c.muted, fontSize: 12, ...mono }}>{`${d.enabled} van ${d.total} aan`}</Text>
      </View>
      <Text style={{ color: c.muted }}>{d.mission}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {AGENT_STATUSES.filter((s) => d.status[s] > 0).map((s) => (
          <Text
            key={s}
            style={{ color: s === 'running' ? c.ok : s === 'needs_tool' ? c.warn : c.text, fontSize: 12, borderWidth: 1, borderColor: c.line, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 }}
          >
            {`${AGENT_STATUS[s]} · ${d.status[s]}`}
          </Text>
        ))}
      </View>
      {d.pending_approvals > 0 && <Text style={{ color: c.warn, fontSize: 12, fontWeight: '600' }}>{`Wacht op goedkeuring · ${d.pending_approvals}`}</Text>}
    </Pressable>
  )
}

export function CompanyScreen() {
  const { c } = useTheme()
  const [data, setData] = useState<Company | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api<Company>('/api/company'))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])
  // Reload on focus: counts change after switching an agent on the department screen.
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const toolColor: Record<ToolStatus, string> = { connected: c.ok, internal: c.signal, not_connected: c.muted }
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
        <Label>Kaart</Label>
        <Text style={{ color: c.text, fontSize: 28, fontWeight: '800' }}>Bedrijf</Text>
        {loading && !data && <Text style={{ color: c.muted }}>Laden…</Text>}
        {error && <Text style={{ color: c.danger }}>Kon het bedrijf niet laden. Trek omlaag om opnieuw te proberen.</Text>}
        {data && (
          <>
            <Label>Tools</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {data.tools.map((t) => (
                <View
                  key={t.key}
                  accessible
                  accessibilityLabel={`${t.name}: ${TOOL_STATUS[t.status]}`}
                  style={{ borderWidth: 1, borderColor: c.line, backgroundColor: c.panel, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6, gap: 2 }}
                >
                  <Text style={{ color: c.text, fontWeight: '600' }}>{t.name}</Text>
                  <Text style={{ color: toolColor[t.status], fontSize: 11 }}>{TOOL_STATUS[t.status]}</Text>
                </View>
              ))}
            </View>

            <View style={[styles.card, { borderColor: c.signal, backgroundColor: c.raised, gap: 4 }]}>
              <Text style={{ color: c.signal, fontSize: 18, fontWeight: '800' }}>Claude</Text>
              <Text style={{ color: c.text, ...mono }}>
                {`${data.claude.agents_total} agents · ${data.claude.agents_enabled} aan · ${data.claude.agents_running} draaien`}
              </Text>
              <Text style={{ color: c.muted, fontSize: 12 }}>Leest de tools en de kennisbank; jij beslist.</Text>
            </View>

            <Label>Afdelingen</Label>
            {data.departments.map((d) => (
              <DepartmentTile key={d.key} d={d} />
            ))}

            <Label>Kennisbank</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {KNOWLEDGE.map(([key, label]) => (
                <View
                  key={key}
                  accessible
                  accessibilityLabel={`${label}: ${data.knowledge[key] ?? 0}`}
                  style={{ flexBasis: '30%', flexGrow: 1, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel, borderRadius: 6, padding: 10, gap: 2 }}
                >
                  <Text style={{ color: c.muted, fontSize: 12 }}>{label}</Text>
                  <Text style={{ color: c.text, fontSize: 20, fontWeight: '700', ...mono }}>{data.knowledge[key] ?? 0}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
