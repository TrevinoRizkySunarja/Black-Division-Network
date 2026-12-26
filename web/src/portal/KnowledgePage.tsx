import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { useAuth } from './auth'
import { KnowledgeEditor } from './KnowledgeEditor'
import type { Knowledge, Paginated } from './types'
import { PageHeader } from './ui'

/** General knowledge, for every department and for the chat. What belongs to one department stands in its section. */
export function KnowledgePage() {
  const canEdit = useAuth().can('manage-knowledge')
  const [entries, setEntries] = useState<Knowledge[]>([])

  const load = useCallback(() => apiFetch<Paginated<Knowledge>>('/api/knowledge').then((r) => setEntries(r.data.filter((k) => !k.department))), [])
  useEffect(() => {
    void load()
  }, [load])

  return (
    <section>
      <PageHeader label="Gedeeld geheugen" title="Kennisbank" sub="De chatbot antwoordt alleen met wat hier staat. Kennis van één afdeling staat bij die afdeling, onder Kennis." />
      <KnowledgeEditor entries={entries} canEdit={canEdit} onChanged={load} />
    </section>
  )
}
