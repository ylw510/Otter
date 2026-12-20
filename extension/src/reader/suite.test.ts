import { expect, it } from 'vitest'
import { aggregate } from '../background/usage'
import { questions, lessonPrompt } from './lessons'
import { estimateVocabulary, normalizeAnswer, weekly, sample } from './study'
import { splitStory, cleanLabels, type StoryInfo } from './library'
import { formatCards } from './export'
import type { Word } from '../types'

const card: Word = {
  id: '1',
  word: 'otter',
  translation: '海獭',
  created_at: new Date('2026-01-01T11:00').getTime(),
  mastery: 'new',
  encounters: 1,
  tags: ['Sea life'],
  book: 'Nature',
}
it('preserves paragraph and sentence positions and cleans card labels', () => {
  const p = splitStory('The otter swims. It rests!\n\nA second paragraph.')
  expect(p.map((row) => row.map((x) => x.index))).toEqual([[0, 1], [2]])
  expect(cleanLabels({ book: ' Sea ', tags: ['ice', ' ', ' ice '] })).toEqual({ book: 'Sea', tags: ['ice'] })
})
it('grades dictation and estimates vocabulary by each sampled band', () => {
  expect(normalizeAnswer('Don’t swim, yet!')).toBe(normalizeAnswer("don't  swim yet"))
  expect(estimateVocabulary([100, 200, 100], [5, 4, 3], 5)).toEqual({ known: 320, level: 'A2' })
  expect(new Set(sample([1, 2, 3], 7)).size).toBe(3)
})
it('compares calendar weeks across year boundaries', () => {
  const days = { '2025-12-30': 10, '2026-01-01': 25, '2025-12-24': 50 }
  const stories = [{ days } as StoryInfo]
  const rows = [{ day: '2025-12-29', ratings: 4, remembered: 3, correct: 2, attempts: 3 }]
  expect(weekly([card], rows, stories, '2026-01-03')).toMatchObject({
    seconds: 35,
    saved: 1,
    reviews: 4,
    correct: 2,
  })
  expect(weekly([card], rows, stories, '2026-01-03', 1)).toMatchObject({ seconds: 50, saved: 0, reviews: 0 })
})
it('rejects malformed questions and restricts lesson data and size', () => {
  const q = { prompt: 'What?', answer: 0, choices: ['a', 'b', 'c', 'd'], reason: 'Because' }
  expect(questions(JSON.stringify({ questions: [q, q, q] }))).toHaveLength(3)
  expect(() => questions(JSON.stringify({ questions: [q, q, { ...q, answer: 4 }] }))).toThrow()
  expect(() => lessonPrompt({ kind: 'story', terms: ['x'], level: 'ZZ' })).toThrow()
  expect(() => lessonPrompt({ kind: 'quiz', text: 'a'.repeat(5001) })).toThrow()
  expect(lessonPrompt({ kind: 'story', terms: ['otter', 'drift apart'], level: 'B2' }).input).toEqual({
    text: 'otter\ndrift apart',
  })
})
it('counts usage without inventing tokens for unknown usage', () => {
  const rows = aggregate(aggregate([], 'm', '2026-01-01', 12, 8), 'm', '2026-01-01')
  expect(rows[0]).toMatchObject({ input: 12, output: 8, requests: 2, unknown: 1 })
  expect(aggregate(rows, 'other', '2026-01-01')).toHaveLength(2)
})
it('exports cards to safe CSV, plain Anki text and Markdown tables', () => {
  const odd = { ...card, word: '=FORMULA()', sentence: 'A | B "quoted"\nand more' }
  expect(formatCards([odd], 'CSV')).toContain(`"'=FORMULA()"`)
  expect(formatCards([odd], 'CSV')).toContain('""quoted""')
  expect(formatCards([odd], 'Markdown')).toContain('A \\| B')
  expect(formatCards([odd], 'Anki').split('\n').at(-1)?.split('\t')).toHaveLength(3)
  expect(formatCards([card], 'Anki')).toContain('Nature Sea_life')
})
