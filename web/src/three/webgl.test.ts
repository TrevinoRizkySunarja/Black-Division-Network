import { afterEach, describe, expect, it, vi } from 'vitest'
import { prefersReducedMotion, supportsWebGL } from './webgl'

function mockContext(value: unknown) {
  return vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(value as never)
}

describe('webgl', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('supportsWebGL returns false when getContext returns null', () => {
    mockContext(null)
    expect(supportsWebGL()).toBe(false)
  })

  it('supportsWebGL returns false when getContext throws', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(supportsWebGL()).toBe(false)
  })

  it('supportsWebGL returns true with a context, and releases it', () => {
    const loseContext = vi.fn()
    mockContext({ getExtension: () => ({ loseContext }) })
    expect(supportsWebGL()).toBe(true)
    expect(loseContext).toHaveBeenCalled()
  })

  it('prefersReducedMotion reads matchMedia', () => {
    const matchMedia = vi.fn().mockReturnValue({ matches: true })
    vi.stubGlobal('matchMedia', matchMedia)
    expect(prefersReducedMotion()).toBe(true)
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
    matchMedia.mockReturnValue({ matches: false })
    expect(prefersReducedMotion()).toBe(false)
  })

  it('prefersReducedMotion is false without matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(prefersReducedMotion()).toBe(false)
  })
})
