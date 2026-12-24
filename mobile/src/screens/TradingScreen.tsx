import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import Svg, { Polyline } from 'react-native-svg'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { mono, radius, space, useTheme } from '../lib/theme'
import { amount, clock, euro, pct, since, stamp } from './format'
import { PaperBanner } from './PaperBanner'
import type { ClosedPosition, OpenPosition, Trading } from './types'
import { Button, Card, Label, Notice, Row, ScreenScroll, Section, Status, styles, Tile, Title, type Tone, Txt } from './ui'

let REFRESH_MS = 30_000
/** Tests shorten the refresh interval; the app keeps 30 s. */
export function setTradingRefresh(ms: number) {
  REFRESH_MS = ms
}

const tone = (value: string): Tone => (Number(value) > 0 ? 'ok' : Number(value) < 0 ? 'danger' : 'text')

function EquityCurve({ points }: { points: Trading['equity_curve'] }) {
  const { c } = useTheme()
  const values = points.map((p) => Number(p.equity)).filter(Number.isFinite)
  if (values.length < 2) return <Txt tone="muted">Nog te weinig punten voor een equity-curve.</Txt>
  const first = values[0]
  const last = values[values.length - 1]
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  const W = 100
  const H = 40
  const line = values.map((v, i) => `${((i / (values.length - 1)) * W).toFixed(2)},${(H - 2 - ((v - min) / span) * (H - 4)).toFixed(2)}`).join(' ')
  return (
    <Card>
      <View accessible accessibilityLabel={`Equity-curve: ${euro(first)} naar ${euro(last)}`} style={{ gap: space.sm }}>
        <Svg width="100%" height={96} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <Polyline points={line} fill="none" stroke={last >= first ? c.ok : c.danger} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </Svg>
        <Txt kind="small" tone="muted">Equity, laatste 7 dagen sinds de reset</Txt>
      </View>
    </Card>
  )
}

function Meter({ text, used, limit }: { text: string; used: number; limit: number }) {
  const { c } = useTheme()
  const share = limit > 0 ? Math.min(1, Math.max(0, used / limit)) : 0
  const color = share >= 1 ? c.danger : share >= 0.66 ? c.warn : c.ok
  return (
    <View style={{ gap: space.sm }}>
      <Txt style={mono}>{text}</Txt>
      <View style={{ height: 6, borderRadius: radius.xs, backgroundColor: c.lineStrong, overflow: 'hidden' }}>
        <View style={{ width: `${share * 100}%`, height: 6, backgroundColor: color }} />
      </View>
    </View>
  )
}

const sideLabel = (side: string) => (side === 'short' ? 'short (gesimuleerd)' : side)

/** Pair, side and agent on the left, the money on the right (null: there is no current amount). */
function PositionHead({ p, agent, label, value }: { p: OpenPosition | ClosedPosition; agent: string; label: string; value: string | null }) {
  const shown = value === null ? 'niet actueel' : euro(value)
  return (
    <View style={styles.split}>
      <Txt style={{ fontWeight: '600', flexShrink: 1 }}>{`${p.pair} · ${sideLabel(p.side)} · ${agent}`}</Txt>
      <View accessible accessibilityLabel={`${label}: ${shown}`}>
        <Txt tone={value === null ? 'muted' : tone(value)} style={{ ...mono, fontWeight: '600' }}>{shown}</Txt>
      </View>
    </View>
  )
}

function OpenCard({ p, agent, stale }: { p: OpenPosition; agent: string; stale: boolean }) {
  // Without a live price the mark is an old quote or the entry price, so there is no price or open result to show.
  const mark = stale ? '' : ` · koers ${euro(p.mark_price)}`
  const target = p.target_price ? ` · doel ${euro(p.target_price)}` : ''
  return (
    <Card>
      <PositionHead p={p} agent={agent} label="Ongerealiseerd" value={stale ? null : p.unrealised_pnl} />
      <Txt kind="small" tone="muted" style={mono}>
        {`Grootte ${amount(p.size)} · instap ${euro(p.entry_price)} · stop ${euro(p.stop_price)}${mark}${target}`}
      </Txt>
      <Txt tone="soft">{p.open_reason}</Txt>
      <Txt kind="small" tone="muted">{`Geopend ${stamp(p.opened_at)} · kosten ${euro(p.fees)}`}</Txt>
    </Card>
  )
}

function ClosedRow({ p, agent }: { p: ClosedPosition; agent: string }) {
  return (
    <Row>
      <PositionHead p={p} agent={agent} label="Resultaat na kosten" value={p.pnl} />
      <Txt kind="small" tone="muted" style={mono}>{`Instap ${euro(p.entry_price)} → uit ${euro(p.exit_price)} · kosten ${euro(p.fees)}`}</Txt>
      <Txt tone="soft">{`Open: ${p.open_reason}`}</Txt>
      <Txt tone="soft">{`Dicht: ${p.close_reason}`}</Txt>
      <Txt kind="small" tone="muted">{`Gesloten ${stamp(p.closed_at)}`}</Txt>
    </Row>
  )
}

