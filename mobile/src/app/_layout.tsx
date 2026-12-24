import { Redirect, Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useContext } from 'react'
import { View } from 'react-native'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import { AuthProvider, useAuth } from '../lib/auth'
import { elevation, hitSize, radius, space, themeButton, ThemeProvider, useTheme } from '../lib/theme'
import { Tap, Txt } from '../screens/ui'

function ThemeSwitch() {
  const { mode, toggle, c } = useTheme()
  const insets = useContext(SafeAreaInsetsContext)
  return (
    <Tap
      accessibilityLabel={mode === 'dark' ? 'Lichte modus' : 'Donkere modus'}
      onPress={toggle}
      style={{
        position: 'absolute',
        right: space.gutter,
        bottom: themeButton.offset + (insets?.bottom ?? 0),
        width: themeButton.size,
        height: themeButton.size,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: c.lineStrong,
        backgroundColor: c.raised,
        alignItems: 'center',
        justifyContent: 'center',
        ...elevation.floating,
      }}
    >
      {mode === 'dark' ? (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c.text} strokeWidth={1.8} strokeLinecap="round">
          <Circle cx={12} cy={12} r={4} />
          <Line x1={12} y1={2} x2={12} y2={4} />
          <Line x1={12} y1={20} x2={12} y2={22} />
          <Line x1={2} y1={12} x2={4} y2={12} />
          <Line x1={20} y1={12} x2={22} y2={12} />
          <Line x1={4.9} y1={4.9} x2={6.3} y2={6.3} />
          <Line x1={17.7} y1={17.7} x2={19.1} y2={19.1} />
          <Line x1={4.9} y1={19.1} x2={6.3} y2={17.7} />
          <Line x1={17.7} y1={6.3} x2={19.1} y2={4.9} />
        </Svg>
      ) : (
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c.text} strokeWidth={1.8} strokeLinejoin="round">
          <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        </Svg>
      )}
    </Tap>
  )
}

function Shell() {
  const { c, mode, reducedMotion } = useTheme()
  const { signedIn, logout } = useAuth()
  const path = usePathname()
  if (signedIn === null) return <View style={{ flex: 1, backgroundColor: c.ink }} />
  if (!signedIn && path !== '/login') return <Redirect href="/login" />

  return (
    <View style={{ flex: 1, backgroundColor: c.ink }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.ink },
          headerShadowVisible: false,
          headerTintColor: c.text,
          contentStyle: { backgroundColor: c.ink },
          // Deeper (Bedrijf, afdeling, agent) comes in from the right; back goes out to the right.
          animation: reducedMotion ? 'none' : 'ios_from_right',
          headerRight: () =>
            signedIn ? (
              <Tap onPress={logout} style={{ minHeight: hitSize, justifyContent: 'center', paddingHorizontal: space.sm }}>
                <Txt kind="small" tone="soft">Uitloggen</Txt>
              </Tap>
            ) : null,
        }}
      >
        <Stack.Screen name="login" options={{ headerShown: false }} />
        {/* Every screen prints its own big title, so the header stays empty (no duplicate titles). */}
        <Stack.Screen name="index" options={{ title: 'Inbox', headerTitle: '' }} />
        <Stack.Screen name="report" options={{ title: 'Rapport', headerTitle: '' }} />
        <Stack.Screen name="activity" options={{ title: 'Activiteit', headerTitle: '' }} />
        <Stack.Screen name="hub" options={{ title: 'Hub', headerTitle: '' }} />
        <Stack.Screen name="forms" options={{ title: 'Formulieren', headerTitle: '' }} />
        <Stack.Screen name="forms/[id]" options={{ title: 'Formulier', headerTitle: '' }} />
        <Stack.Screen name="documents" options={{ title: 'Voorstellen', headerTitle: '' }} />
        <Stack.Screen name="company/index" options={{ title: 'Bedrijf', headerTitle: '' }} />
        <Stack.Screen name="company/[key]" options={{ title: 'Afdeling', headerTitle: '' }} />
        <Stack.Screen name="agent/[key]" options={{ title: 'Agent', headerTitle: '' }} />
        <Stack.Screen name="runs/index" options={{ title: 'Opdrachten', headerTitle: '' }} />
        <Stack.Screen name="runs/new" options={{ title: 'Nieuwe opdracht', headerTitle: '' }} />
        <Stack.Screen name="runs/[uuid]" options={{ title: 'Opdracht', headerTitle: '' }} />
        <Stack.Screen name="trading" options={{ title: 'Trading', headerTitle: '' }} />
        <Stack.Screen name="lab/index" options={{ title: 'Strategielab', headerTitle: '' }} />
        <Stack.Screen name="lab/[id]" options={{ title: 'Test', headerTitle: '' }} />
      </Stack>
      <ThemeSwitch />
    </View>
  )
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </ThemeProvider>
  )
}
