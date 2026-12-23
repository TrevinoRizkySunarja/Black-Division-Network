import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import Svg, { Polyline } from 'react-native-svg'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { mono, useTheme } from '../lib/theme'
import { amount, clock, euro, pct, stamp } from './format'
import type { ClosedPosition, OpenPosition, Trading } from './types'
import { Button, Label, Screen, styles } from './ui'

/** Shown on every trading screen, whatever the API returns (anti-goal: no path that looks like real money or advice). */
export const DISCLAIMER = 'Papier, geen echt geld, geen advies'
const REFRESH_MS = 30_000

function PaperBanner() {
  const { c } = useTheme()
  return (
    <View style={{ borderWidth: 2, borderColor: c.danger, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 12, gap: 2 }}>
      <Text style={{ color: c.danger, fontWeight: '800', letterSpacing: 3, ...mono }}>PAPIER</Text>
      <Text style={{ color: c.text, fontSize: 13 }}>{DISCLAIMER}</Text>
    </View>
  )
}

const tone = (value: string, c: ReturnType<typeof useTheme>['c']) => (Number(value) > 0 ? c.ok : Number(value) < 0 ? c.danger : c.text)

function Tile({ label, value, color, note }: { label: string; value: string; color?: string; note?: string }) {
  const { c } = useTheme()
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={[styles.card, { flexBasis: '47%', flexGrow: 1, borderColor: c.line, backgroundColor: c.panel, gap: 4 }]}>
      <Text style={{ color: c.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: color ?? c.text, fontSize: 20, fontWeight: '800', ...mono }}>{value}</Text>
      {note ? <Text style={{ color: c.muted, fontSize: 11 }}>{note}</Text> : null}
    </View>
  )
}

function EquityCurve({ points }: { points: Trading['equity_curve'] }) {
  const { c } = useTheme()
  const values = points.map((p) => Number(p.equity)).filter(Number.isFinite)
  if (values.length < 2) return <Text style={{ color: c.muted }}>Nog te weinig punten voor een equity-curve.</Text>
  const first = values[0]
  const last = values[values.length - 1]
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  const W = 100
  const H = 40
  const line = values.map((v, i) => `${((i / (values.length - 1)) * W).toFixed(2)},${(H - 2 - ((v - min) / span) * (H - 4)).toFixed(2)}`).join(' ')
  return (
    <View accessible accessibilityLabel={`Equity-curve: ${euro(first)} naar ${euro(last)}`} style={[styles.card, { borderColor: c.line, backgroundColor: c.panel, gap: 6 }]}>
      <Svg width="100%" height={80} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <Polyline points={line} fill="none" stroke={last >= first ? c.ok : c.danger} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </Svg>
      <Text style={{ color: c.muted, fontSize: 11 }}>Equity, laatste 7 dagen sinds de reset</Text>
    </View>
  )
}

function Meter({ text, used, limit }: { text: string; used: number; limit: number }) {
  const { c } = useTheme()
  const share = limit > 0 ? Math.min(1, Math.max(0, used / limit)) : 0
  const color = share >= 1 ? c.danger : share >= 0.66 ? c.warn : c.ok
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.text, ...mono }}>{text}</Text>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, overflow: 'hidden' }}>
        <View style={{ width: `${share * 100}%`, height: 8, backgroundColor: color }} />
      </View>
    </View>
  )
}

const sideLabel = (side: string) => (side === 'short' ? 'short (gesimuleerd)' : side)

function OpenCard({ p, agent }: { p: OpenPosition; agent: string }) {
  const { c } = useTheme()
  const target = p.target_price ? ` · doel ${euro(p.target_price)}` : ''
  return (
    <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel, gap: 6 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ color: c.text, fontWeight: '700', flexShrink: 1 }}>{`${p.pair} · ${sideLabel(p.side)} · ${agent}`}</Text>
        <View accessible accessibilityLabel={`Ongerealiseerd: ${euro(p.unrealised_pnl)}`}>
          <Text style={{ color: tone(p.unrealised_pnl, c), fontWeight: '700', ...mono }}>{euro(p.unrealised_pnl)}</Text>
        </View>
      </View>
      <Text style={{ color: c.muted, fontSize: 12, ...mono }}>
        {`Grootte ${amount(p.size)} · instap ${euro(p.entry_price)} · stop ${euro(p.stop_price)} · koers ${euro(p.mark_price)}${target}`}
      </Text>
      <Text style={{ color: c.text }}>{p.open_reason}</Text>
      <Text style={{ color: c.muted, fontSize: 11 }}>{`Geopend ${stamp(p.opened_at)} · kosten ${euro(p.fees)}`}</Text>
    </View>
  )
}

