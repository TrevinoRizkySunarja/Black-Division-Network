import { View } from 'react-native'
import { mono, radius, space, useTheme } from '../lib/theme'
import { Txt } from './ui'

const inline = (text: string) =>
  text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/\[(.+?)\]\((.+?)\)/g, '$1 ($2)')

type Block = { kind: 'heading' | 'bullet' | 'numbered' | 'text' | 'code'; text: string }

function parse(source: string): Block[] {
  const blocks: Block[] = []
  let code: string[] | null = null
  for (const raw of source.split('\n')) {
    if (/^\s*```/.test(raw)) {
      if (code) blocks.push({ kind: 'code', text: code.join('\n') })
      code = code ? null : []
      continue
    }
    if (code) {
      code.push(raw)
      continue
    }
    const line = raw.trim().replace(/^(>\s*)+/, '') // a quote reads as a normal line
    // Skip blanks, horizontal rules and the ruler under a table head.
    if (!line || /^[-*_]{3,}$/.test(line) || /^\|?[\s:|-]+\|[\s:|-]*$/.test(line)) continue
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    const bullet = /^[-*]\s+(.*)$/.exec(line)
    const numbered = /^(\d+)[.)]\s+(.*)$/.exec(line)
    const task = /^\[([ xX])\]\s+(.*)$/.exec(bullet?.[1] ?? '')
    if (heading) blocks.push({ kind: 'heading', text: inline(heading[1]) })
    else if (task) blocks.push({ kind: 'bullet', text: `${task[1] === ' ' ? '☐' : '☑'} ${inline(task[2])}` })
    else if (bullet) blocks.push({ kind: 'bullet', text: `▸ ${inline(bullet[1])}` })
    else if (numbered) blocks.push({ kind: 'numbered', text: `${numbered[1]}. ${inline(numbered[2])}` })
    else if (line.startsWith('|')) blocks.push({ kind: 'text', text: inline(line.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim()).join(' · ')) })
    else blocks.push({ kind: 'text', text: inline(line) })
  }
  if (code) blocks.push({ kind: 'code', text: code.join('\n') }) // a fence that was never closed still shows its text
  return blocks
}

/** Just enough markdown for workflows and team results: headings, lists, tables as lines, code and paragraphs. */
export function Markdown({ source }: { source: string }) {
  const { c } = useTheme()
  return (
    <View style={{ gap: space.sm }}>
      {parse(source).map((b, i) => {
        if (b.kind === 'heading') {
          return (
            <Txt key={i} kind="heading" accessibilityRole="header" selectable style={{ marginTop: i === 0 ? 0 : space.md }}>
              {b.text}
            </Txt>
          )
        }
        if (b.kind === 'code') {
          return (
            <Txt key={i} kind="small" selectable style={{ ...mono, backgroundColor: c.raised, borderRadius: radius.control, padding: space.md }}>
              {b.text}
            </Txt>
          )
        }
        return (
          <Txt key={i} tone="soft" selectable style={b.kind === 'text' ? undefined : { paddingLeft: space.sm }}>
            {b.text}
          </Txt>
        )
      })}
    </View>
  )
}
