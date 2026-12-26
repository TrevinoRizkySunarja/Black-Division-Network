import { useCallback, useEffect, useState } from 'react'
import { allPages } from './allPages'
import { useAuth } from './auth'
import { KnowledgeEditor } from './KnowledgeEditor'
import type { Knowledge } from './types'
import { PageHeader } from './ui'

/** General knowledge, for every department and for the chat. What belongs to one department stands in its section. */
export function KnowledgePage() {
  const { user, can } = useAuth()
  const [entries, setEntries] = useState<Knowledge[]>([])

  const load = useCallback(() => allPages<Knowledge>('/api/knowledge').then((r) => setEntries(r.data.filter((k) => !k.department))), [])
  useEffect(() => {
    void load()
  }, [load])

  return (
    <section>
      <PageHeader label="Gedeeld geheugen" title="Kennisbank" sub="De chatbot antwoordt alleen met wat hier staat. Kennis van één afdeling staat bij die afdeling, onder Kennis." />
      {user && <KnowledgeEditor entries={entries} canEdit={can('manage-knowledge')} onChanged={load} />}
    </section>
  )
}
