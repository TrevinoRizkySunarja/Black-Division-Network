import { describe, expect, it } from 'vitest'
import { CONTENT, LAB_RULES, type WorldContent } from './content'
import { ROLES, WORLDS, type WorldKey } from './worlds'

const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
const everything = (c: WorldContent) =>
  [c.line, c.status, ...c.facts, c.intro, ...c.get, ...c.steps.flatMap((s) => [s.title, s.text]), ...Object.values(c.team), c.example.title, c.example.body, ...c.need, ...c.never].join('\n')
const entries = Object.entries(CONTENT) as [WorldKey, WorldContent][]

describe('content of the nine worlds', () => {
  it('has one entry per world', () => {
    expect(Object.keys(CONTENT).sort()).toEqual(WORLDS.map((w) => w.key).sort())
  })

  it.each(entries)('%s has the agreed shape and depth', (_key, c) => {
    expect(c.facts).toHaveLength(3)
    // the three facts float in the 3D scene, so they must fit on a phone
    c.facts.forEach((f) => expect(f.length, f).toBeLessThanOrEqual(60))
    expect(words(c.line), c.line).toBeLessThanOrEqual(16)
    expect(words(c.intro)).toBeGreaterThanOrEqual(35)
    expect(c.get.length).toBeGreaterThanOrEqual(5)
    expect(c.get.length).toBeLessThanOrEqual(7)
    expect(c.steps.map((s) => s.image)).toEqual([1, 2, 3])
    c.steps.forEach((s) => {
      expect(words(s.text), s.title).toBeGreaterThanOrEqual(40)
      expect(words(s.text), s.title).toBeLessThanOrEqual(70)
    })
    expect(words(c.example.body)).toBeGreaterThanOrEqual(80)
    expect(words(c.example.body)).toBeLessThanOrEqual(150)
    expect(c.need.length).toBeGreaterThanOrEqual(3)
    expect(c.never.length).toBeGreaterThanOrEqual(3)
  })

  it.each(entries)('%s gives every role one sentence of its own', (_key, c) => {
    expect(Object.keys(c.team).sort()).toEqual(ROLES.map((r) => r.key).sort())
    Object.values(c.team).forEach((s) => expect(s.match(/[.!?](\s|$)/g), s).toHaveLength(1))
  })

  it('never repeats a role sentence between worlds', () => {
    const all = entries.flatMap(([, c]) => Object.values(c.team))
    expect(new Set(all).size).toBe(all.length)
  })

  it('states honestly what runs and what is new', () => {
    for (const { key, forSale } of WORLDS) {
      expect(CONTENT[key].status).toBe(
        key === 'chatbots' ? 'Draait' : forSale ? 'Nieuw: we nemen de eerste opdrachten aan' : 'Eigen lab, niet te koop. Papier, geen echt geld, geen advies',
      )
    }
  })

  it('marks every made-up example', () => {
    for (const { key, forSale } of WORLDS) {
      if (forSale) expect(CONTENT[key].example.title).toMatch(/^Voorbeeld: .*verzonnen/)
      else expect(CONTENT[key].example.title).toMatch(/^Eigen meting/)
    }
  })

  it('offers nothing in trading and quotes the loss as measured', () => {
    const text = everything(CONTENT.trading)
    expect(text).not.toMatch(/kennismaking|offerte|abonnement|opdrachtgever|voor klanten|prijs na|meld je aan/i)
    // docs/trading-rule-study.md, "Last 10 days", 3×, 30 min
    for (const figure of ['41', '€ 880', '€ 1.000', '3,0%', '63,0%']) expect(CONTENT.trading.example.body.replaceAll('\u00a0', ' ')).toContain(figure)
    expect(LAB_RULES).toHaveLength(6)
  })

  it.each(entries)('%s makes no banned claims and reads as plain Dutch', (key, c) => {
    const text = everything(c)
    expect(text).not.toMatch(/gegarandeerd|nummer 1|onze klanten|tevreden klant|bewezen resultaat|winstgevend|100\s?%|altijd winst/i)
    expect(text).not.toMatch(/—|–|revolutionair|naadloos|cutting|next level|ontzorg|innovatie|oplossing op maat|state of the art|game.?changer/i)
    // an amount must not break after the euro sign
    expect(text).not.toMatch(/€ /)
    if (key !== 'chatbots') expect(text).not.toMatch(/per maand €|€\s?\d+ per maand/)
  })
})
