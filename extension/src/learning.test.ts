import { expect, it } from 'vitest'
import { dailyReview, localDay } from './learning'
import type { Word } from './types'

const today = '2026-05-01'
const tomorrow = '2026-05-02'
function card(n: number, overrides: Partial<Word> = {}): Word {
  return { encounters: 0, word: 'sample', id: String(n), mastery: 'new', created_at: n, ...overrides }
}

it('uses the local calendar date across month and year boundaries', () => {
  expect(localDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  expect(localDay(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01')
})

it('prioritizes unseen and least recently reviewed cards, skipping mastered ones', () => {
  const words = [card(1, { mastery: 'mastered' }), card(2, { reviewed_on: today }),
    card(3, { reviewed_on: '2026-04-30' }), card(4)]
  expect(dailyReview(words, today)).toEqual({ done: 1, total: 3, next: words[3] })
  expect(dailyReview(words.slice(0, 3), tomorrow)).toEqual({ done: 0, total: 2, next: words[2] })
})

it('keeps a completed session complete and starts the next day with pending cards', () => {
  const words = Array.from({ length: 10 }, (_, i) => card(i, { reviewed_on: today }))
  words[0].mastery = 'mastered'
  words.push(card(11))
  expect(dailyReview(words, today)).toEqual({ done: 10, total: 10, next: undefined })
  expect(dailyReview(words, tomorrow)).toEqual({ done: 0, total: 10, next: words[10] })
  expect(dailyReview([words[0]], tomorrow).total).toBe(0)
})
