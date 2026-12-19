import { expect, it } from 'vitest'
import { learningStats } from './statistics'
import type { Word } from './types'

const today = new Date(2027, 0, 1, 0, 5)
const activity = [
  { day: '2026-12-31', ratings: 2, remembered: 1, attempts: 0, correct: 0 },
  { day: '2026-12-30', ratings: 0, remembered: 0, attempts: 3, correct: 2 },
  { day: '2026-12-25', ratings: 1, remembered: 1, attempts: 0, correct: 0 },
]

it('counts local days across years, separates activity types and leaves today open for a streak', () => {
  const week = learningStats([], activity, 7, today)
  expect(week).toMatchObject({ streak: 2, ratings: 2, remembered: 1, attempts: 3, correct: 2 })
  expect(week.trend).toHaveLength(7)
  expect(week.trend[0]).toMatchObject({ day: '2026-12-26', ratings: 0 })
  expect(week.trend[6].day).toBe('2027-01-01')
  const month = learningStats([], [...activity, { ...activity[1], day: '2027-01-01' }], 30, today)
  expect(month).toMatchObject({ streak: 3, ratings: 3, remembered: 2, attempts: 6, correct: 4 })
  expect(learningStats([], activity, 7, new Date(2027, 0, 2)).streak).toBe(0)
})

it('keeps counts per card but ranks unmastered terms only once', () => {
  const word: Word = { word: 'run', id: 'a', encounters: 5, mastery: 'new', created_at: 1 }
  const words: Word[] = [word, { ...word, word: 'Run', encounters: 3, mastery: 'learning' },
    { ...word, word: 'old', encounters: 12, mastery: 'mastered' }, { ...word, word: 'cat', encounters: 0 }]
  expect(learningStats(words, [], 7, today)).toMatchObject({
    counts: [2, 1, 1], total: 4, streak: 0, ratings: 0, attempts: 0, frequent: [word],
  })
})

it('uses consecutive calendar dates across daylight saving transitions', () => {
  for (const date of [new Date(2026, 2, 9, 0, 5), new Date(2026, 10, 1, 23, 55)]) {
    const { trend } = learningStats([], [], 7, date)
    expect(new Set(trend.map(row => row.day)).size).toBe(7)
    expect(trend[5].day).toBe(date.getMonth() === 2 ? '2026-03-08' : '2026-10-31')
  }
})
