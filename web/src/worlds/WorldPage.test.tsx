import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CONTENT } from './content'
import { WorldPage } from './WorldPage'
import { ROLES, WORLDS, type WorldKey } from './worlds'

const open = (key: WorldKey) => render(<MemoryRouter initialEntries={[`/diensten/${key}`]}><WorldPage worldKey={key} /></MemoryRouter>)

describe('WorldPage', () => {
  it.each(WORLDS)('$key shows its whole story as text', async ({ key, name, forSale }) => {
    open(key)
    const c = CONTENT[key]
    expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument()
    expect(screen.getByText(c.status)).toBeInTheDocument()
    c.get.forEach((g) => expect(screen.getByText(g)).toBeInTheDocument())
    c.steps.forEach((s) => expect(screen.getByRole('heading', { name: s.title })).toBeInTheDocument())
    if (forSale) ROLES.forEach((r) => expect(screen.getByRole('heading', { name: r.name })).toBeInTheDocument())
    // on the trading page the five are at work on the stage
    else {
      const stage = await screen.findByRole('region', { name: /vijf verkenners/i })
      const list = await within(stage).findByRole('list', { name: /voorwaarden/i }, { timeout: 5000 })
      ROLES.forEach((r) => expect(within(list).getAllByText(r.name).length, r.name).toBeGreaterThan(0))
    }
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

  it('sells nothing on the trading page and gives no advice', async () => {
    const { container } = open('trading')
    await screen.findByRole('region', { name: /stel hem één keer in/i })
    expect(screen.queryByText(/prijs na kennismaking/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /kennismaking|aanmelden|bestel/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /aanmelden|bestel|koop/i })).not.toBeInTheDocument()
    const soon = screen.getByRole('region', { name: 'Strategie laten testen' })
    expect(within(soon).getByText('In voorbereiding')).toBeInTheDocument()
    expect(within(soon).queryByRole('link')).toBeNull()
    expect(within(soon).queryByRole('button')).toBeNull()
    expect(soon.textContent).not.toMatch(/€/)
    expect(container.textContent).not.toMatch(/gegarandeerd|passief inkomen|zeker rendement|gratis geld/i)
  })

  it('tells the trading page in the agreed order', async () => {
    open('trading')
    await screen.findByRole('region', { name: /stel hem één keer in/i })
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual([
      'Vijf verkenners, één regel', 'Stel hem één keer in. Hij kijkt, oefent en stelt bij.', 'Zo testen we een regel', 'Strategie laten testen',
      CONTENT.trading.example.title, 'Wat we nooit doen', 'Wil je zo’n agent voor je eigen werk?',
    ])
    expect(screen.getByRole('link', { name: /software en apps/i })).toHaveAttribute('href', '/diensten/software')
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
