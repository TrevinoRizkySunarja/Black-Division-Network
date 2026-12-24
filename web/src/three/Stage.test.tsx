import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Stage } from './Stage'

vi.mock('./StageCanvas', () => ({ default: () => <div data-testid="canvas" /> }))

function webgl(on: boolean) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    (on ? { getExtension: () => null } : null) as never,
  )
}
function reducedMotion(on: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: on, addEventListener() {}, removeEventListener() {} }))
}

describe('Stage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('renders fallback without WebGL', () => {
    webgl(false)
    render(<Stage label="Hoofdkantoor" fallback={<button>Sales</button>}>{null}</Stage>)
    expect(screen.getByRole('button', { name: 'Sales' })).toBeInTheDocument()
    expect(screen.queryByTestId('canvas')).toBeNull()
  })

  it('renders fallback under reduced motion when told to', () => {
    webgl(true)
    reducedMotion(true)
    render(
      <Stage label="Hoofdkantoor" fallback={<p>stil beeld</p>} fallbackOnReducedMotion>{null}</Stage>,
    )
    expect(screen.getByText('stil beeld')).toBeInTheDocument()
    expect(screen.queryByTestId('canvas')).toBeNull()
  })

  it('loads the canvas under reduced motion by default, as a labelled image', async () => {
    webgl(true)
    reducedMotion(true)
    render(<Stage label="Hoofdkantoor" fallback={<p>stil beeld</p>}>{null}</Stage>)
    expect(await screen.findByTestId('canvas')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Hoofdkantoor' })).toBeInTheDocument()
    expect(screen.queryByText('stil beeld')).toBeNull()
  })
})
