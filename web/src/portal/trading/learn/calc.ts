/** The sums behind the calculators. A share is a fraction (0.01 is 1%); null means that there is nothing to work out. */
type N = number | null

/** "1.234,56" and "1234.56" are the same number. A dot before exactly three figures is a thousand, unless the number starts with 0. */
export function parseNumber(text: string): N {
  let t = text.replace(/[\s€$%\u00a0]/g, '')
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null
}
const above = (...values: N[]) => values.every((v) => v !== null && Number.isFinite(v) && v > 0)

/** How many pieces to take, so that a trade that hits its stop costs `risk` of the account, both fees included. */
export function positionSize({ account, risk, entry, stop, fee }: { account: N; risk: N; entry: N; stop: N; fee: N }) {
  if (!above(account, risk, entry, stop) || fee === null || fee < 0 || fee >= 1 || risk! > 1 || entry === stop) return null
  const perPiece = Math.abs(entry! - stop!) + fee * (entry! + stop!)
  const wanted = (account! * risk!) / perPiece
  // Without borrowed money the whole purchase, with its fee, has to fit in the account.
  const most = account! / (entry! * (1 + fee))
  const pieces = Math.min(wanted, most)
  return { side: stop! < entry! ? ('long' as const) : ('short' as const), perPiece, pieces, value: pieces * entry!, atRisk: pieces * perPiece, capped: wanted > most }
}

/** Buying and selling again at an unchanged price: what is gone, and how far the price has to move to get it back. */
export function costs({ amount, fee, spread, trades }: { amount: N; fee: N; spread: N; trades: N }) {
  if (!above(amount) || fee === null || fee < 0 || fee >= 1 || spread === null || spread < 0 || spread >= 1 || trades === null || trades < 0) return null
  const half = spread / 2
  const kept = ((1 - half) * (1 - fee)) / ((1 + half) * (1 + fee))
  const once = amount! * (1 - kept)
  return { breakEven: 1 / kept - 1, once, month: once * trades }
}

/** What a trade can win against what it can lose, and how often it has to win to end at zero. Per piece. */
export function riskReward({ entry, stop, target, fee }: { entry: N; stop: N; target: N; fee: N }) {
  if (!above(entry, stop, target) || fee === null || fee < 0 || fee >= 1 || entry === stop) return null
  const side = stop! < entry! ? 'long' : 'short'
  const move = side === 'long' ? target! - entry! : entry! - target!
  if (move <= 0) return null
  const risk = Math.abs(entry! - stop!)
  const win = move - fee * (entry! + target!)
  const loss = risk + fee * (entry! + stop!)
  return { side, ratio: move / risk, win, loss, needed: win > 0 ? loss / (loss + win) : null }
}

/** The gain that brings the money back after losing `loss` of it. */
export const lossRecovery = (loss: N): N => (loss === null || loss < 0 || loss >= 1 ? null : loss / (1 - loss))
/** What is gone after `times` losses in a row, each of them `risk` of what is left. */
export const streak = (risk: N, times: N): N => (risk === null || risk < 0 || risk >= 1 || times === null || times < 0 || !Number.isInteger(times) ? null : 1 - (1 - risk) ** times)
