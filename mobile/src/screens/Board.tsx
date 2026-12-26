import * as Linking from 'expo-linking'
import { View } from 'react-native'
import { space } from '../lib/theme'
import { stamp } from './format'
import type { BoardItem } from './types'
import { Button, Card, Txt } from './ui'

const COLUMNS: [BoardItem['status'], string][] = [['idea', 'Idee'], ['busy', 'Bezig'], ['done', 'Klaar']]
const size = (bytes: number) => (bytes < 1024 ? `${bytes} bytes` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} kB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`)

/** The board of a department to read; adding and moving is done in the portal. */
export function Board({ items }: { items: BoardItem[] }) {
  if (items.length === 0) return <Txt tone="muted">Er staat nog niets op het bord.</Txt>
  return (
    <View style={{ gap: space.md }}>
      {COLUMNS.map(([status, label]) => {
        const here = items.filter((i) => i.status === status).sort((a, b) => a.position - b.position)
        if (here.length === 0) return null
        return (
          <View key={status} style={{ gap: space.sm }}>
            <Txt kind="small" tone="muted" accessibilityRole="header">{`${label} · ${here.length}`}</Txt>
            {here.map((item) => (
              <Card key={item.id}>
                <Txt style={{ fontWeight: '600' }}>{item.title}</Txt>
                {item.body && <Txt tone="soft">{item.body}</Txt>}
                {item.file && <Txt kind="small" tone="muted">{`Bestand: ${item.file.name}, ${size(item.file.size)}. Downloaden kan in het portaal.`}</Txt>}
                {item.url && /^https?:\/\//i.test(item.url) && <Button title="Open de link" variant="ghost" accessibilityLabel={`Open de link van ${item.title}`} onPress={() => void Linking.openURL(item.url!)} />}
                <Txt kind="small" tone="muted">{item.created_by ? `${item.created_by}, ${stamp(item.updated_at)}` : stamp(item.updated_at)}</Txt>
              </Card>
            ))}
          </View>
        )
      })}
      <Txt kind="small" tone="muted">Toevoegen en verplaatsen doe je in het portaal.</Txt>
    </View>
  )
}
