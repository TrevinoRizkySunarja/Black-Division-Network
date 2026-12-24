import { router, useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { Switch, View } from 'react-native'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { hitSize, mono, radius, space, useTheme } from '../lib/theme'
import { AGENT_STATUS, lockLabel, STATUS_TONE, statusColor } from './companyMeta'
import { accentOf, ROLES } from './departments'
import { PaperBanner } from './PaperBanner'
import type { AgentSummary, DepartmentDetail } from './types'
import { Button, Card, Label, Notice, Reveal, ScreenScroll, Section, Status, styles, Tap, Title, Txt } from './ui'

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

/** One link of the team: a numbered lamp on a line that runs on to the next role, with that agent beside it. */
function TeamLink({ index, last, accent, children }: { index: number; last: boolean; accent: string; children: ReactNode }) {
  const { c } = useTheme()
  const role = ROLES[index]
  return (
    <View testID="team-link" style={{ flexDirection: 'row', gap: space.md }}>
      <View style={{ width: LAMP, alignItems: 'center' }}>
        <View style={{ width: LAMP, height: LAMP, borderRadius: radius.pill, borderWidth: 2, borderColor: accent, backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center' }}>
          <Txt kind="small" aria-hidden maxFontSizeMultiplier={1.2} style={{ ...mono, fontWeight: '700' }}>{index + 1}</Txt>
        </View>
        {/* Runs through the gap under this card, so the five read as one chain. */}
        {!last && <View testID="team-line" style={{ width: 2, flex: 1, marginBottom: -space.md, backgroundColor: accent, opacity: 0.6 }} />}
      </View>
      <View style={{ flex: 1, gap: space.xs }}>
        <View style={{ minHeight: LAMP, justifyContent: 'center' }}>
          <Txt kind="small" tone="muted">{`Stap ${index + 1}: ${role.does}`}</Txt>
        </View>
        {children}
      </View>
    </View>
  )
}
const LAMP = 28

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

  const { c } = useTheme()
  const manage = can('manage-agents')
  const trading = departmentKey === 'trading'
  const accent = accentOf({ key: departmentKey, accent: data?.department.accent }, c.signal)
  const agents = data?.agents ?? []
  const team = ROLES.flatMap((role, index) => agents.filter((a) => a.role === role.key).map((agent) => ({ agent, index })))
  const specialists = agents.filter((a) => !team.some((link) => link.agent.key === a.key))
  const card = (a: AgentSummary) => <AgentCard agent={a} manage={manage} busy={busy === a.key} onToggle={toggle} />
  return (
    <ScreenScroll
      top={trading ? <PaperBanner /> : null}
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
          {trading && <Button title="Naar het strategielab" variant="ghost" onPress={() => router.push('/lab')} />}
          {!trading && can('run-teams') && (
            <Button title="Nieuwe opdracht" onPress={() => router.push({ pathname: '/runs/new', params: { department: departmentKey } })} />
          )}
          {team.length > 0 && <Section>Het team</Section>}
          {team.map(({ agent, index }, i) => (
            <Reveal key={agent.key} index={i}>
              <TeamLink index={index} last={i === team.length - 1} accent={accent}>
                {card(agent)}
              </TeamLink>
            </Reveal>
          ))}
          {team.length > 0 && specialists.length > 0 && <Section>Specialisten</Section>}
          {specialists.map((a, i) => (
            <Reveal key={a.key} index={team.length + i}>
              {card(a)}
            </Reveal>
          ))}
        </>
      )}
    </ScreenScroll>
  )
}
