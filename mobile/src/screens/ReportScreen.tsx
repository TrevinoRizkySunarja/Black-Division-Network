import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { space } from '../lib/theme'
import type { Paginated, Report } from './types'
import { Button, Card, Label, ScreenScroll, Title, Txt } from './ui'

// The server waits up to 45 s for the agents (BD_AGENTS_TIMEOUT); the app gives it a little longer.
const REPORT_TIMEOUT_MS = 60_000

export function ReportScreen() {
  const canGenerate = useAuth().can('generate-reports')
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
    <ScreenScroll>
      <Label>Elke ochtend 07:00</Label>
      <Title>Rapport</Title>
      {canGenerate && <Button title={busy ? 'Bezig…' : 'Nu genereren'} onPress={generate} disabled={busy} />}
      {error && <Txt tone="danger">{error}</Txt>}
      <Card>
        {report ? (
          <>
            <Label>{report.date}</Label>
            {report.body.split('\n').filter(Boolean).map((line, i) => {
              const heading = line.startsWith('#')
              return (
                <Txt key={i} kind={heading ? 'heading' : 'body'} tone={heading ? 'text' : 'soft'} accessibilityRole={heading ? 'header' : undefined} style={heading && i > 0 ? { marginTop: space.md } : undefined}>
                  {line.replace(/^#+\s*/, '').replace(/^- /, '▸ ').replace(/^_|_$/g, '')}
                </Txt>
              )
            })}
          </>
        ) : (
          <Txt tone="muted">Nog geen rapport.</Txt>
        )}
      </Card>
    </ScreenScroll>
  )
}
