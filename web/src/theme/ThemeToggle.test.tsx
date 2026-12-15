import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { applyStoredTheme, ThemeToggle } from './ThemeToggle'

afterEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('ThemeToggle', () => {
  it('defaults to dark', () => {
    applyStoredTheme()
    render(<ThemeToggle />)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('button', { name: /lichte modus/i })).toBeInTheDocument()
  })

  it('switches to light, remembers it, and switches back', async () => {
    const user = userEvent.setup()
    applyStoredTheme()
    render(<ThemeToggle />)

    await user.click(screen.getByRole('button', { name: /lichte modus/i }))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('bd_theme')).toBe('light')

    await user.click(screen.getByRole('button', { name: /donkere modus/i }))
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('restores a stored light choice and ignores junk values', () => {
    localStorage.setItem('bd_theme', 'light')
    applyStoredTheme()
    expect(document.documentElement.dataset.theme).toBe('light')

    localStorage.setItem('bd_theme', '<script>')
    applyStoredTheme()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})
