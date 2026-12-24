import { describe, expect, it } from 'vitest'
import php from '../../../api/database/seeders/data/company.php?raw'
import { DEPARTMENTS } from '../three/layout'
import { CATALOGUE, COUNTS } from './catalogue'

type Agent = { slug: string; name: string; job: string; status: string; locked: string }

/** Reads the seeder as text. The indentation tells a department (12 spaces) from an agent (20 spaces). */
function readSeeder(source: string) {
  const departments: Record<string, Partial<Agent>[]> = {}
  let agents: Partial<Agent>[] = []
  for (const line of source.slice(source.indexOf("'departments' =>")).split(/\r?\n/)) {
    const key = line.match(/^ {12}'key' => '(\w+)'/)?.[1]
    if (key) departments[key] = agents = []
    const field = line.match(/^ {20}'(slug|name|job|status|locked)' => (?:'((?:[^'\\]|\\.)*)'|(true|false))/)
    if (!field) continue
    if (field[1] === 'slug') agents.push({})
    agents.at(-1)![field[1] as keyof Agent] = field[3] ?? field[2].replace(/\\(['\\])/g, '$1')
  }
  return departments
}

describe('site catalogue', () => {
  const seeder = readSeeder(php)

  it('has the same departments as the seeder, in the order of the map', () => {
    expect(Object.keys(seeder)).toEqual(DEPARTMENTS.map((d) => d.key))
    expect(Object.keys(CATALOGUE)).toEqual(Object.keys(seeder))
  })

  it('does not name the owner to visitors', () => {
    expect(JSON.stringify(CATALOGUE)).not.toMatch(/trevino/i)
  })

  it('has the same agents: slug, name, job, status and lock', () => {
    for (const [dept, agents] of Object.entries(seeder)) {
      expect(CATALOGUE[dept as keyof typeof CATALOGUE].map((a) => ({
        slug: a.key.slice(dept.length + 1), name: a.name, job: a.job, status: a.status, locked: String(a.locked),
      }))).toEqual(agents.map((a) => ({ ...a, job: a.job!.replaceAll('Trevino', 'de eigenaar') })))
    }
  })

  it('counts every agent once', () => {
    expect(COUNTS.running + COUNTS.ready + COUNTS.needsTool).toBe(COUNTS.total)
    expect(COUNTS.total).toBe(Object.values(seeder).flat().length)
    expect(COUNTS.running).toBeGreaterThan(0)
  })
})
