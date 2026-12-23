import { View } from 'react-native'
import { radius, space, useTheme } from '../lib/theme'
import { Txt } from './ui'

/** Shown on every trading screen, whatever the API returns (anti-goal: no path that looks like real money or advice). */
export const DISCLAIMER = 'Papier, geen echt geld, geen advies'

export function PaperBanner() {
  const { c } = useTheme()
  return (
    <View style={{ borderWidth: 2, borderColor: c.danger, borderRadius: radius.control, paddingHorizontal: space.md, paddingVertical: space.sm, marginTop: space.sm, gap: 2 }}>
      <Txt kind="label" tone="danger" style={{ fontWeight: '700' }}>PAPIER</Txt>
      <Txt kind="small">{DISCLAIMER}</Txt>
    </View>
  )
}
