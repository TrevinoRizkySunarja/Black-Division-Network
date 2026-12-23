import { reasonLabel } from '../src/screens/reasons'

describe('reasonLabel', () => {
  it('shows every risk flag from the agents in Dutch', () => {
    expect(reasonLabel('refund, complaint')).toBe('terugbetaling, klacht')
    expect(reasonLabel('returns, asks_for_human')).toBe('wil iets retourneren, wil een mens spreken')
    expect(reasonLabel('asked 3 times without an answer')).toBe('3 keer gevraagd zonder antwoord')
  })
})
