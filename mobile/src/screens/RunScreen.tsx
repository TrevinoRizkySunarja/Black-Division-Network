import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { decisionHaptic } from '../lib/haptics'
import { hitSize, motion, radius, space, useTheme } from '../lib/theme'
import { usePolling } from '../lib/usePolling'
import { accentOf, departmentName, roleName, ROLES } from './departments'
import { stamp } from './format'
import { Markdown } from './Markdown'
import { isBusy, lastVerdict, progress, RUN_STATUS, STEP_STATUS, stepsOf, VERDICT } from './runMeta'
import type { Run, RunStep } from './types'
import { Button, Card, Field, Label, Notice, ScreenScroll, Section, Status, styles, Tap, Title, Txt } from './ui'

/** The lamp of a step: open while it waits, breathing while it works, filled when it is done. Words say the same. */
function Lamp({ status, accent }: { status: RunStep['status']; accent: string }) {
  const { c, reducedMotion } = useTheme()
  const glow = useSharedValue(1)
  const breathing = status === 'running' && !reducedMotion
  useEffect(() => {
    glow.set(breathing ? withRepeat(withTiming(0.35, { duration: motion.duration.ticker }), -1, true) : 1)
  }, [breathing, glow])
  const style = useAnimatedStyle(() => ({ opacity: glow.get() }))
  const color = status === 'failed' ? c.danger : status === 'waiting' ? c.lineControl : accent
  return <Animated.View testID="lamp" style={[{ width: 14, height: 14, borderRadius: radius.pill, borderWidth: 2, borderColor: color, backgroundColor: status === 'waiting' ? 'transparent' : color }, style]} />
}

function StepCard({ step, last, accent }: { step: RunStep; last: boolean; accent: string }) {
  const { c } = useTheme()
  const [open, setOpen] = useState(false)
  const name = roleName(step.role)
  const status = STEP_STATUS[step.status]
  const verdict = step.verdict && VERDICT[step.verdict]
  return (
    <View testID={`step-${step.position}`} style={{ flexDirection: 'row', gap: space.md }}>
      <View style={{ alignItems: 'center', paddingTop: space.xs }}>
        <Lamp status={step.status} accent={accent} />
        {!last && <View style={{ width: 2, flex: 1, marginTop: space.xs, marginBottom: -space.sm, backgroundColor: step.status === 'done' ? accent : c.lineStrong }} />}
      </View>
      <View style={{ flex: 1, gap: space.xs, paddingBottom: space.xs }}>
        <View style={styles.split}>
          <Txt style={{ fontWeight: '600', flexShrink: 1 }}>{step.position > ROLES.length ? `${name} (herziening)` : name}</Txt>
          <Txt kind="small" tone={status.tone}>{status.label}</Txt>
        </View>
        <Txt kind="small" tone="muted">{ROLES.find((r) => r.key === step.role)?.does}</Txt>
        {verdict && <Status tone={verdict.tone}>{verdict.label}</Status>}
        {step.output && (
          <>
            <Tap
              accessibilityLabel={`${open ? 'Verberg' : 'Lees'} het werk van ${name}, stap ${step.position}`}
              accessibilityState={{ expanded: open }}
              onPress={() => setOpen(!open)}
              style={{ minHeight: hitSize, justifyContent: 'center' }}
            >
              <Txt kind="small" tone="signal" style={{ fontWeight: '600' }}>{open ? 'Verberg' : step.role === 'reflector' ? 'Lees waarom' : 'Lees het werk'}</Txt>
            </Tap>
            {open && (
              <Card>
                <Markdown source={step.output} />
              </Card>
            )}
          </>
        )}
      </View>
    </View>
  )
}

function Decision({ busy, onDecide }: { busy: boolean; onDecide: (kind: 'approve' | 'reject', reason?: string) => void }) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  return (
    <View style={{ gap: space.sm }}>
      <Txt kind="small" tone="soft">Goedkeuren verstuurt of publiceert niets. Het blijft een concept dat jij zelf gebruikt.</Txt>
      {rejecting ? (
        <>
          <Field accessibilityLabel="Reden" value={reason} onChangeText={setReason} maxLength={1000} editable={!busy} placeholder="Waarom keur je het af?" multiline />
          <Button title={busy ? 'Bezig…' : 'Bevestig afwijzen'} variant="danger" disabled={busy || reason.trim() === ''} onPress={() => onDecide('reject', reason.trim())} />
          <Button title="Annuleer" variant="ghost" disabled={busy} onPress={() => setRejecting(false)} />
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button title={busy ? 'Bezig…' : 'Goedkeuren'} disabled={busy} onPress={() => onDecide('approve')} style={{ flex: 1 }} />
          <Button title="Afwijzen" variant="ghost" disabled={busy} onPress={() => setRejecting(true)} />
        </View>
      )}
    </View>
  )
}

