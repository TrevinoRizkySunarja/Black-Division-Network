import { describe, expect, it } from 'vitest'
import { WORLDS } from '../worlds'
import { ramp } from './curve'
import {
  EXIT, FILM_LENGTH, TOGETHER_LENGTH, WORLD_LENGTH, dockIndex, jumpTargets, progressOf, sceneAt, sceneAtUnit, startOf, transitionFor,
  type Layer, type SceneState,
} from './timeline'

const numbers = (value: unknown): number[] =>
  typeof value === 'number' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(numbers) : []
const far = (a: Layer, b: Layer) => {
  const x = numbers({ camera: a.camera, object: a.object })
  const y = numbers({ camera: b.camera, object: b.object })
  expect(x.length).toBe(y.length)
  return Math.max(...x.map((n, i) => Math.abs(n - y[i])))
}
/** The layer that fills the screen: the next scene as soon as the transition is complete. */
const front = (s: SceneState) => (s.transition && s.transition.t >= 1 - 1e-6 ? s.next! : s.layer)

describe('timeline', () => {
  it('runs city, nine worlds in site order, one team, and ends in the dawn', () => {
    const seen: string[] = []
    for (let i = 0; i <= 4000; i++) {
      const { layer } = sceneAt(i / 4000)
      if (seen.at(-1) !== layer.scene) seen.push(layer.scene)
    }
    expect(seen).toEqual(['city', ...WORLDS.map((w) => w.key), 'together', 'dawn'])
  })

  it('gives every world its beats in order', () => {
    for (const { key } of WORLDS) {
      const beats: string[] = []
      for (let w = 0; w < WORLD_LENGTH - 1e-6; w += 0.01) {
        const { beat } = sceneAtUnit(startOf(key) + w)
        if (beats.at(-1) !== beat) beats.push(beat)
      }
      expect(beats).toEqual(['arrival', 'inside', 'team', 'exit'])
    }
  })

  it('is a pure function: the same progress gives the same picture, in any order', () => {
    const there = [0.1, 0.33, 0.7].map(sceneAt)
    const back = [0.7, 0.33, 0.1].map(sceneAt).reverse()
    expect(back).toEqual(there)
  })

  it('has no jumps: a small step never moves the camera or the object far, also over the cut to the next scene', () => {
    const step = 0.004
    for (let u = 0; u < FILM_LENGTH; u += step) {
      const a = sceneAtUnit(u)
      const b = sceneAtUnit(u + step)
      if (a.layer.scene === b.layer.scene) expect(far(a.layer, b.layer)).toBeLessThan(0.45)
      else {
        // the scene that was coming in is the one that stands there now
        expect(a.next?.scene).toBe(b.layer.scene)
        expect(a.transition!.t).toBeGreaterThan(0.98)
        expect(far(a.next!, b.layer)).toBeLessThan(0.45)
      }
      if (a.transition && b.transition && a.layer.scene === b.layer.scene) {
        expect(Math.abs(a.transition.t - b.transition.t)).toBeLessThan(0.03)
      }
    }
  })

  it('starts every transition at 0 with nothing of the next scene on screen, and ends it at 1', () => {
    for (const { key } of WORLDS) {
      const end = startOf(key) + WORLD_LENGTH
      expect(sceneAtUnit(end - EXIT - 0.001).transition).toBeNull()
      expect(sceneAtUnit(end - EXIT + 0.001).transition!.t).toBeLessThan(0.02)
      expect(sceneAtUnit(end - 0.001).transition!.t).toBeGreaterThan(0.98)
      expect(front(sceneAtUnit(end)).scene).not.toBe(key)
    }
  })

  it('uses at least four kinds of transition, and never the same one twice in a row', () => {
    const kinds = ['city', ...WORLDS.map((w) => w.key), 'together'].map((key) => transitionFor(key as never).kind)
    expect(new Set(kinds).size).toBeGreaterThanOrEqual(4)
    kinds.slice(1).forEach((kind, i) => expect(kind).not.toBe(kinds[i]))
  })

  it('shows texts one at a time: arrival, facts and team never share the screen', () => {
    for (let u = 0; u < FILM_LENGTH; u += 0.01) {
      const { text } = sceneAtUnit(u)
      expect(Object.values(text).filter((n) => n > 0.02).length).toBeLessThanOrEqual(1)
      for (const n of Object.values(text)) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(1) }
    }
  })

  it('opens the object only for the inside beat, and walks the job past all five roles', () => {
    const s = startOf('software')
    expect(sceneAtUnit(s + 0.2).layer.object.open).toBe(0)
    expect(sceneAtUnit(s + 1.35).layer.object.open).toBe(1)
    expect(sceneAtUnit(s + 2.3).layer.object.open).toBe(0)
    const jobs = new Set<number>()
    for (let w = 0; w < WORLD_LENGTH; w += 0.01) {
      const { team, job } = sceneAtUnit(s + w).layer.object
      if (team > 0.9) jobs.add(Math.min(4, Math.floor(job)))
    }
    expect([...jobs]).toEqual([0, 1, 2, 3, 4])
  })

  it('copes with nonsense and with overscroll', () => {
    expect(sceneAt(Number.NaN)).toEqual(sceneAt(0))
    expect(sceneAt(-1)).toEqual(sceneAt(0))
    expect(sceneAt(2)).toEqual(sceneAt(1))
  })

  it('progressOf lands on the arrival of a world, after its transition', () => {
    for (const { key } of WORLDS) {
      const s = sceneAt(progressOf(key))
      expect(s.layer.scene).toBe(key)
      expect(s.transition).toBeNull()
      expect(s.text.arrival).toBeGreaterThan(0.95)
    }
  })

  it('dockIndex follows the scene that fills most of the screen', () => {
    expect(dockIndex(0)).toBe(-1)
    expect(dockIndex(progressOf('chatbots'))).toBe(0)
    expect(dockIndex(progressOf('trading'))).toBe(8)
    expect(dockIndex(1)).toBe(9)
    const end = startOf('ads') + WORLD_LENGTH
    expect(dockIndex((end - EXIT * 0.8) / FILM_LENGTH)).toBe(4)
    expect(dockIndex((end - EXIT * 0.1) / FILM_LENGTH)).toBe(5)
  })

  it('jumpTargets gives the arrow keys the neighbours, and stops at the ends', () => {
    expect(jumpTargets(0)).toEqual({ previous: null, next: progressOf('chatbots') })
    expect(jumpTargets(progressOf('software'))).toEqual({ previous: progressOf('chatbots'), next: progressOf('growth') })
    expect(jumpTargets(progressOf('chatbots')).previous).toBe(0)
    expect(jumpTargets(progressOf('trading')).next).toBe(progressOf('together'))
    // halfway through a world, back means the start of this world
    expect(jumpTargets((startOf('ads') + 1.6) / FILM_LENGTH).previous).toBe(progressOf('ads'))
  })

  it('the last scene always has something to read: the word goes out while the text comes up', () => {
    for (let w = 0.2; w < TOGETHER_LENGTH - EXIT - 0.12; w += 0.01) {
      const { layer, text } = sceneAtUnit(startOf('together') + w)
      const word = layer.object.word * (1 - ramp(0, 0.8, layer.object.recede))
      expect(word + text.together, `at ${w.toFixed(2)}`).toBeGreaterThan(0.45)
    }
  })
})
