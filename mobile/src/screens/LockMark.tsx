import { View } from 'react-native'
import Svg, { Path, Rect } from 'react-native-svg'
import { space, useTheme } from '../lib/theme'
import { Txt } from './ui'

/** A drawn padlock with the words next to it. */
export function LockMark() {
  const { c } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      <Svg width={14} height={14} viewBox="0 0 16 16">
        <Rect x={3} y={7} width={10} height={7} rx={1.5} stroke={c.muted} strokeWidth={1.5} fill="none" />
        <Path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke={c.muted} strokeWidth={1.5} fill="none" />
      </Svg>
      <Txt kind="small" tone="muted">op slot</Txt>
    </View>
  )
}
