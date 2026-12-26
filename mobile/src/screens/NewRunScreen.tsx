import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { View } from 'react-native'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { hitSize, radius, space, useTheme } from '../lib/theme'
import { DEPARTMENTS } from './departments'
import type { Run, RunSummary } from './types'
import { Button, Field, Label, Notice, ScreenScroll, Tap, Title, Txt } from './ui'

const CHOICES = DEPARTMENTS.filter((d) => d.hint !== null)
const TITLE_MAX = 120
const BRIEF_MAX = 4000

const newest = async (department: string) => (await api<{ data: RunSummary[] }>(`/api/team-runs?department=${department}`)).data

export function NewRunScreen({ department: preset }: { department?: string }) {
  const { c } = useTheme()
  const { me, may } = useAuth()
  const open = CHOICES.filter((d) => may(d.key, 'edit'))
  const [picked, setDepartment] = useState(preset)
  const department = open.find((d) => d.key === picked)?.key // only what this person may start
  const [title, setTitle] = useState('')
  const [brief, setBrief] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false) // guards double taps before React re-renders

  async function start() {
    if (inFlight.current) return
    const json = { department, title: title.trim(), brief: brief.trim() }
    if (!department) return setError('Kies eerst een afdeling.')
    if (!json.title) return setError('Geef de opdracht een titel.')
    if (!json.brief) return setError('Beschrijf wat het team moet maken.')
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      setError(await send(department, json))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  /** Opens the new run, or returns what went wrong. */
  async function send(key: string, json: { title: string; brief: string }): Promise<string | null> {
    // What is there now, so a run that did start after a lost answer can be told from an older one with the same text.
    let before: Set<string>
    try {
      before = new Set((await newest(key)).map((r) => r.uuid))
    } catch {
      return 'Geen verbinding met de server. Er is niets gestart.'
    }
    try {
      const { data } = await api<{ data: Run }>('/api/team-runs', { method: 'POST', json })
      router.replace(`/runs/${data.uuid}`)
      return null
    } catch (e) {
      // A 4xx is a clear no. Anything else says nothing about whether the run started, so look.
      if (e instanceof ApiError && e.status === 429) return 'Je hebt dit uur al veel opdrachten gestart. Probeer het later opnieuw.'
      if (e instanceof ApiError && e.status === 403) return 'Bij deze afdeling mag jij geen opdracht starten.'
      if (e instanceof ApiError && e.status < 500) return e.message
    }
    try {
      const started = (await newest(key)).find((r) => !before.has(r.uuid) && r.title === json.title && r.brief === json.brief)
      if (!started) return 'De opdracht is niet gestart. Probeer het opnieuw.'
      router.replace(`/runs/${started.uuid}`)
      return null
    } catch {
      return 'Onbekend of de opdracht is gestart. Kijk in de lijst voordat je hem opnieuw verstuurt.'
    }
  }

  const choice = open.find((d) => d.key === department)
  const allowed = open.length > 0
  return (
    <ScreenScroll>
      <Label>Teams</Label>
      <Title>Nieuwe opdracht</Title>
      <Txt tone="soft">Het team werkt met jouw tekst en de kennisbank. Het zoekt niets op internet op en verstuurt niets.</Txt>
      {me && !allowed && <Txt kind="small" tone="muted">Alleen lezen: een opdracht start je bij een afdeling waar je meewerkt.</Txt>}
      {allowed && (
        <>
          <View accessibilityRole="radiogroup" accessibilityLabel="Afdeling" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {open.map((d) => {
              const chosen = d.key === department
              return (
                <Tap
                  key={d.key}
                  accessibilityRole="radio"
                  accessibilityLabel={d.name}
                  accessibilityState={{ checked: chosen, disabled: busy }}
                  disabled={busy}
                  onPress={() => setDepartment(d.key)}
                  style={{ minHeight: hitSize, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.control, borderWidth: chosen ? 2 : 1, borderColor: chosen ? c.text : c.lineControl, backgroundColor: chosen ? c.raised : 'transparent' }}
                >
                  <View style={{ width: 10, height: 10, borderRadius: radius.pill, backgroundColor: d.accent }} />
                  <Txt kind="small" style={{ fontWeight: chosen ? '700' : '400' }}>{d.name}</Txt>
                </Tap>
              )
            })}
          </View>
          <Txt kind="small" tone="muted">Titel</Txt>
          <Field accessibilityLabel="Titel" value={title} onChangeText={setTitle} maxLength={TITLE_MAX} editable={!busy} placeholder="Waar gaat het over?" />
          <Txt kind="small" tone="muted">Opdracht</Txt>
          <Txt kind="small" tone="soft" accessibilityLiveRegion="polite">{choice?.hint ?? 'Kies een afdeling, dan staat hier wat het team moet weten.'}</Txt>
          <Field accessibilityLabel="Opdracht" accessibilityHint={choice?.hint ?? undefined} value={brief} onChangeText={setBrief} maxLength={BRIEF_MAX} editable={!busy} multiline placeholder="Wat moet het team maken?" style={{ minHeight: 160 }} />
          <Txt kind="small" tone="muted">{`${brief.length} van ${BRIEF_MAX} tekens`}</Txt>
          {error && <Notice>{error}</Notice>}
          <Button title={busy ? 'Bezig…' : 'Start opdracht'} disabled={busy} onPress={() => void start()} />
        </>
      )}
    </ScreenScroll>
  )
}
