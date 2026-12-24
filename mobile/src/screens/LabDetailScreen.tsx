import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { CandleChart, EquityChart } from './LabCharts'
import { evidence, sideOf, TIMEFRAME, VERDICTS } from './labMeta'
import { PaperBanner } from './PaperBanner'
import type { LabResult } from './types'
import { Card, Label, Notice, ScreenScroll, Section, Title, Txt } from './ui'

export function LabDetailScreen({ id }: { id: string }) {
  const [r, setResult] = useState<LabResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setResult(await api<LabResult>(`/api/trading/lab/${encodeURIComponent(id)}`))
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? 'Deze test staat niet meer in het lab.' : 'Kon de test niet laden. Trek omlaag om opnieuw te proberen.')
    } finally {
      setRefreshing(false)
    }
  }, [id])
  useEffect(() => {
    void load()
  }, [load])

  const verdict = r && VERDICTS[r.verdict]
  return (
    <ScreenScroll
      top={<PaperBanner />}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        void load()
      }}
    >
      <Label>Strategielab</Label>
      {!r && !error && <Txt tone="muted">Laden…</Txt>}
      {error && <Notice>{error}</Notice>}
      {r && verdict && (
        <>
          <Title>{verdict.label}</Title>
          <Txt>{r.why}</Txt>
          <Txt kind="small" tone="muted">{verdict.means}</Txt>
          <Card>
            <Txt kind="heading">{r.name}</Txt>
            <Txt tone="soft">{r.rule}</Txt>
            <Txt kind="small" tone="muted">{`${r.pair}, candles van ${TIMEFRAME[r.timeframe]}, ${sideOf(r.side)}`}</Txt>
            <Txt kind="small" tone="muted">{`Instellingen: ${Object.entries(r.params ?? {}).map(([k, v]) => `${k} ${String(v).replace('.', ',')}`).join(', ') || 'geen'}`}</Txt>
          </Card>

          <Section>Tegen kopen en vasthouden</Section>
          <EquityChart result={r} />

          <Section>Koers en trades</Section>
          <CandleChart result={r} />

          <Section>Het bewijs</Section>
          {evidence(r).map((e) => (
            <Card key={e.title}>
              <Txt style={{ fontWeight: '600' }}>{e.title}</Txt>
              <Txt tone="soft">{e.text}</Txt>
            </Card>
          ))}
        </>
      )}
    </ScreenScroll>
  )
}
