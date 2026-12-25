import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Markdown } from './Markdown'

it('shows headings one level deeper than the section they stand in', () => {
  render(<Markdown level={3} source={'# Plan\n\n## Week 1'} />)
  expect(screen.getByRole('heading', { level: 3, name: 'Plan' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 4, name: 'Week 1' })).toBeInTheDocument()
})

it('shows lists, bold text, tables and code the way a team writes them', () => {
  const { container } = render(
    <Markdown source={'1. Eerst **dit**\n2. Dan dat\n\n- los punt\n  met een vervolg\n\n| Kop | Prijs |\n|---|---:|\n| A | 5 |\n\n```js\nconst a = "<b>"\n```'} />,
  )
  const [first, , bullet] = screen.getAllByRole('listitem')
  expect(within(first).getByText('dit').tagName).toBe('STRONG')
  expect(bullet).toHaveTextContent('los punt met een vervolg')
  expect(screen.getByRole('columnheader', { name: 'Prijs' })).toBeInTheDocument()
  expect(screen.getByRole('cell', { name: '5' })).toBeInTheDocument()
  expect(container.querySelector('pre code')).toHaveTextContent('const a = "<b>"')
})

it('never makes html or an unsafe link out of the text', () => {
  const { container } = render(<Markdown source={'<img src=x onerror=alert(1)>\n[klik](javascript:alert(1)) en [bron](https://example.test/a)'} />)
  expect(container.querySelector('img')).toBeNull()
  expect(screen.getAllByRole('link')).toHaveLength(1)
  expect(screen.getByRole('link', { name: 'bron' })).toHaveAttribute('rel', 'noopener noreferrer')
})

it('leaves names with underscores and loose stars alone, and always ends', () => {
  render(<Markdown source={'de agent ads_tracker_v2 kost 3 * 4 * 5\n_Automatisch gemaakt_\n>\n#geen kop\n| los'} />)
  expect(screen.getByText('de agent ads_tracker_v2 kost 3 * 4 * 5')).toBeInTheDocument()
  expect(screen.getByText('Automatisch gemaakt').tagName).toBe('EM')
  expect(screen.getByText('#geen kop')).toBeInTheDocument()
})
