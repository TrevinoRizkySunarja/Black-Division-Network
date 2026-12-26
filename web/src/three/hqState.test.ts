import { describe, expect, it } from 'vitest'
import { agentPlace } from './hq/agentPlace'
import { DECKS, DEPARTMENTS, TOWER_HEIGHTS, towerPosition } from './layout'
import { agentIntensity, defaultHQState, rampAt, towerStatus, type AgentDot } from './hq/state'
import { buildPlainBase } from './hq/model'

const dot = (p: Partial<AgentDot>): AgentDot => ({
  key: 'x', name: 'X', status: 'ready', enabled: true, locked: false, ...p,
})

describe('hq state', () => {
  it('towerStatus puts missing tools first, then running, then ready', () => {
    expect(towerStatus(undefined)).toBe('ready')
    expect(towerStatus([dot({}), dot({ status: 'running' }), dot({ status: 'needs_tool' })])).toBe('needs_tool')
    expect(towerStatus([dot({}), dot({ status: 'running' })])).toBe('running')
    expect(towerStatus([dot({})])).toBe('ready')
  })

  it('towerStatus ignores switched-off agents, and is off when none are on', () => {
    expect(towerStatus([dot({ status: 'needs_tool', enabled: false }), dot({ status: 'running' })])).toBe('running')
    expect(towerStatus([dot({ enabled: false })])).toBe('off')
  })

  it('agentIntensity dims a switched-off agent', () => {
    expect(agentIntensity(dot({ enabled: false }))).toBeLessThan(agentIntensity(dot({})))
  })

  it('rampAt lights items in order and reaches the ends', () => {
    expect(rampAt(0, 0, 8)).toBe(0)
    expect(rampAt(1, 7, 8)).toBe(1)
    expect(rampAt(0.5, 3, 8)).toBe(1)
    expect(rampAt(0.5, 4, 8)).toBe(0)
  })

  it('defaultHQState is dark and closed', () => {
    expect(defaultHQState).toMatchObject({ toolsLit: 0, coreFlow: 0, dawn: 0, focus: null, openness: 0 })
  })
})

describe('the base without its model', () => {
  it('still has every module with all its decks', () => {
    const g = buildPlainBase()
    for (const v of g.attributes.position.array) if (!Number.isFinite(v)) throw new Error('bad vertex')
    expect(g.attributes.aLight.count).toBe(g.attributes.position.count)
    const ids = g.attributes.aId.array
    const seen = new Set<string>()
    for (let i = 0; i < ids.length; i += 4) if (ids[i] < 9) seen.add(`${ids[i]} ${ids[i + 1]}`)
    expect(seen.size).toBe(DEPARTMENTS.length * DECKS)
  })
})

describe('agentPlace', () => {
  it('stands every agent of every module on its own spot, on the deck and in the module', () => {
    const lift = [0, 0.8, 1.6, 2.4]
    for (const { key } of DEPARTMENTS) {
      const [tx, ground, tz] = towerPosition(key)
      const spots = Array.from({ length: 6 }, (_, i) => agentPlace(key, i, 6, lift))
      for (const p of spots) {
        expect(Math.hypot(p.x - tx, p.z - tz)).toBeLessThan(0.95)
        expect(p.y).toBeGreaterThan(ground)
        expect(p.y).toBeLessThan(ground + TOWER_HEIGHTS[key] + lift[DECKS - 1])
        expect(p.shown).toBe(1)
      }
      for (let i = 0; i < 6; i++) {
        for (let j = i + 1; j < 6; j++) {
          expect(Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y, spots[i].z - spots[j].z)).toBeGreaterThan(0.3)
        }
      }
    }
  })

  it('hides the agents while the module is closed', () => {
    expect(agentPlace('growth', 0, 5, [0, 0, 0, 0]).shown).toBe(0)
  })
})
