import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { api } from '../lib/api'
import { mono, radius, space, useTheme } from '../lib/theme'
import { CompanyMap } from './CompanyMap'
import { AGENT_STATUS, AGENT_STATUSES, KNOWLEDGE, STATUS_TONE, TOOL_STATUS, statusColor } from './companyMeta'
import { accentOf } from './departments'
import { isLocked, type Company, type DepartmentSummary, type LockedDepartment, type ToolStatus } from './types'
import { LockMark } from './LockMark'
import { Card, CardLink, Label, Notice, Reveal, ScreenScroll, Section, Status, styles, Title, type Tone, Txt } from './ui'

const TOOL_TONE: Record<ToolStatus, Tone> = { connected: 'ok', internal: 'soft', not_connected: 'muted' }

function DepartmentCard({ d }: { d: DepartmentSummary }) {
  const { c } = useTheme()
  const lamps = statusColor(c)
  return (
    <CardLink onPress={() => router.push(`/company/${d.key}`)} style={{ paddingLeft: space.lg + space.xs, overflow: 'hidden' }}>
      <View testID={`accent-${d.key}`} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: space.xs, backgroundColor: accentOf(d, c.lineStrong) }} />
      <View style={styles.split}>
        <Txt kind="heading" style={{ flexShrink: 1 }}>{d.name}</Txt>
        <Txt kind="small" tone="muted" style={mono}>{`${d.enabled} van ${d.total} aan`}</Txt>
      </View>
      <Txt tone="soft">{d.mission}</Txt>
      {d.for_sale === false && <Txt kind="small" tone="muted">Eigen lab, niet te koop</Txt>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.xs }}>
        {AGENT_STATUSES.filter((s) => d.status[s] > 0).map((s) => (
          <Status key={s} tone={STATUS_TONE[s]} dot={lamps[s]}>{`${AGENT_STATUS[s]} · ${d.status[s]}`}</Status>
        ))}
      </View>
      {d.pending_approvals > 0 && (
        <Txt kind="small" tone="warn" style={{ fontWeight: '600' }}>{`Wacht op goedkeuring · ${d.pending_approvals}`}</Txt>
      )}
    </CardLink>
  )
}

/** Not a button: there is nothing behind it for this person, only the way to get in. */
function LockedCard({ d }: { d: LockedDepartment }) {
  const { c } = useTheme()
  return (
    <Card>
      <View testID={`accent-${d.key}`} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: space.xs, backgroundColor: accentOf(d, c.lineStrong), opacity: 0.4 }} />
      <View style={[styles.split, { paddingLeft: space.xs }]}>
        <Txt kind="heading" tone="soft" style={{ flexShrink: 1 }}>{d.name}</Txt>
        <LockMark />
      </View>
      <Txt kind="small" tone="muted" style={{ paddingLeft: space.xs }}>Je hebt hier geen toegang. De eigenaar of de directie kan die geven.</Txt>
    </Card>
  )
}

export function CompanyScreen() {
  const { c } = useTheme()
  const [data, setData] = useState<Company | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y)
  })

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

  return (
    <ScreenScroll
      testID="company-scroll"
      onScroll={onScroll}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        void load()
      }}
    >
      <Label>Kaart</Label>
      <Title>Bedrijf</Title>
      {loading && !data && <Txt tone="muted">Laden…</Txt>}
      {error && <Notice>Kon het bedrijf niet laden. Trek omlaag om opnieuw te proberen.</Notice>}
      {data && (
        <>
          <Reveal>
            <CompanyMap departments={data.departments} claude={data.claude} scrollY={scrollY} />
          </Reveal>

          <Section>Afdelingen</Section>
          {data.departments.map((d, i) => (
            <Reveal key={d.key} index={i + 1}>
              {isLocked(d) ? <LockedCard d={d} /> : <DepartmentCard d={d} />}
            </Reveal>
          ))}

          <Section>Kern</Section>
          <Card edge="signalLine">
            <Txt kind="heading">Claude</Txt>
            <Txt style={mono}>{`${data.claude.agents_total} agents · ${data.claude.agents_enabled} aan · ${data.claude.agents_running} draaien`}</Txt>
            <Txt kind="small" tone="muted">Leest de tools en de kennisbank; jij beslist.</Txt>
          </Card>

          <Section>Tools</Section>
          <View style={[styles.wrap, { gap: space.sm }]}>
            {data.tools.map((t) => (
              <View
                key={t.key}
                accessible
                accessibilityLabel={`${t.name}: ${TOOL_STATUS[t.status]}`}
                style={{ flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel, borderRadius: radius.control, paddingHorizontal: space.md, paddingVertical: space.sm, gap: 2 }}
              >
                <Txt style={{ fontWeight: '600' }}>{t.name}</Txt>
                <Status tone={TOOL_TONE[t.status]}>{TOOL_STATUS[t.status]}</Status>
              </View>
            ))}
          </View>

          <Section>Kennisbank</Section>
          <View style={[styles.wrap, { gap: space.sm }]}>
            {KNOWLEDGE.map(([key, label]) => (
              <View
                key={key}
                accessible
                accessibilityLabel={`${label}: ${data.knowledge[key] ?? 0}`}
                style={{ flexBasis: '30%', flexGrow: 1, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel, borderRadius: radius.control, padding: space.md, gap: 2 }}
              >
                <Txt kind="small" tone="muted">{label}</Txt>
                <Txt kind="num">{data.knowledge[key] ?? 0}</Txt>
              </View>
            ))}
          </View>
        </>
      )}
    </ScreenScroll>
  )
}
