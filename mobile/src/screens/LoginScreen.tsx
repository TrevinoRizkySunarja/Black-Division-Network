import { router } from 'expo-router'
import { useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { BRAND } from '../lib/config'
import { useTheme } from '../lib/theme'
import { Button, Label, Screen, styles } from './ui'

export function LoginScreen() {
  const { c } = useTheme()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await login(email.trim(), password)
      router.replace('/')
    } catch (err) {
      setError(err instanceof ApiError && err.status === 422 ? (err.body.errors?.email?.[0] ?? 'Inloggen lukte niet.') : err instanceof ApiError && err.status === 429 ? 'Te veel pogingen. Wacht een minuut.' : 'Server niet bereikbaar.')
    } finally {
      setBusy(false)
    }
  }

  const input = [styles.input, { borderColor: c.line, backgroundColor: c.raised, color: c.text }]
  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: 'center', gap: 14 }}>
        <Label>Night operations</Label>
        <Text style={{ color: c.text, fontSize: 34, fontWeight: '800', textTransform: 'uppercase' }}>{BRAND}</Text>
        <Text style={{ color: c.muted }}>Beperkte toegang. Alleen voor bevoegde operators.</Text>
        <TextInput accessibilityLabel="E-mail" style={input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="E-mail" placeholderTextColor={c.muted} />
        <TextInput accessibilityLabel="Wachtwoord" style={input} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" placeholder="Wachtwoord" placeholderTextColor={c.muted} />
        {error && <Text style={{ color: c.danger }}>{error}</Text>}
        <Button title={busy ? 'Bezig…' : 'Inloggen'} onPress={submit} disabled={busy || !email || !password} />
      </View>
    </Screen>
  )
}
