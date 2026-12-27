import { expect, it } from 'vitest'
import type { Assignment, Check } from '../types'
import { isRight, judge, rightAnswer } from './checks'

const check = (key: string, weight: Check['weight'], bad: Check['bad'] = 'yes'): Check => ({ key, weight, bad, question: key, why: '', where: '' })
const list = [check('a', 3), check('b', 1, 'no'), check('c', 2), check('d', 1), check('e', 1)]
const all = (extra = {}) => ({ a: 'no', b: 'yes', c: 'no', d: 'no', e: 'no', ...extra }) as const

it('warns at once for one heavy signal, also with questions left', () => {
  expect(judge(list, { a: 'yes' })).toMatchObject({ level: 'many', left: 4 })
})
it('waits for every answer before it says there is little to see', () => {
  expect(judge(list, { b: 'yes' })).toMatchObject({ level: 'open', title: 'Nog 4 vragen' })
  expect(judge(list, all())).toMatchObject({ level: 'none' })
})
it('knows which answer is the bad one, and puts the heaviest first', () => {
  expect(judge(list, all({ b: 'no', c: 'yes' }))).toMatchObject({ level: 'some', bad: [{ key: 'c' }, { key: 'b' }] })
  expect(judge(list, all({ b: 'no', c: 'yes', d: 'yes' })).level).toBe('many')
})
it('counts not knowing as knowing too little', () => {
  expect(judge(list, all({ a: 'unknown' })).level).toBe('unknown')
})
it('never says that something is safe', () => {
  const outcomes = [judge(list, all()), judge(list, {}), judge(list, all({ a: 'yes' })), judge(list, all({ d: 'yes' })), judge(list, all({ a: 'unknown' }))]
  for (const o of outcomes) expect(`${o.title} ${o.text}`).not.toMatch(/veilig|betrouwbaar|goedgekeurd|in orde/i)
})

const task = (extra: Partial<Assignment>): Assignment => ({ key: 'k', title: '', level: 1, topic: '', task: '', kind: 'number', question: '', explain: '', links: [], ...extra })
it('checks answers: a choice by its text or place, a number within its tolerance', () => {
  expect(isRight(task({ kind: 'choice', options: ['ja', 'nee'], answer: 1 }), 'nee')).toBe(true)
  expect(isRight(task({ kind: 'choice', options: ['ja', 'nee'], answer: 'ja' }), 'nee')).toBe(false)
  expect(isRight(task({ answer: 18.2, tolerance: 0.1 }), '18,3')).toBe(true)
  expect(isRight(task({ answer: 18.2, tolerance: 0.1 }), '18,4')).toBe(false)
  expect(isRight(task({ answer: 5 }), 'vijf')).toBe(false)
  expect(isRight(task({ kind: 'open' }), 'iets')).toBeNull()
  expect(rightAnswer(task({ kind: 'choice', options: ['ja', 'nee'], answer: 1 }))).toBe('nee')
  expect(rightAnswer(task({ answer: 18.25 }))).toBe('18,25')
})
