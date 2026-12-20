import { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { api } from '../lib/api'
import { mono, useTheme } from '../lib/theme'
import { Label, Screen, styles } from './ui'

type Rate = number | null
type Stats = {
  generated_at: string
  today: { chats: number; answered: number; handed_off: number; contact_forms: number; pending_actions: number; pending_older_than_24h: number }
  rates: { auto_answer: Rate; approved_within_1h: Rate; handoffs_resolved: Rate }
}

function Tile({ label, value, note }: { label: string; value: number; note?: string }) {
  const { c } = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[styles.card, { flexBasis: '47%', flexGrow: 1, borderColor: c.line, backgroundColor: c.panel, gap: 4 }]}
    >
      <Text style={{ color: c.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: c.text, fontSize: 32, fontWeight: '800', ...mono }}>{value}</Text>
      {note ? <Text style={{ color: c.warn, fontSize: 12 }}>{note}</Text> : null}
    </View>
  )
}

const SIZE = 84
const STROKE = 8
const RADIUS = (SIZE - STROKE) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

function Ring({ label, rate }: { label: string; rate: Rate }) {
  const { c } = useTheme()
  const pct = rate === null ? null : Math.round(Math.min(1, Math.max(0, rate)) * 100)
  return (
    <View accessible accessibilityLabel={`${label}: ${pct === null ? 'geen gegevens' : `${pct}%`}`} style={{ alignItems: 'center', flex: 1, gap: 6 }}>
      <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={c.line} strokeWidth={STROKE} fill="none" />
          {pct !== null && pct > 0 && (
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              stroke={c.signal}
              strokeWidth={STROKE}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${CIRCUMFERENCE * (pct / 100)} ${CIRCUMFERENCE}`}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          )}
        </Svg>
        <Text style={{ color: c.text, fontSize: 18, fontWeight: '700', ...mono }}>{pct === null ? '—' : `${pct}%`}</Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 11, textAlign: 'center' }}>{label}</Text>
    </View>
  )
}

export function HubScreen() {
  const { c } = useTheme()
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setStats(await api<Stats>('/api/stats'))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const t = stats?.today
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
        <Label>Vandaag</Label>
        <Text style={{ color: c.text, fontSize: 28, fontWeight: '800' }}>Hub</Text>
        {loading && <Text style={{ color: c.muted }}>Laden…</Text>}
        {error && <Text style={{ color: c.danger }}>Kon de cijfers niet laden. Trek omlaag om opnieuw te proberen.</Text>}
        {t && stats && (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Tile label="Chats vandaag" value={t.chats} />
              <Tile label="Beantwoord" value={t.answered} />
              <Tile label="Doorgezet" value={t.handed_off} />
              <Tile label="Contactformulieren" value={t.contact_forms} />
              <Tile
                label="Wacht op goedkeuring"
                value={t.pending_actions}
                note={t.pending_older_than_24h > 0 ? `${t.pending_older_than_24h} ouder dan 24 uur` : undefined}
              />
            </View>
            <Label>Laatste 7 dagen</Label>
            <View style={[styles.card, { flexDirection: 'row', borderColor: c.line, backgroundColor: c.panel }]}>
              <Ring label="Automatisch beantwoord" rate={stats.rates.auto_answer} />
              <Ring label="Binnen 1 uur goedgekeurd" rate={stats.rates.approved_within_1h} />
              <Ring label="Doorzettingen opgelost" rate={stats.rates.handoffs_resolved} />
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
