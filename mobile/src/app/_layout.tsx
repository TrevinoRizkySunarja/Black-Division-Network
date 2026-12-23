import { Redirect, Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Pressable, Text, View } from 'react-native'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import { AuthProvider, useAuth } from '../lib/auth'
import { ThemeProvider, useTheme } from '../lib/theme'

function ThemeSwitch() {
  const { mode, toggle, c } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={mode === 'dark' ? 'Lichte modus' : 'Donkere modus'}
      onPress={toggle}
      style={{ position: 'absolute', right: 16, bottom: 24, width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center' }}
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
    </Pressable>
  )
}

function Shell() {
  const { c, mode } = useTheme()
  const { signedIn, logout } = useAuth()
  const path = usePathname()
  if (signedIn === null) return <View style={{ flex: 1, backgroundColor: c.ink }} />
  if (!signedIn && path !== '/login') return <Redirect href="/login" />

  return (
    <View style={{ flex: 1, backgroundColor: c.ink }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.panel },
          headerTintColor: c.text,
          contentStyle: { backgroundColor: c.ink },
          headerRight: () =>
            signedIn ? (
              <Pressable accessibilityRole="button" onPress={logout}>
                <Text style={{ color: c.muted }}>Uitloggen</Text>
              </Pressable>
            ) : null,
        }}
      >
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="index" options={{ title: 'Inbox', headerTitle: '' }} />
        <Stack.Screen name="report" options={{ title: 'Rapport', headerTitle: '' }} />
        <Stack.Screen name="activity" options={{ title: 'Activiteit', headerTitle: '' }} />
        <Stack.Screen name="hub" options={{ title: 'Hub', headerTitle: '' }} />
        <Stack.Screen name="forms" options={{ title: 'Formulieren' }} />
        <Stack.Screen name="forms/[id]" options={{ title: 'Formulier' }} />
        {/* These screens print their own big title, so the header stays empty (no duplicate titles). */}
        <Stack.Screen name="company/index" options={{ title: 'Bedrijf', headerTitle: '' }} />
        <Stack.Screen name="company/[key]" options={{ title: 'Afdeling', headerTitle: '' }} />
        <Stack.Screen name="agent/[key]" options={{ title: 'Agent', headerTitle: '' }} />
        <Stack.Screen name="trading" options={{ title: 'Trading', headerTitle: '' }} />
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
