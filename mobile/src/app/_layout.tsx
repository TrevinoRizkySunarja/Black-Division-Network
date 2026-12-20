import { Redirect, Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Pressable, Text, View } from 'react-native'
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
      <Text style={{ color: c.text, fontSize: 18 }}>{mode === 'dark' ? '☀' : '☾'}</Text>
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
        <Stack.Screen name="index" options={{ title: 'Inbox' }} />
        <Stack.Screen name="report" options={{ title: 'Rapport' }} />
        <Stack.Screen name="activity" options={{ title: 'Activiteit' }} />
        <Stack.Screen name="hub" options={{ title: 'Hub' }} />
        <Stack.Screen name="forms" options={{ title: 'Formulieren' }} />
        <Stack.Screen name="forms/[id]" options={{ title: 'Formulier' }} />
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