function ClosedCard({ p, agent }: { p: ClosedPosition; agent: string }) {
  const { c } = useTheme()
  return (
    <View style={{ borderBottomWidth: 1, borderColor: c.line, paddingVertical: 10, gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ color: c.text, fontWeight: '700', flexShrink: 1 }}>{`${p.pair} · ${sideLabel(p.side)} · ${agent}`}</Text>
        <View accessible accessibilityLabel={`Resultaat na kosten: ${euro(p.pnl)}`}>
          <Text style={{ color: tone(p.pnl, c), fontWeight: '700', ...mono }}>{euro(p.pnl)}</Text>
        </View>
      </View>
      <Text style={{ color: c.muted, fontSize: 12, ...mono }}>{`Instap ${euro(p.entry_price)} → uit ${euro(p.exit_price)} · kosten ${euro(p.fees)}`}</Text>
      <Text style={{ color: c.text }}>{`Open: ${p.open_reason}`}</Text>
      <Text style={{ color: c.text }}>{`Dicht: ${p.close_reason}`}</Text>
      <Text style={{ color: c.muted, fontSize: 11 }}>{`Gesloten ${stamp(p.closed_at)}`}</Text>
    </View>
  )
}

export function TradingScreen() {
  const { c } = useTheme()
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
  const halted = data?.account.halted_until && new Date(data.account.halted_until).getTime() > Date.now() ? data.account.halted_until : null

  return (
    <Screen>
      <PaperBanner />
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
        <Label>BTC en ETH in euro</Label>
        <Text style={{ color: c.text, fontSize: 28, fontWeight: '800' }}>Trading</Text>
        {loading && !data && <Text style={{ color: c.muted }}>Laden…</Text>}
        {error && <Text style={{ color: c.danger }}>Kon de trading desk niet laden. Trek omlaag om opnieuw te proberen.</Text>}
        {data && (
          <>
            {halted && <Text style={{ color: c.warn, fontWeight: '600' }}>{`Risk heeft nieuwe trades gestopt tot ${stamp(halted)}.`}</Text>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Tile label="Equity" value={euro(data.account.equity)} note={`Start ${euro(data.account.starting_equity)}`} />
              <Tile label="Cash" value={euro(data.account.cash)} />
              <Tile label="Resultaat vandaag" value={euro(data.account.pnl_today)} color={tone(data.account.pnl_today, c)} />
              <Tile label="Resultaat sinds reset" value={euro(data.account.pnl_total)} color={tone(data.account.pnl_total, c)} />
            </View>
            <EquityCurve points={data.equity_curve} />

            <Label>Risk</Label>
            <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}>
              {data.risk ? (
                <>
                  {/* A day in profit has no loss to show: clamp at 0 instead of printing a negative loss. */}
                  <Meter text={`Dagverlies ${pct(Math.max(0, data.risk.daily_loss_used))} van ${pct(data.risk.daily_loss_limit)}`} used={data.risk.daily_loss_used} limit={data.risk.daily_loss_limit} />
                  <Meter text={`Blootstelling ${pct(data.risk.exposure)} van ${pct(data.risk.exposure_cap)}`} used={data.risk.exposure} limit={data.risk.exposure_cap} />
                </>
              ) : (
                <Text style={{ color: c.muted }}>Nog geen risicogegevens: de engine heeft nog geen snapshot gestuurd.</Text>
              )}
            </View>

            <Label>Nieuws</Label>
            <View style={[styles.card, { borderColor: data.news?.state === 'loud' ? c.warn : c.line, backgroundColor: c.panel, gap: 6 }]}>
              {data.news ? (
                <>
                  <Text style={{ color: data.news.state === 'loud' ? c.warn : c.ok, fontWeight: '700' }}>
                    {`${data.news.state === 'loud' ? 'Luid' : 'Rustig'}${data.news.since ? ` sinds ${clock(data.news.since)}` : ''}`}
                  </Text>
                  {data.news.state === 'loud' && <Text style={{ color: c.text }}>Geen nieuwe entries zolang het nieuws luid is.</Text>}
                  {data.news.headlines.map((h, i) => (
                    <Text key={`${h.url}-${i}`} style={{ color: c.muted }}>
                      <Text style={{ ...mono, fontSize: 12 }}>{`${clock(h.at)}  `}</Text>
                      <Text style={{ color: c.text }}>{h.title}</Text>
                    </Text>
                  ))}
                </>
              ) : (
                <Text style={{ color: c.muted }}>Nog geen nieuwsstatus: de engine heeft nog geen snapshot gestuurd.</Text>
              )}
            </View>

            <Label>{`Open posities · ${data.positions_open.length}`}</Label>
            {data.positions_open.length === 0 && <Text style={{ color: c.muted }}>Geen open posities.</Text>}
            {data.positions_open.map((p) => (
              <OpenCard key={p.id} p={p} agent={agentName(p.agent)} />
            ))}

            <Label>Handelslog</Label>
            {data.positions_closed.length === 0 && <Text style={{ color: c.muted }}>Nog geen gesloten trades.</Text>}
            {data.positions_closed.map((p) => (
              <ClosedCard key={p.id} p={p} agent={agentName(p.agent)} />
            ))}

            <Label>Agents</Label>
            <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}>
              {data.agents.map((a) => (
                <View key={a.key} accessible accessibilityLabel={`${a.name}: ${a.enabled ? 'aan' : 'uit'}`} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: c.text }}>{a.name}</Text>
                  <Text style={{ color: a.enabled ? c.ok : c.muted, ...mono }}>{a.enabled ? 'aan' : 'uit'}</Text>
                </View>
              ))}
              {can('manage-agents') && <Button title="Agents beheren" variant="ghost" onPress={() => router.push('/company/trading')} />}
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
