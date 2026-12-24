import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { mono, useTheme } from '../lib/theme'
import { AGENT_STATUS, lockLabel, STATUS_TONE, statusColor, toolName } from './companyMeta'
import { stamp } from './format'
import { Markdown } from './Markdown'
import { PaperBanner } from './PaperBanner'
import type { AgentDetail } from './types'
import { Card, Label, Notice, Reveal, Row, ScreenScroll, Section, Status, Title, Txt } from './ui'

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
              <Markdown source={a.workflow} />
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
