import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { mockFetch } from '../test/fetch'
import { HomePage } from './HomePage'

describe('HomePage', () => {
  it('presents Black Division with its agents, safety rules, contact form and chat', async () => {
    mockFetch([{ path: '/api/widget/config', body: { business_name: 'Black Division', greeting: 'Waarmee kan Black Division je helpen?', primary_color: '#3F6212', language: 'nl' } }])
    render(<MemoryRouter><HomePage /></MemoryRouter>)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/klantenservice/i)
    for (const agent of ['Tracker', 'Predictor', 'Commander']) {
      expect(screen.getByRole('heading', { name: agent })).toBeInTheDocument()
    }
    expect(screen.getAllByText(/zonder jouw akkoord/i).length).toBeGreaterThan(0)
    expect(screen.getByRole('form', { name: /contactformulier/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /chat met ons/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /inloggen/i })).toHaveAttribute('href', '/portal')
    expect(screen.queryByText(/fiets/i)).not.toBeInTheDocument()
  })

  function open(path = '/') {
    mockFetch([])
    render(<MemoryRouter initialEntries={[path]}><HomePage /></MemoryRouter>)
    return userEvent.setup()
  }

  it('renders all section headings', () => {
    open()
    for (const name of ['Kijk binnen bij elke afdeling.', 'Jij hebt het laatste woord.', 'Om 07:00 ligt je rapport klaar.', 'Wat de chatbot nooit doet.', 'Wat het kost.', 'Vragen vooraf.', 'Neem contact op.']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
  })

  it('shows the prices as indicative ranges', () => {
    open()
    const [, setup, monthly] = within(screen.getByRole('table', { name: 'Indicatieve prijzen' })).getAllByRole('row')
    expect(setup).toHaveTextContent(/€\s250\s–\s€\s500\s*indicatief, inclusief btw/)
    expect(monthly).toHaveTextContent(/per maand.*€\s49\s–\s€\s99\s*indicatief, inclusief btw/)
  })

  it('says which agents run, and that trading is paper and not for sale', () => {
    open()
    expect(screen.getByText('draaien er 10')).toBeInTheDocument()
    expect(screen.getByText(/geen echt geld in om, het is geen advies en we verkopen het niet/)).toBeInTheDocument()
  })

  it('opens the department from the address', () => {
    open('/#afdeling=sales')
    expect(screen.getByRole('button', { name: /^Sales/, expanded: true })).toBeInTheDocument()
  })

  it('ignores an unknown department in the address', () => {
    open('/#afdeling=onzin')
    expect(screen.queryByRole('button', { name: /^(Sales|Klant|Deals)/, expanded: true })).toBeNull()
  })

  it('lets the visitor walk through the approval example', async () => {
    const user = open()
    await user.click(screen.getByRole('button', { name: 'Jij' }))
    await user.click(screen.getByRole('button', { name: 'Goedkeuren' }))
    expect(screen.getByText('Goedgekeurd.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Opnieuw proberen' }))
    expect(screen.getByRole('button', { name: 'Goedkeuren' })).toHaveFocus()
  })

  it('opens the chat from the contact section', async () => {
    const user = open()
    await user.click(screen.getByRole('button', { name: 'Open de chat' }))
    expect(screen.getByRole('button', { name: 'Sluiten' })).toHaveAttribute('aria-expanded', 'true')
  })
})
