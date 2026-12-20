import { describe, expect, it } from 'vitest'
import { reasonLabel } from './reasons'

describe('reasonLabel', () => {
  it('translates known reasons and flags to Dutch', () => {
    expect(reasonLabel('low confidence')).toBe('lage zekerheid')
    expect(reasonLabel('refund, angry')).toBe('terugbetaling, boos')
    expect(reasonLabel('asked 3 times without an answer')).toBe('3 keer gevraagd zonder antwoord')
    expect(reasonLabel('agents unavailable')).toBe('agents niet bereikbaar')
    expect(reasonLabel('reply to contact form')).toBe('antwoord op contactformulier')
  })

  it('keeps unknown text and empty values', () => {
    expect(reasonLabel('iets anders')).toBe('iets anders')
    expect(reasonLabel(null)).toBeNull()
    expect(reasonLabel('constructor')).toBe('constructor')
    expect(reasonLabel('toString, refund')).toBe('toString, terugbetaling')
  })
})
