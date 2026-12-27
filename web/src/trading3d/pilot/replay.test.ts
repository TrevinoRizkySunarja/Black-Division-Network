import { describe, expect, it } from 'vitest'
import measured from '../data/pilot-demo.json'
import { runs } from '../fixtures/pilot'
import { adjustingWords, asRuns, atSecond, besideHolding, changeWords, compared, paceOf, runOf } from './replay'

const run = runOf(runs, 'gewoon', 'swing', true)!

describe('the replay of the Pilot', () => {
  it('starts with the same money for both and ends on the numbers of the report', () => {
    const pace = paceOf(run.report)
    const first = atSecond(run.report, pace, 0)
    expect([first.pilot, first.holding, first.trades, first.costs]).toEqual([10000, 10000, 0, 0])
    const last = atSecond(run.report, pace, pace.length)
    expect(last).toMatchObject({ pilot: 9600, holding: 9000, trades: 5, costs: 30, done: true })
    expect(last.net).toBeCloseTo(-0.04)
  })

  it('tells nothing before its time', () => {
    const pace = paceOf(run.report)
    for (let s = 0; s < pace.length; s += 0.1) {
      const now = atSecond(run.report, pace, s)
      now.reviews.forEach((r) => expect(r.ts).toBeLessThanOrEqual(now.ts))
      now.changes.forEach((c) => expect(c.ts).toBeLessThanOrEqual(now.ts))
    }
  })

  it('stands still for a moment at a change, so it can be read', () => {
    const pace = paceOf(run.report)
    const at = pace.stops[0]
    expect(at.ts).toBe(1600)
    expect(atSecond(run.report, pace, at.from + 0.1).ts).toBe(1600)
    expect(atSecond(run.report, pace, at.to - 0.1).ts).toBe(1600)
    expect(atSecond(run.report, pace, at.to + 0.5).ts).toBeGreaterThan(1600)
  })

  it('time only goes forward', () => {
    const pace = paceOf(run.report)
    let last = -1
    for (let s = 0; s <= pace.length; s += 0.05) { const { ts } = atSecond(run.report, pace, s); expect(ts).toBeGreaterThanOrEqual(last); last = ts }
  })

  it('says what changed in words, and calls a token a token', () => {
    const words = changeWords(run.report.reviews[1].changes[0])
    expect(words.title).toBe('Andere regel op SPYx/USD (aandelen-token, geen aandeel)')
    expect(words.from).toBe('EMA-trend')
    expect(words.to).toBe('Inside bar met de trend')
    expect(words.state).toBe('Doorgevoerd')
    const asked = runOf(runs, 'gewoon', 'swing', false)!.report.reviews[1].changes[0]
    expect(changeWords(asked).state).toBe('Voorstel, wacht op een mens')
  })

  it('also says it when adjusting made things worse', () => {
    expect(compared(runs, run)).toMatch(/−2,0%.*slechter/)
  })

  it('counts over all positions what adjusting did, whatever the runs say', () => {
    const pair = (self: number, asked: number, risk: 'voorzichtig' | 'gewoon' | 'ruim') => [true, false].map((adjust) => ({ ...run, risk, adjust, report: { ...run.report, net_return: adjust ? self : asked } }))
    expect(adjustingWords([...pair(-0.04, -0.02, 'voorzichtig'), ...pair(-0.04, -0.02, 'gewoon'), ...pair(0.01, 0, 'ruim')])).toBe('In deze oefening hielp het meestal niet: in 2 van de 3 standen kwam hij lager uit dan met alleen voorstellen.')
    // the other way round it stays a count, not a promise
    expect(adjustingWords([...pair(0.02, 0.01, 'gewoon')])).toBe('In deze oefening kwam hij in 1 van de 1 standen hoger uit dan met alleen voorstellen. Dat kan toeval zijn.')
    expect(adjustingWords([...pair(0.01, 0.01, 'gewoon')])).toBe('In deze oefening maakte het geen duidelijk verschil.')
    expect(adjustingWords([run])).toBe('')
  })

  it('says why he lost less than holding, and only when that is so', () => {
    const with_ = (net_return: number, benchmark_return: number) => besideHolding({ ...run.report, net_return, benchmark_return })
    expect(with_(-0.02, -0.1)).toMatch(/buiten een dalende markt/)
    expect(with_(-0.12, -0.1)).toBe('')
    expect(with_(0.12, 0.1)).toBe('')
  })
})

describe('the measured runs', () => {
  const all = asRuns(measured)
  it('hold every position of the three controls', () => {
    expect(all).toHaveLength(12)
    for (const risk of ['voorzichtig', 'gewoon', 'ruim'] as const) for (const style of ['swing', 'position'] as const) for (const adjust of [true, false]) expect(runOf(all, risk, style, adjust), `${risk} ${style} ${adjust}`).toBeDefined()
  })
  it.each(asRuns(measured).map((r) => [`${r.risk} ${r.style} ${r.adjust}`, r] as const))('%s plays to its end', (_, r) => {
    const pace = paceOf(r.report)
    const last = atSecond(r.report, pace, pace.length)
    // rounded to whole euros in the curve
    expect(Math.abs(last.pilot - r.report.equity)).toBeLessThan(2)
    expect(last.net).toBe(r.report.net_return)
    expect(last.reviews.length).toBe(r.report.reviews.length)
    expect(pace.length).toBeGreaterThan(8)
    expect(pace.length).toBeLessThan(30)
    r.report.reviews.flatMap((v) => v.changes).forEach((c) => {
      const w = changeWords(c)
      expect(`${w.from} ${w.to}`).not.toMatch(/undefined|\[object|_/)
    })
  })
  it('the page says what adjusting did in these runs, by its own count', () => {
    const worse = all.filter((r) => r.adjust && r.report.net_return < runOf(all, r.risk, r.style, false)!.report.net_return - 0.0005).length
    const better = all.filter((r) => r.adjust && r.report.net_return > runOf(all, r.risk, r.style, false)!.report.net_return + 0.0005).length
    if (worse > better) expect(adjustingWords(all)).toContain(`${worse} van de 6 standen kwam hij lager uit`)
    else expect(adjustingWords(all)).not.toMatch(/hielp het meestal niet/)
  })
  it('a run without a proper report is left out instead of drawn', () => {
    expect(asRuns({ runs: [{ risk: 'gewoon', style: 'swing', adjust: true, report: { equity_curve: [] } }] })).toEqual([])
    expect(asRuns(null)).toEqual([])
  })
})
