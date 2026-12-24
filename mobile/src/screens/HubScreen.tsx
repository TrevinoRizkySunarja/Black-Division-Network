import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { api } from '../lib/api'
import { space, useTheme } from '../lib/theme'
import { Card, Label, Notice, ScreenScroll, Section, styles, Tile, Title, Txt } from './ui'

type Rate = number | null
type Stats = {
  generated_at: string
  today: { chats: number; answered: number; handed_off: number; contact_forms: number; pending_actions: number; pending_older_than_24h: number }
  rates: { auto_answer: Rate; approved_within_1h: Rate; handoffs_resolved: Rate }
}

const SIZE = 84
const STROKE = 6
const RADIUS = (SIZE - STROKE) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

function Ring({ label, rate }: { label: string; rate: Rate }) {
  const { c } = useTheme()
  const pct = rate === null ? null : Math.round(Math.min(1, Math.max(0, rate)) * 100)
  return (
    <View accessible accessibilityLabel={`${label}: ${pct === null ? 'geen gegevens' : `${pct}%`}`} style={{ alignItems: 'center', flex: 1, gap: space.sm }}>
      <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={c.lineStrong} strokeWidth={STROKE} fill="none" />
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
        <Txt kind="num">{pct === null ? '—' : `${pct}%`}</Txt>
      </View>
      <Txt kind="small" tone="muted" style={{ textAlign: 'center' }}>{label}</Txt>
    </View>
  )
}

export function HubScreen() {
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
    <ScreenScroll
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        void load()
      }}
    >
      <Label>Vandaag</Label>
      <Title>Hub</Title>
      {loading && <Txt tone="muted">Laden…</Txt>}
      {error && <Notice>Kon de cijfers niet laden. Trek omlaag om opnieuw te proberen.</Notice>}
      {t && stats && (
        <>
          <View style={styles.wrap}>
            <Tile big label="Chats vandaag" value={t.chats} />
            <Tile big label="Beantwoord" value={t.answered} />
            <Tile big label="Doorgezet" value={t.handed_off} />
            <Tile big label="Contactformulieren" value={t.contact_forms} />
            <Tile
              big
              label="Wacht op goedkeuring"
              value={t.pending_actions}
              note={t.pending_older_than_24h > 0 ? `${t.pending_older_than_24h} ouder dan 24 uur` : undefined}
              noteTone="warn"
            />
          </View>
          <Section>Laatste 7 dagen</Section>
          <Card style={{ flexDirection: 'row' }}>
            <Ring label="Automatisch beantwoord" rate={stats.rates.auto_answer} />
            <Ring label="Binnen 1 uur goedgekeurd" rate={stats.rates.approved_within_1h} />
            <Ring label="Doorzettingen opgelost" rate={stats.rates.handoffs_resolved} />
          </Card>
        </>
      )}
    </ScreenScroll>
  )
}
