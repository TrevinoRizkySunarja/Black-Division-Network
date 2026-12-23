import { router, useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Switch, Text, View } from 'react-native'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { mono, useTheme } from '../lib/theme'
import { AGENT_STATUS, lockLabel } from './companyMeta'
import type { AgentSummary, DepartmentDetail } from './types'
import { Label, Screen, styles } from './ui'

type Props = { agent: AgentSummary; manage: boolean; busy: boolean; onToggle: (a: AgentSummary, next: boolean) => void }

function AgentCard({ agent, manage, busy, onToggle }: Props) {
  const { c } = useTheme()
  const statusColor = agent.status === 'running' ? c.ok : agent.status === 'needs_tool' ? c.warn : c.text
  return (
    <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel, opacity: agent.enabled ? 1 : 0.75 }]}>
      {/* The card body opens the agent; the switch below is its own control so screen readers reach both. */}
      <Pressable accessibilityRole="button" onPress={() => router.push(`/agent/${agent.key}`)} style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', flexShrink: 1 }}>{agent.name}</Text>
          <Text style={{ color: statusColor, fontSize: 12 }}>{AGENT_STATUS[agent.status]}</Text>
        </View>
        <Text style={{ color: c.text }}>{agent.job}</Text>
        <Text style={{ color: c.muted, fontSize: 12 }}>{`Wanneer: ${agent.trigger}`}</Text>
        {agent.needs_approval && <Text style={{ color: c.warn, fontSize: 12 }}>Goedkeuring nodig</Text>}
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 44 }}>
        <Text style={{ color: agent.enabled ? c.ok : c.muted, fontSize: 12, ...mono }}>{agent.enabled ? 'aan' : 'uit'}</Text>
        {agent.locked && <Text style={{ color: c.muted, fontSize: 12, flex: 1, textAlign: manage ? 'right' : 'left' }}>{lockLabel(agent.locked_reason)}</Text>}
        {manage && (
          <Switch
            accessibilityLabel={`${agent.name} aan/uit`}
            value={agent.enabled}
            disabled={agent.locked || busy}
            onValueChange={agent.locked ? undefined : (next) => onToggle(agent, next)}
            trackColor={{ true: c.signal, false: c.line }}
            thumbColor={c.text}
          />
        )}
      </View>
    </View>
  )
}

export function DepartmentScreen({ departmentKey }: { departmentKey: string }) {
  const { c } = useTheme()
  const { can } = useAuth()
  const [data, setData] = useState<DepartmentDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const inFlight = useRef(false) // guards double taps before React re-renders

  const load = useCallback(async () => {
    try {
      setData(await api<DepartmentDetail>(`/api/departments/${encodeURIComponent(departmentKey)}`))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [departmentKey])
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  async function toggle(agent: AgentSummary, next: boolean) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(agent.key)
    try {
      await api(`/api/agents/${encodeURIComponent(agent.key)}`, { method: 'PATCH', json: { enabled: next } })
      setData((prev) => prev && { ...prev, agents: prev.agents.map((a) => (a.key === agent.key ? { ...a, enabled: next } : a)) })
      setNotice(null)
    } catch {
      setNotice(`${agent.name} omzetten lukte niet. Probeer het opnieuw.`)
    } finally {
      inFlight.current = false
      setBusy(null)
    }
  }

  const manage = can('manage-agents')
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
        <Label>Afdeling</Label>
        {loading && !data && <Text style={{ color: c.muted }}>Laden…</Text>}
        {error && <Text style={{ color: c.danger }}>Kon de afdeling niet laden. Trek omlaag om opnieuw te proberen.</Text>}
        {data && (
          <>
            <Text style={{ color: c.text, fontSize: 28, fontWeight: '800' }}>{data.department.name}</Text>
            <Text style={{ color: c.muted }}>{data.department.mission}</Text>
            {notice && <Text style={{ color: c.danger }}>{notice}</Text>}
            {!manage && <Text style={{ color: c.muted, fontSize: 12 }}>Alleen lezen: je rol mag agents niet aan- of uitzetten.</Text>}
            {data.agents.map((a) => (
              <AgentCard key={a.key} agent={a} manage={manage} busy={busy === a.key} onToggle={toggle} />
            ))}
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
