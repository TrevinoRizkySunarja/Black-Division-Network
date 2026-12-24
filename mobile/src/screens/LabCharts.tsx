import { useMemo, useRef, useState, type ComponentRef } from 'react'
import { ScrollView, View } from 'react-native'
import Svg, { G, Line, Path, Polygon, Polyline, Text as SvgText } from 'react-native-svg'
import { mono, space, useTheme } from '../lib/theme'
import { equityLines, geometry, windowOf, WINDOW } from './chart'
import { euro, stamp } from './format'
import { day, signed, TIMEFRAME, toMs } from './labMeta'
import type { LabResult } from './types'
import { Button, Card, Row, Txt } from './ui'

const HEIGHT = 240
const AXIS = 18 // room for the dates under the candles

/** A price for the narrow scale: no cents above a thousand. */
const price = (n: number) => (Math.abs(n) >= 1000 ? euro(Math.round(n)).replace(/,00$/, '') : euro(n))
/** Day candles have no useful hour, so they show the date only. */
const at = (time: number | string, timeframe: LabResult['timeframe']) => (timeframe === '1d' ? day(time) : stamp(new Date(toMs(time)).toISOString()))

export function CandleChart({ result }: { result: LabResult }) {
  const { c } = useTheme()
  const [page, setPage] = useState(0)
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null)
  const candles = useMemo(() => windowOf(result.candles ?? [], page), [result, page])
  const g = useMemo(() => geometry(candles, result.trades_list ?? [], HEIGHT), [candles, result])
  if (!g) return <Txt tone="muted">Geen candles bij deze test.</Txt>

  const older = result.candles.length > (page + 1) * WINDOW
  const from = candles[0][0]
  const to = candles[candles.length - 1][0]
  const label = `Koersgrafiek ${result.pair}: ${candles.length} candles van ${TIMEFRAME[result.timeframe]}, ${day(from)} tot ${day(to)}, ${g.trades.length} trades in beeld`
  return (
    <View style={{ gap: space.md }}>
      <Card style={{ paddingHorizontal: space.sm }}>
        <View style={{ flexDirection: 'row' }}>
          <ScrollView
            ref={scroller}
            testID="candle-scroll"
            horizontal
            nestedScrollEnabled
            accessible
            accessibilityRole="image"
            accessibilityLabel={label}
            // Start at the newest candle, also after switching to another part.
            onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
            style={{ flex: 1 }}
          >
            <Svg width={g.width} height={HEIGHT + AXIS}>
              {g.ticks.map((t) => (
                <Line key={t.y} x1={0} x2={g.width} y1={t.y} y2={t.y} stroke={c.line} />
              ))}
              {/* Rising candles are open, falling ones filled, so the colour is not the only difference. */}
              <Path testID="wicks-up" d={g.up.wicks} stroke={c.ok} strokeWidth={1} />
              <Path testID="bodies-up" d={g.up.bodies} stroke={c.ok} strokeWidth={1} fill="none" />
              <Path testID="wicks-down" d={g.down.wicks} stroke={c.danger} strokeWidth={1} />
              <Path testID="bodies-down" d={g.down.bodies} stroke={c.danger} strokeWidth={1} fill={c.danger} />
              {g.links.map((l) => (
                <Line key={l.n} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={c.text} strokeWidth={1} strokeDasharray="3 3" />
              ))}
              {g.marks.map((m) => {
                const s = m.kind === 'in' ? 1 : -1 // in points up from below the price, out points down from above
                return (
                  <G key={`${m.kind}-${m.n}`} testID={`mark-${m.kind}`}>
                    <Polygon points={`${m.x},${m.y} ${m.x - 5},${m.y + s * 9} ${m.x + 5},${m.y + s * 9}`} fill={m.kind === 'in' ? c.text : c.info} stroke={c.panel} />
                    <SvgText x={m.x} y={m.y + (s > 0 ? 19 : -12)} textAnchor="middle" fill={c.text} fontSize={10} fontFamily="monospace">{m.n}</SvgText>
                  </G>
                )
              })}
              {g.dates.map((d) => (
                <SvgText key={d.x} x={d.x} y={HEIGHT + AXIS - 5} textAnchor="middle" fill={c.muted} fontSize={10} fontFamily="monospace">
                  {at(d.time, result.timeframe)}
                </SvgText>
              ))}
            </Svg>
          </ScrollView>
          {/* The price scale stays in place while the candles scroll. */}
          <View aria-hidden style={{ width: 62, height: HEIGHT }}>
            {g.ticks.map((t) => (
              <Txt key={t.y} kind="small" tone="muted" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={{ ...mono, fontSize: 10, lineHeight: 12, position: 'absolute', left: space.xs, right: 0, top: t.y - 6 }}>
                {price(t.price)}
              </Txt>
            ))}
          </View>
        </View>
        <Txt kind="small" tone="muted">Open candle: koers steeg. Gevulde candle: koers daalde. Pijl omhoog: papieren instap. Pijl omlaag: uitstap. Veeg opzij voor eerder.</Txt>
      </Card>
      {(older || page > 0) && (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button title="Eerder" variant="ghost" disabled={!older} onPress={() => setPage(page + 1)} style={{ flex: 1 }} />
          <Button title="Later" variant="ghost" disabled={page === 0} onPress={() => setPage(page - 1)} style={{ flex: 1 }} />
        </View>
      )}
      {g.trades.length === 0 && <Txt tone="muted">Geen trades in dit stuk.</Txt>}
      {g.trades.map((t) => (
        <Row key={t.n}>
          <Txt>{`${t.n}. ${t.side === 'short' ? 'Short (gesimuleerd)' : 'Long'}, ${signed(t.net, 2)} na kosten`}</Txt>
          <Txt kind="small" tone="muted" style={mono}>{`${at(t.in_ts, result.timeframe)} ${price(t.in_price)} → ${at(t.out_ts, result.timeframe)} ${price(t.out_price)}`}</Txt>
        </Row>
      ))}
    </View>
  )
}

const W = 100
const H = 44

export function EquityChart({ result }: { result: LabResult }) {
  const { c } = useTheme()
  const lines = equityLines(result.equity ?? [], W, H)
  if (!lines) return <Txt tone="muted">Te weinig punten voor een vergelijking.</Txt>
  const strategy = `Strategie: ${signed(result.net_return)}`
  const benchmark = `Kopen en vasthouden: ${signed(result.benchmark_return)}`
  return (
    <Card>
      <View accessible accessibilityRole="image" accessibilityLabel={`${strategy}. ${benchmark}.`} style={{ gap: space.sm }}>
        <Svg width="100%" height={132} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <Line x1={0} x2={W} y1={lines.start} y2={lines.start} stroke={c.lineStrong} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <Polyline points={lines.benchmark} fill="none" stroke={c.muted} strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          <Polyline points={lines.strategy} fill="none" stroke={c.text} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </Svg>
        <Legend text={strategy} color={c.text} />
        <Legend text={benchmark} color={c.muted} dashed />
        <Txt kind="small" tone="muted">Na kosten. De dunne lijn is het startbedrag.</Txt>
      </View>
    </Card>
  )
}

function Legend({ text, color, dashed = false }: { text: string; color: string; dashed?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <Svg width={22} height={4}>
        <Line x1={0} x2={22} y1={2} y2={2} stroke={color} strokeWidth={2} strokeDasharray={dashed ? '4 3' : undefined} />
      </Svg>
      <Txt kind="small" tone="soft">{text}</Txt>
    </View>
  )
}
