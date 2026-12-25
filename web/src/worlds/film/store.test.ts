import { describe, expect, it } from 'vitest'
import { createFilm } from './store'
import { FILM_LENGTH, progressOf, startOf } from './timeline'

const run = (film: ReturnType<typeof createFilm>, seconds: number, fps = 60) => { for (let i = 0; i < seconds * fps; i++) film.step(1 / fps) }

describe('film store', () => {
  it('follows the scroll with a short glide, and lands exactly', () => {
    const film = createFilm()
    film.scrollTo(2)
    film.step(1 / 60)
    expect(film.unit).toBeGreaterThan(0)
    expect(film.unit).toBeLessThan(0.6)
    run(film, 3)
    expect(film.unit).toBe(2)
    expect(film.speed).toBeCloseTo(0, 2)
  })

  it('rewinds: scrolling back gives the same state as before', () => {
    const film = createFilm()
    film.scrollTo(3); run(film, 4)
    const before = film.state
    film.scrollTo(9); run(film, 4)
    film.scrollTo(3); run(film, 4)
    expect(film.state).toEqual(before)
  })

  it('knows the direction of travel', () => {
    const film = createFilm()
    film.scrollTo(4); film.step(1 / 60); film.step(1 / 60)
    expect(film.speed).toBeGreaterThan(0)
    run(film, 4)
    film.scrollTo(0); film.step(1 / 60); film.step(1 / 60); film.step(1 / 60)
    expect(film.speed).toBeLessThan(0)
  })

  it('starts where the page already is, without flying through the film', () => {
    const film = createFilm()
    film.start(startOf('books') + 0.3)
    expect(film.state.layer.scene).toBe('books')
    expect(film.speed).toBe(0)
  })

  it('cuts to a far scene: the old picture stays as the first side of a timed transition', () => {
    const film = createFilm()
    film.start(progressOf('software') * FILM_LENGTH)
    film.cutTo(progressOf('data') * FILM_LENGTH)
    expect(film.cut!.from.scene).toBe('software')
    film.step(1 / 60)
    expect(film.state.layer.scene).toBe('data')
    expect(film.cut!.t).toBeGreaterThan(0)
    run(film, 2)
    expect(film.cut).toBeNull()
  })

  it('a jump waits for a place that is still being made, but not longer than a second', () => {
    const film = createFilm()
    film.start(progressOf('software') * FILM_LENGTH)
    film.ready = false
    film.cutTo(progressOf('data') * FILM_LENGTH)
    run(film, 0.5)
    expect(film.cut!.t).toBe(0)
    run(film, 2)
    expect(film.cut).toBeNull()
  })

  it('goes past the end into the contact part', () => {
    const film = createFilm()
    film.start(FILM_LENGTH + 1.2)
    expect(film.state.layer.scene).toBe('dawn')
    expect(film.state.layer.at).toBeCloseTo(1.2, 5)
  })
})
