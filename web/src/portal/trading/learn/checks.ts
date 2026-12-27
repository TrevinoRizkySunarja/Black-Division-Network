import type { Assignment, Check } from '../types'
import { parseNumber } from './calc'

export type Answer = 'yes' | 'no' | 'unknown'
export type Outcome = { level: 'open' | 'many' | 'some' | 'unknown' | 'none'; title: string; text: string; bad: Check[]; unknown: Check[]; left: number }

/** Adds up the answers of the rug pull checker. It can find warnings; it can never say that something is all right. */
export function judge(checks: Check[], answers: Partial<Record<string, Answer>>): Outcome {
  const left = checks.filter((c) => !answers[c.key]).length
  const bad = checks.filter((c) => answers[c.key] === c.bad).sort((a, b) => b.weight - a.weight)
  const unknown = checks.filter((c) => answers[c.key] === 'unknown').sort((a, b) => b.weight - a.weight)
  const sum = (list: Check[]) => list.reduce((n, c) => n + c.weight, 0)
  const heavy = bad.some((c) => c.weight === 3)
  const found = { bad, unknown, left }
  // One heavy signal is enough; for the rest of the list there is no need to wait.
  if (heavy || sum(bad) >= 4) return { ...found, level: 'many', title: 'Zware waarschuwing', text: 'Deze antwoorden passen bij hoe een rug pull begint. Wie hier geld in stopt, moet ervan uitgaan dat het weg kan zijn.' }
  if (left > 0) return { ...found, level: 'open', title: left === 1 ? 'Nog 1 vraag' : `Nog ${left} vragen`, text: 'De uitslag komt als alles is beantwoord. Een zware waarschuwing zie je meteen.' }
  if (bad.length > 0) return { ...found, level: 'some', title: 'Er zijn waarschuwingen', text: 'Zoek eerst uit waarom dit zo is. Eén signaal bewijst niets, maar het is ook niet voor niets een signaal.' }
  if (sum(unknown) >= Math.max(3, sum(checks) * 0.2)) return { ...found, level: 'unknown', title: 'Je weet te weinig', text: 'Er zijn geen signalen gevonden, maar te veel antwoorden ontbreken. Wat een project niet laat zien, telt als een waarschuwing.' }
  return { ...found, level: 'none', title: 'Geen signalen uit deze lijst', text: 'Dat bewijst niets. Een rug pull kan ook zonder deze signalen, en een project kan morgen veranderen.' }
}

/** Is this the right answer? Null for an open assignment: there the reader compares it with the explanation. */
export function isRight(a: Assignment, given: string): boolean | null {
  if (a.kind === 'open' || a.answer === undefined) return null
  if (a.kind === 'choice') return typeof a.answer === 'number' ? a.options?.[a.answer] === given : a.answer === given
  const [mine, right] = [parseNumber(given), typeof a.answer === 'number' ? a.answer : parseNumber(a.answer)]
  return mine !== null && right !== null && Math.abs(mine - right) <= (a.tolerance ?? 0) + 1e-9
}
/** The right answer in words. */
export const rightAnswer = (a: Assignment) =>
  a.kind === 'choice' && typeof a.answer === 'number' ? (a.options?.[a.answer] ?? '') : typeof a.answer === 'number' ? new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 6 }).format(a.answer) : (a.answer ?? '')