export function TradingScreen() {
  const { can } = useAuth()
  const [data, setData] = useState<Trading | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api<Trading>('/api/trading'))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])
  // The engine ticks every minute; refresh every 30 s while this screen has focus.
  useFocusEffect(
    useCallback(() => {
      void load()
      const timer = setInterval(() => void load(), REFRESH_MS)
      return () => clearInterval(timer)
    }, [load]),
  )

  const names = Object.fromEntries((data?.agents ?? []).map((a) => [a.key.split('.').pop() ?? a.key, a.name]))
  const agentName = (slug: string) => names[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1)
  const stale = data?.marks_stale === true
  const current = (label: string) => (stale ? `${label} (niet actueel)` : label)
  const toneNow = (value: string): Tone => (stale ? 'muted' : tone(value))
  const halted = data?.account.halted_until && new Date(data.account.halted_until).getTime() > Date.now() ? data.account.halted_until : null

  return (
    <ScreenScroll
      top={<PaperBanner />}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        void load()
      }}
    >
      <Label>BTC en ETH in euro</Label>
      <Title>Trading</Title>
      <Button title="Strategielab" accessibilityHint="Toont welke regels op oude koersen hadden gewerkt" variant="ghost" onPress={() => router.push('/lab')} />
      {loading && !data && <Txt tone="muted">Laden…</Txt>}
      {error && <Notice>Kon de trading desk niet laden. Trek omlaag om opnieuw te proberen.</Notice>}
      {data && (
        <>
          {halted && <Notice tone="warn">{`Risk heeft nieuwe trades gestopt tot ${stamp(halted)}.`}</Notice>}
          {stale && <Notice tone="warn">{`Geen actuele koers${data.marks_at ? ` sinds ${since(data.marks_at)}` : ''}`}</Notice>}
          <View style={styles.wrap}>
            <Tile label={current('Equity')} value={euro(data.account.equity)} tone={stale ? 'muted' : 'text'} note={`Start ${euro(data.account.starting_equity)}`} />
            <Tile label="Cash" value={euro(data.account.cash)} />
            <Tile label={current('Resultaat vandaag')} value={euro(data.account.pnl_today)} tone={toneNow(data.account.pnl_today)} />
            <Tile label={current('Resultaat sinds reset')} value={euro(data.account.pnl_total)} tone={toneNow(data.account.pnl_total)} />
          </View>
          <EquityCurve points={data.equity_curve} />

          <Section>Risk</Section>
          <Card style={{ gap: space.lg }}>
            {data.risk ? (
              <>
                {/* A day in profit has no loss to show: clamp at 0 instead of printing a negative loss. */}
                <Meter text={`Dagverlies ${pct(Math.max(0, data.risk.daily_loss_used))} van ${pct(data.risk.daily_loss_limit)}`} used={data.risk.daily_loss_used} limit={data.risk.daily_loss_limit} />
                <Meter text={`Blootstelling ${pct(data.risk.exposure)} van ${pct(data.risk.exposure_cap)}`} used={data.risk.exposure} limit={data.risk.exposure_cap} />
              </>
            ) : (
              <Txt tone="muted">Nog geen risicogegevens: de engine heeft nog geen snapshot gestuurd.</Txt>
            )}
          </Card>

          <Section>Nieuws</Section>
          <Card edge={data.news?.state === 'loud' ? 'warn' : 'line'}>
            {data.news ? (
              <>
                <Status tone={data.news.state === 'loud' ? 'warn' : 'ok'}>
                  {`${data.news.state === 'loud' ? 'Luid' : 'Rustig'}${data.news.since ? ` sinds ${clock(data.news.since)}` : ''}`}
                </Status>
                {data.news.state === 'loud' && <Txt>Geen nieuwe entries zolang het nieuws luid is.</Txt>}
                {data.news.headlines.map((h, i) => (
                  <View key={`${h.url}-${i}`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.md }}>
                    <Txt kind="small" tone="muted" style={mono}>{clock(h.at)}</Txt>
                    <Txt tone="soft" style={{ flex: 1 }}>{h.title}</Txt>
                  </View>
                ))}
              </>
            ) : (
              <Txt tone="muted">Nog geen nieuwsstatus: de engine heeft nog geen snapshot gestuurd.</Txt>
            )}
          </Card>

          <Section>{`Open posities · ${data.positions_open.length}`}</Section>
          {data.positions_open.length === 0 && <Txt tone="muted">Geen open posities.</Txt>}
          {data.positions_open.map((p) => (
            <OpenCard key={p.id} p={p} agent={agentName(p.agent)} stale={stale} />
          ))}

          <Section>Handelslog</Section>
          {data.positions_closed.length === 0 && <Txt tone="muted">Nog geen gesloten trades.</Txt>}
          {data.positions_closed.map((p) => (
            <ClosedRow key={p.id} p={p} agent={agentName(p.agent)} />
          ))}

          <Section>Agents</Section>
          <Card>
            {data.agents.map((a) => (
              <View key={a.key} accessible accessibilityLabel={`${a.name}: ${a.enabled ? 'aan' : 'uit'}`} style={styles.split}>
                <Txt>{a.name}</Txt>
                <Txt tone={a.enabled ? 'ok' : 'muted'} style={mono}>{a.enabled ? 'aan' : 'uit'}</Txt>
              </View>
            ))}
            {can('manage-agents') && <Button title="Agents beheren" variant="ghost" onPress={() => router.push('/company/trading')} style={{ marginTop: space.sm }} />}
          </Card>
        </>
      )}
    </ScreenScroll>
  )
}
