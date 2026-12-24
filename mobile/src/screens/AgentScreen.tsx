import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { api } from '../lib/api'
import { mono, space, useTheme } from '../lib/theme'
import { AGENT_STATUS, lockLabel, STATUS_TONE, statusColor, toolName } from './companyMeta'
import { stamp } from './format'
import { PaperBanner } from './PaperBanner'
import type { AgentDetail } from './types'
import { Card, Label, Notice, Reveal, Row, ScreenScroll, Section, Status, Title, Txt } from './ui'

const inline = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`(.+?)`/g, '$1')

/** Just enough markdown for the 7-section workflows: headings, bullet and numbered lists, paragraphs. */
function Workflow({ source }: { source: string }) {
  return (
    <View style={{ gap: space.sm }}>
      {source.split('\n').map((raw, i) => {
        const line = raw.trim()
        if (!line) return null
        const heading = /^#{1,6}\s+(.*)$/.exec(line)
        if (heading) {
          return (
            <Txt key={i} kind="heading" accessibilityRole="header" style={{ marginTop: i === 0 ? 0 : space.md }}>
              {inline(heading[1])}
            </Txt>
          )
        }
        const bullet = /^[-*]\s+(.*)$/.exec(line)
        if (bullet) return <Txt key={i} tone="soft" style={{ paddingLeft: space.sm }}>{`▸ ${inline(bullet[1])}`}</Txt>
        const numbered = /^(\d+)[.)]\s+(.*)$/.exec(line)
        if (numbered) return <Txt key={i} tone="soft" style={{ paddingLeft: space.sm }}>{`${numbered[1]}. ${inline(numbered[2])}`}</Txt>
        return <Txt key={i} tone="soft">{inline(line)}</Txt>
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
    <ScreenScroll
      top={agentKey.startsWith('trading.') ? <PaperBanner /> : null}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        void load()
      }}
    >
      <Label>Agent</Label>
      {loading && !data && <Txt tone="muted">Laden…</Txt>}
      {error && <Notice>Kon de agent niet laden. Trek omlaag om opnieuw te proberen.</Notice>}
      {a && data && (
        <>
          <Title>{a.name}</Title>
          <Txt tone="soft">{a.job}</Txt>
          <Reveal>
            <Card>
              <Status tone={STATUS_TONE[a.status]} dot={statusColor(c)[a.status]}>{`Status: ${AGENT_STATUS[a.status]} · ${a.enabled ? 'aan' : 'uit'}`}</Status>
              <Txt tone="soft">{`Wanneer: ${a.trigger}`}</Txt>
              <Txt tone="soft">{`Leest: ${a.tools.length ? a.tools.map(toolName).join(', ') : 'geen tools'}`}</Txt>
              <Txt tone={a.needs_approval ? 'warn' : 'soft'}>{a.needs_approval ? 'Goedkeuring nodig' : 'Geen goedkeuring nodig'}</Txt>
              {a.locked && <Txt tone="muted">{lockLabel(a.locked_reason)}</Txt>}
            </Card>
          </Reveal>

          <Section>Workflow</Section>
          {a.workflow_edited_at && <Txt kind="small" tone="muted">{`Aangepast op ${stamp(a.workflow_edited_at)}`}</Txt>}
          <Reveal index={1}>
            <Card>
              <Workflow source={a.workflow} />
            </Card>
          </Reveal>

          <Section>Laatste gebeurtenissen</Section>
          {data.events.length === 0 && <Txt tone="muted">Nog geen gebeurtenissen.</Txt>}
          {data.events.map((e) => (
            <Row key={e.id}>
              <Txt kind="small" tone="muted" style={mono}>{`${stamp(e.created_at)} · ${e.type}`}</Txt>
              <Txt>{e.summary}</Txt>
            </Row>
          ))}
        </>
      )}
    </ScreenScroll>
  )
}
