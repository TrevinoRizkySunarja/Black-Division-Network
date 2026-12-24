import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CONTENT } from './content'
import { WorldPage } from './WorldPage'
import { ROLES, WORLDS, type WorldKey } from './worlds'

const open = (key: WorldKey) => render(<MemoryRouter initialEntries={[`/diensten/${key}`]}><WorldPage worldKey={key} /></MemoryRouter>)

describe('WorldPage', () => {
  it.each(WORLDS)('$key shows its whole story as text', ({ key, name }) => {
    open(key)
    const c = CONTENT[key]
    expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument()
    expect(screen.getByText(c.status)).toBeInTheDocument()
    c.get.forEach((g) => expect(screen.getByText(g)).toBeInTheDocument())
    c.steps.forEach((s) => expect(screen.getByRole('heading', { name: s.title })).toBeInTheDocument())
    ROLES.forEach((r) => expect(screen.getByRole('heading', { name: r.name })).toBeInTheDocument())
    ;[...c.need, ...c.never].forEach((t) => expect(screen.getByText(t)).toBeInTheDocument())
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it.each(WORLDS)('$key draws its example without losing a word', ({ key }) => {
    open(key)
    const box = screen.getByTestId('example')
    const plain = (s: string) => s.replace(/[\s|:]+/g, '')
    const shown = plain(box.textContent ?? '')
    for (const line of CONTENT[key].example.body.split('\n')) {
      for (const cell of line.split(' | ')) expect(shown, cell).toContain(plain(cell.replace(/^[^:|]{2,34}: /, '')))
    }
  })

  it('links to the worlds on either side, around the corner too', () => {
    open('chatbots')
    const nav = screen.getByRole('navigation', { name: 'Andere onderdelen' })
    expect(within(nav).getByRole('link', { name: /trading/i })).toHaveAttribute('href', '/diensten/trading')
    expect(within(nav).getByRole('link', { name: /software en apps/i })).toHaveAttribute('href', '/diensten/software')
  })

  it('names a price for chatbots only', () => {
    const { unmount } = open('chatbots')
    expect(screen.getByText(/€\s250 tot €\s500/)).toBeInTheDocument()
    unmount()
    open('ads')
    expect(screen.getByRole('heading', { name: 'Prijs na kennismaking' })).toBeInTheDocument()
    expect(screen.queryByText(/€\s250/)).not.toBeInTheDocument()
  })

  it('sells nothing on the trading page', () => {
    open('trading')
    expect(screen.queryByText(/prijs na kennismaking/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /kennismaking/i })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /zes regels/i })).toBeInTheDocument()
  })

  it('keeps standing when a picture is missing', () => {
    const { container } = open('data')
    const img = container.querySelector('img')!
    const scene = img.closest('.wp-scene')!
    fireEvent.error(img)
    expect(scene).toHaveAttribute('data-empty')
    expect(scene.querySelector('img')).toBeNull()
  })
})
