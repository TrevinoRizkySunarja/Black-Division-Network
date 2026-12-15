/** Tiny, safe markdown for reports: headings, bullets, paragraphs. React escapes all text. */
export function Markdown({ source }: { source: string }) {
  return (
    <div className="space-y-2">
      {source.split('\n').map((line, i) => {
        if (line.startsWith('# ')) return <h2 key={i} className="text-xl font-bold">{line.slice(2)}</h2>
        if (line.startsWith('## ')) return <h3 key={i} className="mt-4 font-semibold">{line.slice(3)}</h3>
        if (line.startsWith('- ')) return <p key={i} className="pl-4 before:mr-2 before:text-signal before:content-['▸']">{line.slice(2)}</p>
        if (line.trim() === '') return null
        return <p key={i} className="text-muted">{line.replace(/^_|_$/g, '')}</p>
      })}
    </div>
  )
}
