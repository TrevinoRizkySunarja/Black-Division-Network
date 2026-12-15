import { render, screen } from '@testing-library/react'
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
})
