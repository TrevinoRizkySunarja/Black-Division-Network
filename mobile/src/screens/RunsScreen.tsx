import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, View } from 'react-native'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { space, useTheme } from '../lib/theme'
import { accentOf, departmentName, DEPARTMENTS } from './departments'
import { stamp } from './format'
import { RUN_STATUS } from './runMeta'
import type { RunSummary } from './types'
import { Button, CardLink, ListHead, Notice, Refresh, Screen, Status, styles, Txt, useListStyle } from './ui'

type Page = { data: RunSummary[]; last_page?: number; meta?: { last_page?: number } }

function RunCard({ run }: { run: RunSummary }) {
  const { c } = useTheme()
  const status = RUN_STATUS[run.status]
  return (
    <CardLink onPress={() => router.push(`/runs/${run.uuid}`)}>
      <Status tone="soft" dot={accentOf({ key: run.department }, c.muted)}>{departmentName(run.department)}</Status>
      <Txt kind="heading">{run.title}</Txt>
      <View style={styles.split}>
        <Status tone={status.tone}>{status.label}</Status>
        <Txt kind="small" tone="muted">{stamp(run.created_at)}</Txt>
      </View>
    </CardLink>
  )
}

/** Assignments for the teams, newest first. */
export function RunsScreen() {
  const listStyle = useListStyle()
  const { me, may } = useAuth()
  const [items, setItems] = useState<RunSummary[] | null>(null)
  const [page, setPage] = useState(1)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (next: number) => {
    setBusy(true)
    try {
      const res = await api<Page>(`/api/team-runs?page=${next}`)
      // A new run can push an old one to the next page, so the same run may come in twice.
      setItems((prev) => (next === 1 ? res.data : [...(prev ?? []), ...res.data.filter((r) => !prev?.some((p) => p.uuid === r.uuid))]))
      setPage(next)
      setMore(next < (res.last_page ?? res.meta?.last_page ?? 1))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
      setRefreshing(false)
    }
  }, [])
  useFocusEffect(
    useCallback(() => {
      void load(1)
    }, [load]),
  )

  const start = DEPARTMENTS.some((d) => d.hint !== null && may(d.key, 'edit'))
  return (
    <Screen>
      <FlatList
        data={items ?? []}
        keyExtractor={(r) => r.uuid}
        contentContainerStyle={listStyle}
        refreshControl={<Refresh refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(1) }} />}
        ListHeaderComponent={
          <ListHead label="Teams" title="Opdrachten">
            <Txt tone="soft">Een team van vijf maakt een concept. Er gaat niets de deur uit.</Txt>
            {start && <Button title="Nieuwe opdracht" onPress={() => router.push('/runs/new')} />}
            {me && !start && <Txt kind="small" tone="muted">Alleen lezen: een opdracht start je bij een afdeling waar je meewerkt.</Txt>}
            {items === null && !error && <Txt tone="muted">Laden…</Txt>}
            {error && <Notice>Kon de opdrachten niet laden. Trek omlaag om opnieuw te proberen.</Notice>}
          </ListHead>
        }
        ListEmptyComponent={items && !error ? <Txt tone="muted">Nog geen opdrachten.</Txt> : undefined}
        ListFooterComponent={more ? <View style={{ paddingTop: space.sm }}><Button title={busy ? 'Laden…' : 'Oudere opdrachten'} variant="ghost" disabled={busy} onPress={() => void load(page + 1)} /></View> : undefined}
        renderItem={({ item }) => <RunCard run={item} />}
      />
    </Screen>
  )
}
