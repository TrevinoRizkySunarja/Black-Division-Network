import type { Text } from '../../../worlds/text'

/** The same lengths as the server checks (SiteTextRequest). */
export const MAX = { line: 160, fact: 120, intro: 800, get: 200, stepTitle: 120, stepText: 1000, need: 200 }
export const LIST = { get: { min: 3, max: 8, label: 'Wat je krijgt' }, need: { min: 1, max: 8, label: 'Wat we van je nodig hebben' } } as const
export type ListKey = keyof typeof LIST

export const same = (a: Text, b: Text) => JSON.stringify(order(a)) === JSON.stringify(order(b))
/** The parts in a fixed order, so two texts with the same words are the same. */
const order = (t: Text) => [t.line, t.facts, t.intro, t.get, t.steps.map((s) => [s.title, s.text]), t.need]

/** Without spaces at the ends, and without lines nobody filled in. */
export const tidy = (t: Text): Text => ({
  line: t.line.trim(),
  facts: t.facts.map((f) => f.trim()) as Text['facts'],
  intro: t.intro.trim(),
  get: t.get.map((g) => g.trim()),
  steps: t.steps.map((s) => ({ title: s.title.trim(), text: s.text.trim() })) as Text['steps'],
  need: t.need.map((n) => n.trim()),
})

export type Change = { label: string; was: string[]; now: string[] }

/** What a reader would see change, part by part and in the order of the page. */
export function changes(from: Text, to: Text): Change[] {
  const list: Change[] = []
  const single = (label: string, was: string, now: string) => { if (was !== now) list.push({ label, was: [was], now: [now] }) }
  single('Eerste zin', from.line, to.line)
  from.facts.forEach((f, i) => single(`Feit ${i + 1}`, f, to.facts[i]))
  single('Inleiding', from.intro, to.intro)
  for (const key of ['get', 'steps', 'need'] as const) {
    if (key === 'steps') {
      from.steps.forEach((s, i) => {
        single(`Stap ${i + 1}, titel`, s.title, to.steps[i].title)
        single(`Stap ${i + 1}, tekst`, s.text, to.steps[i].text)
      })
      continue
    }
    const gone = from[key].filter((line) => !to[key].includes(line))
    const fresh = to[key].filter((line) => !from[key].includes(line))
    if (gone.length > 0 || fresh.length > 0) list.push({ label: LIST[key].label, was: gone, now: fresh })
    else if (from[key].join('\n') !== to[key].join('\n')) list.push({ label: `${LIST[key].label}, volgorde`, was: from[key], now: to[key] })
  }
  return list
}

/** What the browser can already say: everything has to be filled in. The keys are those of the server. */
export function emptyParts(t: Text): Record<string, string> {
  const errors: Record<string, string> = {}
  const need = (key: string, value: string) => { if (!value.trim()) errors[key] = 'Dit mag niet leeg zijn.' }
  need('text.line', t.line)
  t.facts.forEach((f, i) => need(`text.facts.${i}`, f))
  need('text.intro', t.intro)
  t.get.forEach((g, i) => need(`text.get.${i}`, g))
  t.steps.forEach((s, i) => { need(`text.steps.${i}.title`, s.title); need(`text.steps.${i}.text`, s.text) })
  t.need.forEach((n, i) => need(`text.need.${i}`, n))
  return errors
}
