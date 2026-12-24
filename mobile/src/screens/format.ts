// Dutch number formatting, hand-rolled so Hermes on the phone and Node in Jest print exactly the same text.

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** Euro amount from a decimal string or number: "€ 10.123,45", "€ -4,00". */
export function euro(value: string | number): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  const [int, dec] = Math.abs(n).toFixed(2).split('.')
  const sign = n < 0 && `${int}${dec}` !== '000' ? '-' : ''
  return `€ ${sign}${group(int)},${dec}`
}

/** A fraction as a percentage with at most one decimal: 0.012 → "1,2%", 0.5 → "50%". */
export function pct(fraction: number): string {
  const v = Math.round(fraction * 1000) / 10
  return `${String(v).replace('.', ',')}%`
}

/** A size such as "0.05000000" without trailing zeros: "0,05". */
export function amount(value: string): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return value
  return n.toFixed(8).replace(/\.?0+$/, '').replace('.', ',')
}

const two = (n: number) => String(n).padStart(2, '0')

/** Local time "14:05". */
export function clock(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${two(d.getHours())}:${two(d.getMinutes())}`
}

/** "14:05" today, "22-12 14:05" on any other day. */
export function since(iso: string): string {
  return new Date(iso).toDateString() === new Date().toDateString() ? clock(iso) : stamp(iso)
}

/** Local date and time "22-12 14:05". */
export function stamp(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${two(d.getDate())}-${two(d.getMonth() + 1)} ${clock(iso)}`
}
