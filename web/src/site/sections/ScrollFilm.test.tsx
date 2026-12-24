import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEPARTMENTS, TOOLS } from '../../three/layout'
import { ScrollFilm } from './ScrollFilm'

vi.mock('../../three/StageCanvas', () => ({ default: () => <div data-testid="canvas" /> }))
vi.mock('gsap', () => ({ gsap: { registerPlugin() {}, to: () => ({ kill() {} }), ticker: { add() {}, remove() {} } } }))
vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: { update() {} } }))
vi.mock('lenis', () => ({ default: class { on() {} raf() {} destroy() {} } }))

function browser({ webgl, reducedMotion }: { webgl: boolean; reducedMotion: boolean }) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    (webgl ? { getExtension: () => null } : null) as never,
  )
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') && reducedMotion, addEventListener() {}, removeEventListener() {},
  }))
}

/** Everything the film tells, whatever the version. */
function expectWholeStory() {
  const list = screen.getAllByRole('list').find((l) => l.tagName === 'OL')!
  const beats = [...list.children]
  expect(beats).toHaveLength(6)
  for (const { name } of TOOLS) expect(within(beats[1] as HTMLElement).getByText(name)).toBeInTheDocument()
  for (const { name, line } of DEPARTMENTS) {
    expect(within(beats[3] as HTMLElement).getByText(name)).toBeInTheDocument()
    expect(within(beats[3] as HTMLElement).getByText(line)).toBeInTheDocument()
  }
  expect(beats[4]).toHaveTextContent('Goedkeuren')
  expect(beats[4]).toHaveTextContent('Voorbeeld')
  expect(beats[5]).toHaveTextContent('07:00')
  expect(beats[5]).toHaveTextContent('Voorbeeld')
  return list
}

describe('ScrollFilm', () => {
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

  describe('with motion and WebGL', () => {
    beforeEach(() => browser({ webgl: true, reducedMotion: false }))

    it('plays the film, with the whole story next to it for screen readers', async () => {
      render(<ScrollFilm />)
      expect(await screen.findByTestId('canvas')).toBeInTheDocument()
      expect(expectWholeStory()).toHaveClass('sr-only')
    })

    it('has one title, at the level the page asks for, and a way past the film', () => {
      render(<ScrollFilm titleAs="h1" />)
      expect(screen.getAllByRole('heading')).toHaveLength(1)
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Een bedrijf dat doorwerkt als jij slaapt.')
      const skip = screen.getByRole('link', { name: 'Film overslaan' })
      expect(document.querySelector(skip.getAttribute('href')!)).not.toBeNull()
    })

    it('starts on the opening shot: only its link can be reached, and no phone or report', () => {
      render(<ScrollFilm action={{ href: '#gesprek', text: 'Maak een afspraak' }} />)
      const links = screen.getAllByRole('link', { name: 'Maak een afspraak' })
      expect(links).toHaveLength(1)
      expect(links[0]).toHaveAttribute('href', '#gesprek')
    })
  })

  it('ScrollFilm shows the still-frame list under reduced motion', async () => {
    browser({ webgl: true, reducedMotion: true })
    render(<ScrollFilm />)
    expect(expectWholeStory()).not.toHaveClass('sr-only')
    expect(await screen.findByTestId('canvas')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Film overslaan' })).toBeNull()
  })

  it('lets a visitor with reduced motion play the film anyway, and stop it again', async () => {
    browser({ webgl: true, reducedMotion: true })
    render(<ScrollFilm />)
    expect(screen.getByText(/vraagt om minder beweging/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Film afspelen' }))
    expect(expectWholeStory()).toHaveClass('sr-only')
    expect(localStorage.getItem('bd_motion')).toBe('full')
    // the button is gone, so the focus moves to the film itself
    expect(screen.getByRole('region', { name: 'Zo werkt Black Division' })).toHaveFocus()

    await userEvent.click(screen.getByRole('button', { name: 'Stilzetten' }))
    expect(expectWholeStory()).not.toHaveClass('sr-only')
    expect(localStorage.getItem('bd_motion')).toBeNull()
  })

  it('can be stopped by anyone, and then says who did it', async () => {
    browser({ webgl: true, reducedMotion: false })
    render(<ScrollFilm />)
    await userEvent.click(screen.getByRole('button', { name: 'Stilzetten' }))
    expect(expectWholeStory()).not.toHaveClass('sr-only')
    expect(screen.getByText(/Je hebt de beweging uitgezet/)).toBeInTheDocument()
  })

  it('tells the story in text beside a floor plan without WebGL', () => {
    browser({ webgl: false, reducedMotion: false })
    render(<ScrollFilm />)
    expect(expectWholeStory()).not.toHaveClass('sr-only')
    expect(screen.queryByTestId('canvas')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Film afspelen' })).toBeNull()
    expect(document.querySelector('svg polygon')).not.toBeNull()
  })
})
