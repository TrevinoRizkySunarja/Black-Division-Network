import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LineChart } from './LineChart'

const eur = (v: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(v)
const points = [
  { at: '2026-12-22T07:00:00Z', value: 10000 },
  { at: '2026-12-22T07:05:00Z', value: 9950 },
  { at: '2026-12-22T07:10:00Z', value: 10123.45 },
]

const pathOf = (svg: Element) => svg.querySelector('[data-testid="line"]')!.getAttribute('d')!

describe('LineChart', () => {
  it('draws one segment per point and summarises start, end, low and high', () => {
    render(<LineChart label="Equity" points={points} format={eur} />)

    const chart = screen.getByRole('img', { name: /equity/i })
    const d = pathOf(chart)
    expect(d.match(/[ML]/g)).toEqual(['M', 'L', 'L'])
    expect(d).not.toMatch(/NaN|Infinity/)
    const label = chart.getAttribute('aria-label')!.replace(/\s/g, ' ')
    expect(label).toContain('van € 10.000,00 naar € 10.123,45')
    expect(label).toContain('laagste € 9.950,00')
    expect(label).toContain('hoogste € 10.123,45')
  })

  it('handles a single point and a flat series without NaN', () => {
    const { unmount } = render(<LineChart label="Equity" points={[points[0]]} format={eur} />)
    expect(pathOf(screen.getByRole('img'))).not.toMatch(/NaN|Infinity/)
    unmount()

    render(<LineChart label="Equity" points={[points[0], { ...points[1], value: 10000 }]} format={eur} />)
    expect(pathOf(screen.getByRole('img'))).not.toMatch(/NaN|Infinity/)
  })

  it('draws the baseline when given', () => {
    render(<LineChart label="Equity" points={points} format={eur} baseline={10000} />)
    expect(screen.getByRole('img').querySelector('[data-testid="baseline"]')).not.toBeNull()
  })

  it('shows an empty state without points', () => {
    render(<LineChart label="Equity" points={[]} empty="Nog geen equity-punten." />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Nog geen equity-punten.')).toBeInTheDocument()
  })
})
