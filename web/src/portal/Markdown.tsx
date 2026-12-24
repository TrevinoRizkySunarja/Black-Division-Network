/** Tiny, safe markdown for reports: headings, bullets, paragraphs. React escapes all text. */
export function Markdown({ source }: { source: string }) {
  return (
    <div className="pt-prose">
      {source.split('\n').map((line, i) => {
        if (line.startsWith('# ')) return <h2 key={i}>{line.slice(2)}</h2>
        if (line.startsWith('## ')) return <h3 key={i}>{line.slice(3)}</h3>
        if (line.startsWith('- ')) return <p key={i} className="item">{line.slice(2)}</p>
        if (line.trim() === '') return null
        return <p key={i}>{line.replace(/^_|_$/g, '')}</p>
      })}
    </div>
  )
}
