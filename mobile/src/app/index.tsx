import { Link } from 'expo-router'
import { View } from 'react-native'
import { useTheme } from '../lib/theme'
import { InboxScreen } from '../screens/InboxScreen'

export default function Inbox() {
  const { c } = useTheme()
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: 16, paddingHorizontal: 16, paddingTop: 12, backgroundColor: c.ink }}>
        <Link href="/report" style={{ color: c.signal, fontWeight: '600' }}>Rapport</Link>
        <Link href="/hub" style={{ color: c.signal, fontWeight: '600' }}>Hub</Link>
        <Link href="/activity" style={{ color: c.signal, fontWeight: '600' }}>Activiteit</Link>
        <Link href="/forms" style={{ color: c.signal, fontWeight: '600' }}>Formulieren</Link>
      </View>
      <InboxScreen />
    </View>
  )
}