const LOST = 'Kon de opdracht niet laden. Trek omlaag om opnieuw te proberen.'
const GONE = 'Deze opdracht bestaat niet.'

export function RunScreen({ uuid }: { uuid: string }) {
  const { c } = useTheme()
  const { me, may } = useAuth()
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [deciding, setDeciding] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const inFlight = useRef(false) // guards double taps before React re-renders
  const latest = useRef(0) // an answer that was asked for earlier never overwrites a newer one

  const fetchRun = useCallback(async () => (await api<{ data: Run }>(`/api/team-runs/${encodeURIComponent(uuid)}`)).data, [uuid])
  const load = useCallback(async () => {
    const mine = ++latest.current
    try {
      const data = await fetchRun()
      if (mine !== latest.current) return
      setRun(data)
      setError(null)
    } catch (e) {
      if (mine === latest.current) setError(e instanceof ApiError && e.status === 404 ? GONE : LOST)
    } finally {
      setRefreshing(false)
    }
  }, [fetchRun])
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )
  usePolling(load, run !== null && isBusy(run))

  async function decide(kind: 'approve' | 'reject', reason?: string) {
    if (inFlight.current) return
    inFlight.current = true
    setDeciding(true)
    setNotice(null)
    const verb = kind === 'approve' ? 'Goedkeuren' : 'Afwijzen'
    const wanted = kind === 'approve' ? 'approved' : 'rejected'
    let accepted = false
    try {
      await api(`/api/team-runs/${encodeURIComponent(uuid)}/${kind}`, { method: 'POST', json: kind === 'approve' ? {} : { reason } })
      accepted = true
    } catch {
      // Refused, handled elsewhere, or only the answer got lost: the read below tells which.
    }
    const mine = ++latest.current
    try {
      const actual = await fetchRun()
      if (mine === latest.current) setRun(actual)
      setError(null)
      if (actual.status === wanted) decisionHaptic(kind)
      else if (actual.status === 'review') setNotice(`${verb} lukte niet. De opdracht wacht nog op jou.`)
      else setNotice(`Al afgehandeld: ${RUN_STATUS[actual.status].label.toLowerCase()}.`)
    } catch {
      if (accepted) setRun((prev) => prev && { ...prev, status: wanted })
      else setNotice(`Onbekend of ${verb.toLowerCase()} is gelukt. Trek omlaag om de stand op te halen.`)
    } finally {
      inFlight.current = false
      setDeciding(false)
    }
  }

  const steps = run ? stepsOf(run) : []
  const accent = accentOf({ key: run?.department ?? '' }, c.signal)
  return (
    <ScreenScroll
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        setNotice(null)
        void load()
      }}
    >
      <Label>Opdracht</Label>
      {!run && !error && <Txt tone="muted">Laden…</Txt>}
      {error && <Notice tone={run ? 'warn' : 'danger'}>{run && isBusy(run) ? 'Even geen verbinding. We blijven het proberen.' : error}</Notice>}
      {run && (
        <>
          <Title>{run.title}</Title>
          <Status tone="soft" dot={accent}>{`${departmentName(run.department)} · ${stamp(run.created_at)}`}</Status>
          {/* Always mounted, so a screen reader hears each new step. */}
          <Txt testID="progress" accessibilityLiveRegion="polite" tone={RUN_STATUS[run.status].tone} style={{ fontWeight: '600' }}>{progress(run)}</Txt>
          {run.status === 'failed' && run.error && <Txt tone="soft">{run.error}</Txt>}

          {run.status === 'rejected' && run.decision_note && <Txt tone="soft">{`Reden: ${run.decision_note}`}</Txt>}

          {run.result && (
            <>
              <Section>Resultaat (concept)</Section>
              {lastVerdict(run) === 'revise' && (
                <Notice tone="warn">De Reflector vindt dit nog niet goed genoeg. Lees bij het team waarom, voordat je beslist.</Notice>
              )}
              <Card>
                <Markdown source={run.result} />
              </Card>
            </>
          )}
          {notice && <Notice>{notice}</Notice>}
          {run.status === 'review' && may(run.department, 'lead') && <Decision busy={deciding} onDecide={(kind, reason) => void decide(kind, reason)} />}
          {run.status === 'review' && me && !may(run.department, 'lead') && <Txt kind="small" tone="muted">Alleen lezen: goedkeuren of afwijzen doet wie deze afdeling leidt.</Txt>}

          <Section>Het team</Section>
          <View style={{ gap: space.sm }}>
            {steps.map((s, i) => (
              <StepCard key={s.position} step={s} last={i === steps.length - 1} accent={accent} />
            ))}
          </View>

          <Section>Jouw opdracht</Section>
          <Txt tone="soft" selectable>{run.brief}</Txt>
        </>
      )}
    </ScreenScroll>
  )
}
