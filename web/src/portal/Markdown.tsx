import type { ReactNode } from 'react'
import './worlds.css'

/**
 * Small, safe markdown for reports, workflows and what a team made: headings, lists, tables, quotes, code, bold,
 * italic and web links. React escapes all text, and a link that is not http(s) stays text.
 * `level` is the heading a single # becomes, so the outline of the page stays right.
 */
export function Markdown({ source, level = 2 }: { source: string; level?: 2 | 3 | 4 }) {
  return <div className="pt-prose">{blocks(source.split(/\r?\n/), level)}</div>
}

const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
const FENCE = /^\s*(```|~~~)/
const HEADING = /^(#{1,6})\s+(.*?)\s*#*$/
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/
const DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))

function blocks(lines: string[], level: number): ReactNode[] {
  const out: ReactNode[] = []
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]
    const key = i

    if (FENCE.test(line)) {
      const code: string[] = []
      for (i++; i < lines.length && !FENCE.test(lines[i]); i++) code.push(lines[i])
      i++
      out.push(<pre key={key} tabIndex={0}><code>{code.join('\n')}</code></pre>)
      continue
    }

    const heading = line.match(HEADING)
    if (heading) {
      const Tag = `h${Math.min(6, level + heading[1].length - 1)}` as 'h2'
      out.push(<Tag key={key} data-size={Math.min(3, heading[1].length)}>{inline(heading[2])}</Tag>)
      i++
      continue
    }

    if (RULE.test(line)) {
      out.push(<hr key={key} />)
      i++
      continue
    }

    if (line.includes('|') && lines[i + 1]?.includes('-') && DIVIDER.test(lines[i + 1])) {
      const head = cells(line)
      const rows: string[][] = []
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) rows.push(cells(lines[i]))
      out.push(
        <div key={key} className="table" role="region" aria-label="Tabel" tabIndex={0}>
          <table>
            <thead><tr>{head.map((c, n) => <th key={n} scope="col">{inline(c)}</th>)}</tr></thead>
            <tbody>{rows.map((r, n) => <tr key={n}>{head.map((_, m) => <td key={m}>{inline(r[m] ?? '')}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      )
      continue
    }

    if (/^\s*>/.test(line)) {
      const quote: string[] = []
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*>\s?/, ''))
      out.push(<blockquote key={key}>{blocks(quote, level)}</blockquote>)
      continue
    }

    const item = line.match(ITEM)
    if (item) {
      const ordered = /\d/.test(item[2])
      const items: { text: string; deep: boolean }[] = []
      for (; i < lines.length; i++) {
        const next = lines[i].match(ITEM)
        if (next && (/\d/.test(next[2]) === ordered || next[1].length > item[1].length)) items.push({ text: next[3], deep: next[1].length > item[1].length })
        // An indented line without a mark still belongs to the item above it.
        else if (!next && /^\s{2,}\S/.test(lines[i]) && !FENCE.test(lines[i])) items[items.length - 1].text += ` ${lines[i].trim()}`
        else break
      }
      const children = items.map((it, n) => <li key={n} className="item" data-deep={it.deep || undefined}>{inline(it.text)}</li>)
      out.push(ordered ? <ol key={key} start={parseInt(item[2], 10)}>{children}</ol> : <ul key={key}>{children}</ul>)
      continue
    }

    if (line.trim() !== '') out.push(<p key={key}>{inline(line.trim())}</p>)
    i++
  }
  return out
}

const INLINE = /(`[^`]+`)|\*\*(.+?)\*\*|(?<![\w*])\*(?!\s)([^*]+?)\*(?!\w)|(?<!\w)_(?!\s)([^_]+?)_(?!\w)|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  let from = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > from) out.push(text.slice(from, m.index))
    const key = m.index
    if (m[1]) out.push(<code key={key}>{m[1].slice(1, -1)}</code>)
    else if (m[2]) out.push(<strong key={key}>{inline(m[2])}</strong>)
    else if (m[3] ?? m[4]) out.push(<em key={key}>{inline(m[3] ?? m[4])}</em>)
    else out.push(<a key={key} href={m[6]} target="_blank" rel="noopener noreferrer">{m[5]}</a>)
    from = m.index + m[0].length
  }
  if (from < text.length) out.push(text.slice(from))
  return out
}
