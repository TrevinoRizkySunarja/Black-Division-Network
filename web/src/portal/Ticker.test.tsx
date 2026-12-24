import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Ticker } from './Ticker'

let frames: FrameRequestCallback[] = []
let now = 0
/** Runs the frames that are waiting, `ms` later. */
const advance = (ms: number) => {
  now += ms
  const due = frames
  frames = []
  act(() => due.forEach((f) => f(now)))
}
const setMedia = (reduced: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduce'), addEventListener() {}, removeEventListener() {} }))

beforeEach(() => {
  frames = []
  now = 0
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f))
  vi.stubGlobal('cancelAnimationFrame', () => { frames = [] })
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('CSS', { supports: () => true })
  setMedia(false)
})
afterEach(() => {
  localStorage.removeItem('bd_motion')
  vi.unstubAllGlobals()
})

const euro = (v: number) => `€ ${v.toFixed(2)}`

describe('Ticker', () => {
  it('has the real value as text from the first render, while the picture still counts up', () => {
    render(<Ticker value={120} />)
    const number = screen.getByText('120')

    expect(number).toHaveAttribute('data-roll', '0')
    advance(200)
    const rolling = Number(number.dataset.roll)
    expect(rolling).toBeGreaterThan(0)
    expect(rolling).toBeLessThan(120)
    expect(number).toHaveTextContent(/^120$/)

    advance(2000)
    expect(number).not.toHaveAttribute('data-roll')
    expect(number).toHaveTextContent(/^120$/)
  })

  it('rolls from the old value on a change and stays still when the value is the same', () => {
    const { rerender } = render(<Ticker value={100} format={euro} />)
    advance(2000)

    rerender(<Ticker value={100} format={(v) => euro(v)} />)
    expect(screen.getByText('€ 100.00')).not.toHaveAttribute('data-roll')

    rerender(<Ticker value={90} format={euro} />)
    expect(screen.getByText('€ 90.00')).toHaveAttribute('data-roll', '€ 100.00')
    advance(1000)
    expect(screen.getByText('€ 90.00')).not.toHaveAttribute('data-roll')
  })

  it('does not count under reduced motion', () => {
    setMedia(true)
    render(<Ticker value={120} />)
    expect(screen.getByText('120')).not.toHaveAttribute('data-roll')
    expect(frames).toHaveLength(0)
  })

  it('does not count when the visitor switched motion off here', () => {
    localStorage.setItem('bd_motion', 'reduce')
    render(<Ticker value={120} />)
    expect(screen.getByText('120')).not.toHaveAttribute('data-roll')
  })

  it('does not count where a browser would read the rolling digits aloud', () => {
    vi.stubGlobal('CSS', { supports: () => false })
    render(<Ticker value={120} />)
    expect(screen.getByText('120')).not.toHaveAttribute('data-roll')
  })
})
