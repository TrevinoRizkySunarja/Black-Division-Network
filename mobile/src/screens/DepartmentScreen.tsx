import { router, useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { Switch, View } from 'react-native'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { hitSize, mono, space, useTheme } from '../lib/theme'
import { AGENT_STATUS, lockLabel, STATUS_TONE, statusColor } from './companyMeta'
import { PaperBanner } from './PaperBanner'
import type { AgentSummary, DepartmentDetail } from './types'
import { Card, Label, Notice, Reveal, ScreenScroll, Status, styles, Tap, Title, Txt } from './ui'

type Props = { agent: AgentSummary; manage: boolean; busy: boolean; onToggle: (a: AgentSummary, next: boolean) => void }

function AgentCard({ agent, manage, busy, onToggle }: Props) {
  const { c, mode } = useTheme()
  // Android keeps an explicit track colour on a disabled switch, so a locked one gets its own greys.
  const track = agent.locked ? { true: c.lineStrong, false: c.line } : { true: c.signal, false: c.lineStrong }
  const thumb = agent.locked ? c.faint : agent.enabled ? (mode === 'dark' ? c.text : c.onSignal) : c.muted
  return (
    <Card>
      {/* The card body opens the agent; the switch below is its own control so screen readers reach both. */}
      <Tap onPress={() => router.push(`/agent/${agent.key}`)} style={{ gap: space.sm }}>
        <View style={styles.split}>
          <Txt kind="heading" style={{ flexShrink: 1 }}>{agent.name}</Txt>
          <Status tone={STATUS_TONE[agent.status]} dot={statusColor(c)[agent.status]}>{AGENT_STATUS[agent.status]}</Status>
        </View>
        <Txt tone="soft">{agent.job}</Txt>
        <Txt kind="small" tone="muted">{`Wanneer: ${agent.trigger}`}</Txt>
        {agent.needs_approval && <Txt kind="small" tone="warn">Goedkeuring nodig</Txt>}
      </Tap>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: hitSize, borderTopWidth: 1, borderColor: c.line, paddingTop: space.sm }}>
        <Txt kind="small" tone={agent.enabled ? 'ok' : 'muted'} style={mono}>{agent.enabled ? 'aan' : 'uit'}</Txt>
        <View style={{ flex: 1, alignItems: manage ? 'flex-end' : 'flex-start' }}>
          {agent.locked && <Txt kind="small" tone="muted">{lockLabel(agent.locked_reason)}</Txt>}
        </View>
        {manage && (
          <Switch
            accessibilityLabel={`${agent.name} aan/uit`}
            accessibilityHint={agent.locked ? lockLabel(agent.locked_reason) : undefined}
            value={agent.enabled}
            disabled={agent.locked || busy}
            onValueChange={agent.locked ? undefined : (next) => onToggle(agent, next)}
            trackColor={track}
            thumbColor={thumb}
          />
        )}
      </View>
    </Card>
  )
}

export function DepartmentScreen({ departmentKey }: { departmentKey: string }) {
  const { can } = useAuth()
  const [data, setData] = useState<DepartmentDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const inFlight = useRef(false) // guards double taps before React re-renders

  const fetchDepartment = useCallback(() => api<DepartmentDetail>(`/api/departments/${encodeURIComponent(departmentKey)}`), [departmentKey])
  const load = useCallback(async () => {
    try {
      setData(await fetchDepartment())
      setError(false)
      setNotice(null)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [fetchDepartment])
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
      // A time-out does not say whether the server applied the change, so ask for the real state.
      try {
        const actual = await fetchDepartment()
        setData(actual)
        const applied = actual.agents.find((a) => a.key === agent.key)?.enabled === next
        setNotice(applied ? null : `${agent.name} omzetten lukte niet. Probeer het opnieuw.`)
      } catch {
        setNotice(`Onbekend of ${agent.name} is omgezet. Trek omlaag om de stand op te halen.`)
      }
    } finally {
      inFlight.current = false
      setBusy(null)
    }
  }

  const manage = can('manage-agents')
  return (
    <ScreenScroll
      top={departmentKey === 'trading' ? <PaperBanner /> : null}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        void load()
      }}
    >
      <Label>Afdeling</Label>
      {loading && !data && <Txt tone="muted">Laden…</Txt>}
      {error && <Notice>Kon de afdeling niet laden. Trek omlaag om opnieuw te proberen.</Notice>}
      {data && (
        <>
          <Title>{data.department.name}</Title>
          <Txt tone="soft">{data.department.mission}</Txt>
          {notice && <Notice>{notice}</Notice>}
          {!manage && <Txt kind="small" tone="muted">Alleen lezen: je rol mag agents niet aan- of uitzetten.</Txt>}
          {data.agents.map((a, i) => (
            <Reveal key={a.key} index={i}>
              <AgentCard agent={a} manage={manage} busy={busy === a.key} onToggle={toggle} />
            </Reveal>
          ))}
        </>
      )}
    </ScreenScroll>
  )
}
