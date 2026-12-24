import * as Linking from 'expo-linking'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, Share, View } from 'react-native'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { space } from '../lib/theme'
import { agendaLink } from './agenda'
import { euro, stamp } from './format'
import { Button, Card, ListHead, Notice, Refresh, Screen, Status, styles, type Tone, Txt, useListStyle } from './ui'

type Totals = { net: number; vat: number; gross: number }
type DocumentStatus = 'draft' | 'sent' | 'agreed' | 'withdrawn'
export type Proposal = {
  uuid: string
  status: DocumentStatus
  client: { company: string; contact_name: string }
  version: number
  totals: { once: Totals; month: Totals }
  valid_until: string
  agreed: { name: string; accepted_at: string } | null
  kickoff: { at: string; minutes: number } | null
}

const STATUS: Record<DocumentStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Concept', tone: 'warn' },
  sent: { label: 'Bij de klant', tone: 'signal' },
  agreed: { label: 'Akkoord', tone: 'ok' },
  withdrawn: { label: 'Ingetrokken', tone: 'muted' },
}
const amounts = (p: Proposal) =>
  [p.totals.once.net > 0 && `${euro(p.totals.once.net / 100)} eenmalig`, p.totals.month.net > 0 && `${euro(p.totals.month.net / 100)} per maand`].filter(Boolean).join(' + ')
const day = (iso: string) => iso.split('-').reverse().join('-')

/** Proposals on the phone: check the amount, fix it with a second tap, and share the link from there. */
export function DocumentsScreen() {
  const listStyle = useListStyle()
  const manage = useAuth().can('send-documents')
  const [items, setItems] = useState<Proposal[] | null>(null)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setItems((await api<{ data: Proposal[] }>('/api/documents')).data)
      setError(false)
    } catch {
      setError(true)
    } finally {
      setRefreshing(false)
    }
  }, [])
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  return (
    <Screen>
      <FlatList
        data={items ?? []}
        keyExtractor={(p) => p.uuid}
        contentContainerStyle={listStyle}
        refreshControl={<Refresh refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load() }} />}
        ListHeaderComponent={
          <ListHead label="Klanten" title="Voorstellen">
            {items === null && !error && <Txt tone="muted">Laden…</Txt>}
            {error && <Notice>Kon de voorstellen niet laden. Trek omlaag om opnieuw te proberen.</Notice>}
          </ListHead>
        }
        ListEmptyComponent={items && !error ? <Txt tone="muted">Nog geen voorstellen. Een nieuw voorstel maak je in het portaal.</Txt> : undefined}
        renderItem={({ item }) => <ProposalCard proposal={item} manage={manage} onChange={load} />}
      />
    </Screen>
  )
}

function ProposalCard({ proposal: p, manage, onChange }: { proposal: Proposal; manage: boolean; onChange: () => Promise<void> }) {
  const [asking, setAsking] = useState<'send' | 'withdraw' | null>(null)
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function act(kind: 'send' | 'withdraw' | 'link') {
    setBusy(true)
    setError(null)
    try {
      const { data } = await api<{ data: { url?: string } }>(`/api/documents/${p.uuid}/${kind}`, { method: 'POST' })
      setLink(data.url ?? null)
      if (data.url) await share(data.url)
    } catch (e) {
      // The answer may be lost while the change went through, so the list below is read again either way.
      setError(e instanceof ApiError && e.status < 500 ? e.message : 'Geen antwoord van de server. Kijk hieronder wat de stand is.')
    } finally {
      setAsking(null)
      setBusy(false)
      await onChange()
    }
  }

  async function share(url: string) {
    const message = `Hoi ${p.client.contact_name}, hier staat je voorstel: ${url}`
    await Share.share({ message }).catch(() => undefined) // closing the share sheet is not an error; the button stays
  }

  const status = STATUS[p.status]
  return (
    <Card>
      <View style={styles.split}>
        <Txt kind="heading" style={{ flexShrink: 1 }}>{p.client.company}</Txt>
        <Status tone={status.tone}>{status.label}</Status>
      </View>
      <Txt>{amounts(p)}</Txt>
      <Txt kind="small" tone="muted">Versie {p.version}, geldig tot en met {day(p.valid_until)}, excl. btw</Txt>
      {p.agreed && <Txt tone="soft">Akkoord van {p.agreed.name} op {stamp(p.agreed.accepted_at)}</Txt>}
      {p.kickoff && <Txt tone="soft">Kickoff: {stamp(p.kickoff.at)}, {p.kickoff.minutes} minuten</Txt>}
      {p.kickoff && <Button title="Voeg toe aan agenda" variant="ghost" onPress={() => void Linking.openURL(agendaLink(`Kickoff met ${p.client.company}`, p.kickoff!))} />}
      {error && <Notice>{error}</Notice>}

      {asking && (
        <View style={{ gap: space.sm }}>
          <Txt>
            {asking === 'send'
              ? `Vastzetten voor ${p.client.contact_name}: ${amounts(p)}, excl. btw. Daarna verandert deze versie niet meer.`
              : `Voorstel voor ${p.client.company} intrekken? De link van de klant werkt dan niet meer.`}
          </Txt>
          <Button title={asking === 'send' ? 'Ja, zet vast en deel' : 'Ja, trek in'} variant={asking === 'send' ? 'primary' : 'danger'} disabled={busy} onPress={() => void act(asking)} />
          <Button title="Annuleer" variant="ghost" disabled={busy} onPress={() => setAsking(null)} />
        </View>
      )}
      {manage && !asking && (
        <View style={{ gap: space.sm }}>
          {p.status === 'draft' && <Button title="Klaarzetten voor klant" onPress={() => setAsking('send')} />}
          {p.status === 'sent' && (link
            ? <Button title="Deel link" onPress={() => void share(link)} />
            : <Button title="Nieuwe link delen" variant="ghost" disabled={busy} onPress={() => void act('link')} />)}
          {(p.status === 'draft' || p.status === 'sent') && <Button title="Intrekken" variant="ghost" onPress={() => setAsking('withdraw')} />}
        </View>
      )}
    </Card>
  )
}
