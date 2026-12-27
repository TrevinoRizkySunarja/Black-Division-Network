import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PLAYS } from './fixtures/plays'
import CandleStage from './CandleStage'

vi.mock('./core/plays', async (real) => ({ ...(await real<typeof import('./core/plays')>()), loadPlays: vi.fn() }))
import { loadPlays } from './core/plays'
const load = vi.mocked(loadPlays)
beforeEach(() => load.mockResolvedValue(PLAYS))

const next = () => fireEvent.click(screen.getByRole('button', { name: 'Volgende stap' }))
const checks = () => within(screen.getByRole('list', { name: /voorwaarden/i })).getAllByRole('listitem')
const open = async (props = {}) => { const all = render(<CandleStage {...props} />); await screen.findByRole('combobox', { name: 'Regel' }); return all }

// jsdom has no WebGL, so this is the drawn version: the same steps, words and ticks
describe('CandleStage without WebGL', () => {
  it('opens on a complete picture and says it is paper', async () => {
    const { container } = await open()
    expect(container.querySelectorAll('[data-candle]').length).toBeGreaterThan(5)
    expect(screen.getByText('Papier, geen echt geld, geen advies.')).toBeInTheDocument()
    expect(checks().every((c) => c.dataset.done === undefined)).toBe(true)
  })

  it('ticks the conditions one by one and tells the outcome only at the end', async () => {
    await open()
    const n = checks().length
    for (let i = 1; i <= n; i++) {
      next()
      expect(checks().filter((c) => c.dataset.done)).toHaveLength(i)
      expect(screen.queryByText(/Gewonnen:|Verloren:/)).toBeNull()
    }
    next()
    expect(screen.getByRole('heading', { name: 'Het plan, vooraf' })).toBeInTheDocument()
    next()
    next()
    expect(screen.getByRole('heading', { name: /na kosten/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Volgende stap' })).toBeDisabled()
  })

  it('shows the time it went wrong as plainly as the time it went right', async () => {
    await open()
    fireEvent.click(screen.getByRole('radio', { name: 'Fout gegaan' }))
    const steps = within(screen.getByRole('list', { name: 'Stappen' })).getAllByRole('button')
    fireEvent.click(steps[steps.length - 1])
    expect(screen.getByRole('heading', { name: /^Verloren: −/ })).toBeInTheDocument()
  })

  it('tells the page around it which rule was chosen, and follows that page', async () => {
    const onPlay = vi.fn()
    const { rerender } = await open({ play: 'ema_trend', onPlay })
    fireEvent.change(screen.getByRole('combobox', { name: 'Regel' }), { target: { value: 'donchian' } })
    expect(onPlay).toHaveBeenCalledWith('donchian')
    rerender(<CandleStage play="donchian" onPlay={onPlay} />)
    expect(screen.getByRole('combobox', { name: 'Regel' })).toHaveValue('donchian')
  })

  it('checks the candle the visitor points at', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Doe het zelf' }))
    expect(screen.getByRole('heading', { name: 'Waar zegt de regel ja?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kies een candle' })).toBeDisabled()
    fireEvent.change(screen.getByRole('slider', { name: 'Candle aanwijzen' }), { target: { value: String(PLAYS[0].signal) } })
    fireEvent.click(screen.getByRole('button', { name: 'Laat het nakijken' }))
    expect(document.querySelector('[data-verdict="right"]')).not.toBeNull()
    expect(checks().every((c) => c.dataset.done)).toBe(true)
  })

  it('reads the four prices of a candle out loud', async () => {
    await open()
    const slider = screen.getByRole('slider', { name: 'Candle aanwijzen' })
    fireEvent.change(slider, { target: { value: '2' } })
    expect(slider).toHaveAttribute('aria-valuetext', expect.stringMatching(/Open .*Hoogste .*Laagste .*Slot /))
  })

  it('says so when the prices cannot be loaded', async () => {
    load.mockRejectedValueOnce(new Error('offline'))
    render(<CandleStage />)
    await act(async () => {})
    expect(screen.getByRole('status')).toHaveTextContent('konden niet worden geladen')
  })
})
