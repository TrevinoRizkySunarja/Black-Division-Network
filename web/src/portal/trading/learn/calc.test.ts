import { describe, expect, it } from 'vitest'
import { costs, lossRecovery, parseNumber, positionSize, riskReward, streak } from './calc'

it('reads numbers the Dutch way', () => {
  expect(['1.234,56', '1234.56', '0,25', '0.005', '10.000', ' € 1 500 ', '-3', '', 'abc', '1,2,3', '1.2.3'].map(parseNumber))
    .toEqual([1234.56, 1234.56, 0.25, 0.005, 10000, 1500, -3, null, null, null, null])
})

describe('position size', () => {
  it('loses exactly the risk at the stop, costs included', () => {
    const r = positionSize({ account: 10_000, risk: 0.01, entry: 100, stop: 95, fee: 0.0025 })!
    // per piece: 5 to the stop, plus 0.25% of 100 and of 95
    expect(r.perPiece).toBeCloseTo(5.4875, 10)
    expect(r.pieces).toBeCloseTo(100 / 5.4875, 8)
    expect(r.pieces * (100 - 95) + r.pieces * (100 + 95) * 0.0025).toBeCloseTo(100, 8)
    expect(r.capped).toBe(false)
  })
  it('works for a short, where the stop is above the entry', () => {
    const r = positionSize({ account: 5000, risk: 0.02, entry: 50, stop: 52, fee: 0 })!
    expect(r.side).toBe('short')
    expect(r.pieces).toBeCloseTo(50, 10)
  })
  it('never spends more than there is, and then says what is really at risk', () => {
    const r = positionSize({ account: 1000, risk: 0.02, entry: 100, stop: 99.5, fee: 0 })!
    expect(r.capped).toBe(true)
    expect(r.value).toBeCloseTo(1000, 8)
    expect(r.atRisk).toBeCloseTo(5, 8)
  })
  it('gives nothing for a stop on the entry or a missing number', () => {
    expect(positionSize({ account: 1000, risk: 0.01, entry: 10, stop: 10, fee: 0 })).toBeNull()
    expect(positionSize({ account: 1000, risk: 0.01, entry: null, stop: 10, fee: 0 })).toBeNull()
    expect(positionSize({ account: 0, risk: 0.01, entry: 10, stop: 9, fee: 0 })).toBeNull()
  })
})

describe('costs', () => {
  it('finds the move that pays back exactly what a round trip costs', () => {
    const r = costs({ amount: 1000, fee: 0.0025, spread: 0.0005, trades: 20 })!
    expect(r.breakEven).toBeCloseTo(0.00551, 4)
    // buy at the ask with a fee, sell after that move at the bid with a fee: the money is back
    const pieces = 1000 / (100 * 1.00025 * 1.0025)
    expect(pieces * 100 * (1 + r.breakEven) * 0.99975 * 0.9975).toBeCloseTo(1000, 8)
    expect(r.month).toBeCloseTo(r.once * 20, 10)
    expect(r.once).toBeCloseTo(1000 * (1 - (0.99975 * 0.9975) / (1.00025 * 1.0025)), 8)
  })
  it('is nothing without costs, and refuses impossible ones', () => {
    expect(costs({ amount: 1000, fee: 0, spread: 0, trades: 5 })!.breakEven).toBe(0)
    expect(costs({ amount: 1000, fee: 1, spread: 0, trades: 5 })).toBeNull()
  })
})

describe('risk and reward', () => {
  it('turns 1 against 2 into a third of the trades', () => {
    const r = riskReward({ entry: 100, stop: 95, target: 110, fee: 0 })!
    expect(r.ratio).toBe(2)
    expect(r.needed).toBeCloseTo(1 / 3, 10)
  })
  it('needs more wins with costs, and breaks even exactly there', () => {
    const r = riskReward({ entry: 100, stop: 95, target: 110, fee: 0.0025 })!
    expect(r.needed).toBeGreaterThan(1 / 3)
    expect(r.needed! * r.win - (1 - r.needed!) * r.loss).toBeCloseTo(0, 10)
    expect(r.win).toBeCloseTo(10 - 0.525, 10)
    expect(r.loss).toBeCloseTo(5 + 0.4875, 10)
  })
  it('reads a short, and refuses a target on the wrong side or one that the costs eat', () => {
    expect(riskReward({ entry: 100, stop: 105, target: 90, fee: 0 })).toMatchObject({ side: 'short', ratio: 2 })
    expect(riskReward({ entry: 100, stop: 95, target: 90, fee: 0 })).toBeNull()
    expect(riskReward({ entry: 100, stop: 95, target: 100.1, fee: 0.0025 })!.needed).toBeNull()
  })
})

describe('getting a loss back', () => {
  it('is harder than losing it', () => {
    expect(lossRecovery(0.5)).toBeCloseTo(1, 12)
    expect(lossRecovery(0.1)).toBeCloseTo(0.1111, 4)
    expect(lossRecovery(0)).toBe(0)
    expect(lossRecovery(1)).toBeNull()
    expect(lossRecovery(null)).toBeNull()
  })
  it('adds up a losing streak on what is left', () => {
    expect(streak(0.02, 10)).toBeCloseTo(1 - 0.98 ** 10, 12)
    expect(streak(0.02, 2.5)).toBeNull()
  })
})
