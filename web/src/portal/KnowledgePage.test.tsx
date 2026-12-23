import { screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { OWNER, renderWithAuth } from '../test/auth'
import { mockFetch } from '../test/fetch'
import { KnowledgePage } from './KnowledgePage'

describe('KnowledgePage', () => {
  it('offers every knowledge category of the API, contracts included', async () => {
    mockFetch([OWNER, { path: '/api/knowledge', body: { data: [], total: 0 } }])
    renderWithAuth(<MemoryRouter><KnowledgePage /></MemoryRouter>)
    const options = await screen.findAllByRole('option')
    const labels = options.map((o) => o.textContent)
    for (const label of ['FAQ', 'Prijzen', 'Beleid', 'Werkwijze', 'Toon', 'Contract']) expect(labels).toContain(label)
  })
})
