import { useCallback, useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useTheme } from '../lib/theme'
import type { Paginated, Report } from './types'
import { Button, Label, Screen, styles } from './ui'

// The server waits up to 45 s for the agents (BD_AGENTS_TIMEOUT); the app gives it a little longer.
const REPORT_TIMEOUT_MS = 60_000

export function ReportScreen() {
  const canGenerate = useAuth().can('generate-reports')
  const { c } = useTheme()
  const [report, setReport] = useState<Report | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const r = await api<Paginated<Report>>('/api/reports').catch(() => ({ data: [] as Report[], total: 0 }))
    setReport(r.data[0] ?? null)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function generate() {
    setBusy(true)
    setError(null)
    try {
      setReport((await api<{ data: Report }>('/api/reports/generate', { method: 'POST', timeoutMs: REPORT_TIMEOUT_MS })).data)
    } catch (err) {
      setError(err instanceof ApiError ? 'Rapport maken lukte niet. Probeer het later opnieuw.' : 'Server niet bereikbaar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 96 }}>
        <Label>Elke ochtend 07:00</Label>
        <Text style={{ color: c.text, fontSize: 28, fontWeight: '800' }}>Rapport</Text>
        {canGenerate && <Button title={busy ? 'Bezig…' : 'Nu genereren'} onPress={generate} disabled={busy} />}
        {error && <Text style={{ color: c.danger }}>{error}</Text>}
        <View style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }]}>
          {report ? (
            <>
              <Label>{report.date}</Label>
              {report.body.split('\n').filter(Boolean).map((line, i) => (
                <Text key={i} style={{ color: line.startsWith('#') ? c.text : c.muted, fontSize: line.startsWith('#') ? 18 : 15, fontWeight: line.startsWith('#') ? '700' : '400' }}>
                  {line.replace(/^#+\s*/, '').replace(/^- /, '▸ ').replace(/^_|_$/g, '')}
                </Text>
              ))}
            </>
          ) : (
            <Text style={{ color: c.muted }}>Nog geen rapport.</Text>
          )}
        </View>
      </ScrollView>
    </Screen>
  )
}
