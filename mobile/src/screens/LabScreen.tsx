import { router, useFocusEffect } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { FlatList, View } from 'react-native'
import { api } from '../lib/api'
import { hitSize, radius, space, useTheme } from '../lib/theme'
import { stamp } from './format'
import { sideOf, signed, TIMEFRAME, VERDICT_ORDER, VERDICTS } from './labMeta'
import { PaperBanner } from './PaperBanner'
import type { Lab, LabSummary } from './types'
import { CardLink, ListHead, Notice, Refresh, Screen, Tap, Txt, useListStyle } from './ui'

type Filter = 'all' | LabSummary['timeframe']
const FILTERS: Filter[] = ['all', '1h', '4h', '1d']

function ResultCard({ r }: { r: LabSummary }) {
  const verdict = VERDICTS[r.verdict]
  return (
    <CardLink onPress={() => router.push({ pathname: '/lab/[id]', params: { id: r.id } })}>
      <Txt kind="heading" tone={verdict.tone}>{verdict.label}</Txt>
      <Txt style={{ fontWeight: '600' }}>{`${r.name} · ${r.pair} · ${TIMEFRAME[r.timeframe]}`}</Txt>
      <Txt kind="small" tone="muted">{sideOf(r.side)}</Txt>
      <Txt tone="soft">{r.why}</Txt>
      <Txt kind="small" tone="muted">{`Na kosten ${signed(r.net_return)}, kopen en vasthouden ${signed(r.benchmark_return)}, ${r.trades} trades`}</Txt>
    </CardLink>
  )
}

/** Back tests of trading rules on paper: what the evidence says comes before any number. */
export function LabScreen() {
  const { c } = useTheme()
  const listStyle = useListStyle()
  const [lab, setLab] = useState<Lab | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setLab(await api<Lab>('/api/trading/lab'))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setRefreshing(false)
    }
  }, [])
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const results = useMemo(() => lab?.results ?? [], [lab])
  // Strongest evidence first; within one verdict the order of the lab, never the highest return first.
  const shown = useMemo(
    () => VERDICT_ORDER.flatMap((v) => results.filter((r) => r.verdict === v && (filter === 'all' || r.timeframe === filter))),
    [results, filter],
  )
  const count = VERDICT_ORDER.map((v) => `${results.filter((r) => r.verdict === v).length} × ${VERDICTS[v].label.toLowerCase()}`).join(', ')

  return (
    <Screen>
      <PaperBanner />
      <FlatList
        data={shown}
        keyExtractor={(r) => r.id}
        initialNumToRender={8}
        contentContainerStyle={listStyle}
        refreshControl={<Refresh refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load() }} />}
        ListHeaderComponent={
          <ListHead label="Trading" title="Strategielab">
            <Txt tone="soft">Had deze regel gewerkt, en hoe zeker is dat? Het lab kijkt terug en voorspelt niets.</Txt>
            {lab === null && !error && <Txt tone="muted">Laden…</Txt>}
            {error && <Notice>Kon het lab niet laden. Trek omlaag om opnieuw te proberen.</Notice>}
            {results.length > 0 && (
              <>
                <Txt>{`${results.length} tests: ${count}.`}</Txt>
                <Txt kind="small" tone="muted">{`Bij zoveel tests lijkt er altijd wel een goed door toeval.${lab?.made_at ? ` Berekend op ${stamp(lab.made_at)}.` : ''}`}</Txt>
                <View accessibilityRole="radiogroup" accessibilityLabel="Lengte van de candles" style={{ flexDirection: 'row', gap: space.sm }}>
                  {FILTERS.map((key) => {
                    const on = key === filter
                    const label = key === 'all' ? 'Alles' : TIMEFRAME[key]
                    return (
                      <Tap
                        key={key}
                        accessibilityRole="radio"
                        accessibilityLabel={label}
                        accessibilityState={{ checked: on }}
                        onPress={() => setFilter(key)}
                        style={{ flex: 1, minHeight: hitSize, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderColor: on ? c.signal : c.line, backgroundColor: on ? c.signalDim : 'transparent' }}
                      >
                        <Txt kind="small" tone={on ? 'text' : 'soft'} style={{ fontWeight: '600' }}>{label}</Txt>
                      </Tap>
                    )
                  })}
                </View>
              </>
            )}
          </ListHead>
        }
        ListEmptyComponent={lab && !error ? <Txt tone="muted">{results.length === 0 ? 'Het lab heeft nog niets berekend.' : 'Geen tests met deze candles.'}</Txt> : undefined}
        renderItem={({ item }) => <ResultCard r={item} />}
      />
    </Screen>
  )
}
