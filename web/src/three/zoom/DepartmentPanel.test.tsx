import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeptKey } from '../layout'
import { DepartmentExplorer } from './DepartmentExplorer'
import { DepartmentPanel, type ExplorerAgent } from './DepartmentPanel'

const agent = (name: string, over: Partial<ExplorerAgent> = {}): ExplorerAgent =>
  ({ key: name.toLowerCase(), name, status: 'ready', enabled: true, locked: false, ...over })

const AGENTS: Partial<Record<DeptKey, ExplorerAgent[]>> = {
  chatbots: [
    agent('Prospector', { status: 'needs_tool', job: 'Maakt een lijst van lokale bedrijven.' }),
    agent('Scorer'),
  ],
  trading: [
    agent('Entry', { status: 'running' }),
    agent('Scalper', { status: 'running', enabled: false }),
    agent('Risk', { status: 'running', locked: true }),
  ],
}

// jsdom has no WebGL, so these tests also cover the fallback: the SVG map with the same buttons and panel.
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null as never)
})

const dept = (name: RegExp) => screen.getByRole('button', { name })
const panel = (name: string) => screen.findByRole('region', { name })

describe('DepartmentPanel', () => {
  it('lists agents with Dutch status labels', () => {
    render(<DepartmentPanel dept="chatbots" agents={AGENTS.chatbots!} onClose={() => {}} />)
    const [first, second] = screen.getAllByRole('listitem')
    expect(first).toHaveTextContent('Prospector')
    expect(first).toHaveTextContent('wacht op tool')
    expect(first).toHaveTextContent('Maakt een lijst van lokale bedrijven.')
    expect(second).toHaveTextContent('workflow klaar')
  })

  it('says draait, uitgeschakeld and vergrendeld', () => {
    render(<DepartmentPanel dept="trading" agents={AGENTS.trading!} onClose={() => {}} />)
    const [entry, scalper, risk] = screen.getAllByRole('listitem')
    expect(entry).toHaveTextContent('draait')
    expect(entry).not.toHaveTextContent('vergrendeld')
    expect(scalper).toHaveTextContent('uitgeschakeld')
    expect(scalper).not.toHaveTextContent('draait')
    expect(risk).toHaveTextContent('draait')
    expect(risk).toHaveTextContent('vergrendeld')
  })

  it('names waiting approvals and copes with a department without agents', () => {
    render(<DepartmentPanel dept="books" agents={[]} pending={2} onClose={() => {}} />)
    expect(screen.getByText('2 acties wachten op goedkeuring')).toBeInTheDocument()
    expect(screen.getByText('Geen agents in deze afdeling.')).toBeInTheDocument()
  })
})

describe('DepartmentExplorer', () => {
  it('has a focusable button per department, and Enter selects', async () => {
    const user = userEvent.setup()
    render(<DepartmentExplorer agents={AGENTS} />)
    const rail = within(screen.getByRole('list', { name: 'Afdelingen' }))
    expect(rail.getAllByRole('button')).toHaveLength(9)
    await user.tab()
    expect(dept(/^Chatbots/)).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(await panel('AI-chatbots')).toHaveTextContent('Prospector')
    expect(dept(/^Chatbots/)).toHaveAttribute('aria-expanded', 'true')
  })

  it('says op slot for a department without access, and does not call it empty', () => {
    render(<DepartmentExplorer agents={AGENTS} locked={['ads']} />)
    expect(dept(/^Advertising/)).toHaveTextContent('op slot')
    expect(dept(/^Advertising/)).not.toHaveTextContent('geen agents')
    expect(dept(/^Chatbots/)).not.toHaveTextContent('op slot')
  })

  it('moves focus into the panel, and Escape closes and gives it back to the button', async () => {
    const user = userEvent.setup()
    render(<DepartmentExplorer agents={AGENTS} />)
    await user.click(dept(/^Trading/))
    expect(await panel('Trading (papier)')).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')
    expect(dept(/^Trading/)).toHaveFocus()
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Trading (papier)' })).toBeNull())
  })

  it('leaves Escape alone when something in the panel or another part of the page used it', async () => {
    const onChange = vi.fn()
    render(
      <>
        <input aria-label="elders" />
        <DepartmentExplorer
          agents={AGENTS} initial="chatbots" onChange={onChange}
          renderPanel={() => <input aria-label="binnen" onKeyDown={(e) => e.preventDefault()} />}
        />
      </>,
    )
    fireEvent.keyDown(screen.getByLabelText('elders'), { key: 'Escape' })
    fireEvent.keyDown(screen.getByLabelText('binnen'), { key: 'Escape' })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('fires onChange with key and null, once per change', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<DepartmentExplorer agents={AGENTS} onChange={onChange} />)
    await user.click(dept(/^Chatbots/))
    await user.click(dept(/^Trading/))
    await user.click(screen.getByRole('button', { name: 'Terug naar overzicht' }))
    expect(onChange.mock.calls).toEqual([['chatbots'], ['trading'], [null]])
  })

  it('opens on a tower of the map and closes on a click beside it, but not after a drag', async () => {
    const onChange = vi.fn()
    render(<DepartmentExplorer agents={AGENTS} onChange={onChange} />)
    const map = screen.getByRole('group', { name: /kaart/i })
    const tower = map.querySelector('[data-tower="chatbots"]')!
    const tap = (el: Element, dx = 0) => {
      fireEvent.pointerDown(el, { clientX: 100, clientY: 100 })
      fireEvent.pointerUp(el, { clientX: 100 + dx, clientY: 100 })
      fireEvent.click(el, { clientX: 100 + dx, clientY: 100 })
    }
    tap(tower, 40)
    expect(onChange).not.toHaveBeenCalled()
    tap(tower, 3)
    expect(onChange).toHaveBeenLastCalledWith('chatbots')
    tap(map, 40)
    expect(onChange).toHaveBeenCalledTimes(1)
    tap(map, 3)
    expect(onChange).toHaveBeenLastCalledWith(null)
  })

  it('starts opened with initial, without taking focus or firing onChange, and follows later changes', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<DepartmentExplorer agents={AGENTS} initial="chatbots" onChange={onChange} />)
    expect(await panel('AI-chatbots')).toBeInTheDocument()
    expect(document.body).toHaveFocus()
    rerender(<DepartmentExplorer agents={AGENTS} initial="trading" onChange={onChange} />)
    expect(await panel('Trading (papier)')).toBeInTheDocument()
    rerender(<DepartmentExplorer agents={AGENTS} initial={null} onChange={onChange} />)
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    expect(onChange).not.toHaveBeenCalled()
  })

  it('renderPanel replaces the agent list and keeps the heading and the way back', async () => {
    render(<DepartmentExplorer agents={AGENTS} initial="chatbots" renderPanel={(key) => <p>live {key}</p>} />)
    expect(await panel('AI-chatbots')).toHaveTextContent('live chatbots')
    expect(screen.queryByText('Prospector')).toBeNull()
    expect(screen.getByRole('button', { name: 'Terug naar overzicht' })).toBeInTheDocument()
  })

  it('is instant under reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    render(<DepartmentExplorer agents={AGENTS} initial="chatbots" />)
    act(() => screen.getByRole('button', { name: 'Terug naar overzicht' }).click())
    expect(screen.queryByRole('region')).toBeNull()
    vi.unstubAllGlobals()
  })
})
