import { router } from 'expo-router'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { BRAND } from '../lib/config'
import { space } from '../lib/theme'
import { Button, Field, Label, Notice, Screen, Txt, useEndPadding } from './ui'

export function LoginScreen() {
  const endPadding = useEndPadding()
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

  return (
    <Screen>
      {/* Centred, but scrollable: with the keyboard open the button stays reachable. Same space above and below, so it stays centred. */}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: space.md, paddingVertical: endPadding }}>
        <Label>Night operations</Label>
        <Txt kind="display" accessibilityRole="header">{BRAND}</Txt>
        <Txt tone="soft" style={{ marginBottom: space.md }}>Beperkte toegang. Alleen voor bevoegde operators.</Txt>
        <Field accessibilityLabel="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="E-mail" />
        <Field accessibilityLabel="Wachtwoord" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" placeholder="Wachtwoord" returnKeyType="go" onSubmitEditing={() => { if (!busy && email && password) void submit() }} />
        {error && <Notice>{error}</Notice>}
        <Button title={busy ? 'Bezig…' : 'Inloggen'} onPress={submit} disabled={busy || !email || !password} />
      </ScrollView>
    </Screen>
  )
}
