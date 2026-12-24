import { describe, expect, it, vi } from 'vitest'
import { restoreSize } from './ownSize'

function renderer(width: number, height: number) {
  const size = { width, height }
  return {
    size,
    getSize: (out: { set(w: number, h: number): unknown }) => { out.set(size.width, size.height); return out },
    setSize: vi.fn((w: number, h: number) => { size.width = w; size.height = h }),
  }
}

describe('restoreSize', () => {
  it('gives a canvas its own size back after another canvas on the page has overwritten it', () => {
    const film = renderer(1342, 664)
    restoreSize(film as never, { width: 1440, height: 900 })
    expect(film.size).toEqual({ width: 1440, height: 900 })
  })

  it('leaves a canvas with the right size alone, so nothing is reallocated per frame', () => {
    const film = renderer(1440, 900)
    restoreSize(film as never, { width: 1440, height: 900 })
    expect(film.setSize).not.toHaveBeenCalled()
  })

  it('ignores a container that has no size yet', () => {
    const film = renderer(1440, 900)
    restoreSize(film as never, { width: 0, height: 0 })
    expect(film.setSize).not.toHaveBeenCalled()
  })
})
