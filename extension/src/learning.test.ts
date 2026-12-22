import { grades, preview, rate, validSchedule } from './schedule'
import { expect, it } from 'vitest'
import { dailyReview, dayMs, defaultStudy, dueAt, localDay } from './learning'
import type { Word } from './types'

const today = '2026-05-01'
const now = new Date(2026, 4, 1, 12).getTime()
const tomorrow = new Date(2026, 4, 2).getTime()
function card(n: number, overrides: Partial<Word> = {}): Word {
  return { encounters: 0, word: 'sample', id: String(n), mastery: 'new', created_at: n, ...overrides }
}

it('uses the local calendar date across month and year boundaries', () => {
  expect(localDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  expect(localDay(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01')
})

it('prioritizes missed cloze items and due FSRS cards, preserving the legacy calendar date', () => {
  const due = card(4, rate(card(4), 3, now - 20 * dayMs))
  const old = card(3, { reviewed_on: today })
  const unseen = card(2)
  const missed = card(5, { priority: true })
  expect(dailyReview([unseen, old, due, missed], now)).toMatchObject({ done: 1, total: 4, next: missed })
  expect(dailyReview([unseen, old, due], now).next).toEqual(due)
  expect(dailyReview([old], now).nextDue).toBe(tomorrow)
  expect(dailyReview([old], tomorrow).next).toEqual(old)
})

it('counts repeat steps without spending another slot and resets the limit at midnight', () => {
  const words = Array.from({ length: 10 }, (_, i) => card(i, { reviewed_on: today }))
  words[0].mastery = 'mastered'
  words.push(card(11))
  expect(dailyReview(words, now)).toMatchObject({ done: 10, total: 10, next: undefined, nextDue: tomorrow })
  expect(dailyReview(words, tomorrow)).toMatchObject({ done: 0, total: 10, next: words[10] })
  Object.assign(words[1], rate(words[1], 1, now))
  expect(dailyReview(words, now).nextDue).toBe(now + 600000)
  expect(dailyReview(words, now + 600000)).toMatchObject({ done: 10, total: 10, remaining: 1, next: words[1] })
})

it('uses the same intervals for FSRS previews and persisted ratings, including subsequent reviews', () => {
  const word = card(1)
  expect(preview(word, now).map(p => p.interval)).toEqual(['10 分钟', '15 分钟', '2 天', '8 天'])
  for (const grade of grades) {
    const first = card(1, rate(word, grade, now))
    const schedule = first.schedule!
    expect(validSchedule(schedule)).toBe(true)
    expect(schedule.due - now).toBe([600000, 900000, 2 * dayMs, 8 * dayMs][grade - 1])
    const next = rate(first, 3, schedule.due).schedule
    expect(next.reps).toBe(2)
    expect(next.stability).not.toBe(schedule.stability)
    expect(preview(first, schedule.due)[2].interval).toBe(next.scheduled_days + ' 天')
    expect(validSchedule(next)).toBe(true)
  }
  expect(() => rate(word, 5 as never, now)).toThrow('无效')
})

it('opts mastered cards into low-frequency reviews and returns forgotten ones to active learning', () => {
  const settings = { ...defaultStudy, reviewMastered: true }
  const word = card(1, { mastery: 'mastered', created_at: now })
  expect(dueAt(word, defaultStudy)).toBe(Infinity)
  expect(dueAt(word, settings)).toBe(now + 30 * dayMs)
  const first = card(1, rate(word, 3, now))
  expect(first.mastery).toBe('mastered')
  expect(dueAt(first, settings)).toBe(now + 30 * dayMs)
  expect(rate(first, 1, now + 30 * dayMs).mastery).toBe('new')
  expect(rate(first, 2, now + 30 * dayMs).mastery).toBe('learning')
})
