import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { runs } from '../fixtures/pilot'
import PilotAd from './PilotAd'

vi.mock('./replay', async (real) => ({ ...(await real<typeof import('./replay')>()), loadRuns: vi.fn() }))
import { loadRuns } from './replay'
beforeEach(() => { vi.mocked(loadRuns).mockResolvedValue(runs) })

describe('PilotAd', () => {
  it('shows a loss as a loss, with holding, costs, trades and what it is worth', async () => {
    const { container } = render(<PilotAd still />)
    expect(await screen.findByText(/−4,0%, papieren verlies/)).toBeInTheDocument()
    expect(container.querySelector('[data-sign="verlies"]')).not.toBeNull()
    for (const text of ['Alleen vasthouden', 'Kosten, al verrekend', 'Afgeronde trades', 'Diepste daling', 'Papier, geen echt geld, geen advies.', 'Maar 5 trades.']) expect(screen.getByText(text)).toBeInTheDocument()
  })
  it('the switch for adjusting changes the run and what a change is called', async () => {
    render(<PilotAd still />)
    expect(await screen.findByText(/^Doorgevoerd\./)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('switch', { name: /zichzelf bijstellen/i }))
    expect(screen.getByText(/−2,0%, papieren verlies/)).toBeInTheDocument()
    expect(screen.getByText(/^Voorstel, wacht op een mens\./)).toBeInTheDocument()
  })
  it('says at the switch that adjusting did not help here, and why he ended above holding', async () => {
    render(<PilotAd still />)
    expect(await screen.findByText(/hielp het (meestal )?niet/)).toBeInTheDocument()
    expect(screen.getByText(/buiten een dalende markt bleef/)).toBeInTheDocument()
  })
  it('the slider goes back in time and takes the later changes away', async () => {
    render(<PilotAd still />)
    fireEvent.change(await screen.findByRole('slider', { name: 'Ga door de oefening' }), { target: { value: '0' } })
    expect(screen.getByText(/Nog niets\./)).toBeInTheDocument()
    expect(screen.getByText(/Een stand halverwege zegt niets/)).toBeInTheDocument()
  })
  it('offers nothing to buy or join', async () => {
    render(<PilotAd still />)
    await screen.findByText(/papieren verlies/)
    expect(screen.queryByRole('link')).toBeNull()
    expect(document.body.textContent).not.toMatch(/meld je aan|probeer gratis|gegarandeerd|zonder risico/i)
  })
})
