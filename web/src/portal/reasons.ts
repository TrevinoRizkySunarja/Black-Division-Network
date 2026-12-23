/** Reasons and risk flags come from the API in English; show them in Dutch. */
const LABELS: Record<string, string> = {
  'low confidence': 'lage zekerheid',
  'agents unavailable': 'agents niet bereikbaar',
  'agents unavailable, write reply manually': 'agents niet bereikbaar, schrijf zelf een antwoord',
  'message limit reached': 'berichtlimiet bereikt',
  'reply to contact form': 'antwoord op contactformulier',
  refund: 'terugbetaling',
  returns: 'wil iets retourneren',
  complaint: 'klacht',
  personal_data: 'persoonsgegevens',
  legal: 'juridisch',
  angry: 'boos',
  asks_for_human: 'wil een mens spreken',
  ungrounded: 'getal niet in kennisbank',
  system: 'systeemfout',
}

export function reasonLabel(reason: string | null): string | null {
  if (reason === null) return null
  const label = (key: string) => (Object.hasOwn(LABELS, key) ? LABELS[key] : undefined)
  if (label(reason)) return label(reason)!
  const asked = reason.match(/^asked (\d+) times without an answer$/)
  if (asked) return `${asked[1]} keer gevraagd zonder antwoord`
  if (reason.includes(',')) return reason.split(',').map((part) => label(part.trim()) ?? part.trim()).join(', ')
  return reason
}
