import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { builtInText, forgetPublishedText } from './text'
import { WorldPreview } from './WorldPreview'

afterEach(() => { vi.unstubAllGlobals(); forgetPublishedText() })

it('shows a page with the given text as plain text, without header, footer, film or request', () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const text = { ...builtInText('books'), line: 'Regel <b>uit de editor</b>', need: ['Alleen dit'] }
  document.title = 'Portaal'
  const { container } = render(<WorldPreview worldKey="books" text={text} />, { wrapper: MemoryRouter })
  expect(container.textContent).toContain('Regel <b>uit de editor</b>')
  expect(container.textContent).toContain('Alleen dit')
  expect(container.querySelector('.site-header, footer, video')).toBeNull()
  expect(container.querySelector('[inert]')).not.toBeNull()
  expect(document.title).toBe('Portaal')
  expect(fetch).not.toHaveBeenCalled()
})
