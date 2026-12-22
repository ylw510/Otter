import { expect, it } from 'vitest'
import { normalized, practicePlan, questionFor } from './cloze'
import type { Word } from './types'

const index = new Map([['run', ['run', 'ran', 'running']], ['drift', ['drift', 'drifted']]])
const word: Word = { id: 'a', word: 'run', sentence: 'They ran home.', mastery: 'new', created_at: 1, encounters: 0 }

it('requires the surface form, blanks repeated occurrences and normalizes apostrophes and case', () => {
  expect(questionFor(word, index)).toMatchObject({ answer: 'ran', parts: ['They ', ' home.'], initials: 'r…' })
  expect(questionFor({ ...word, sentence: 'Run, run away!' }, index)?.parts).toEqual(['', ', ', ' away!'])
  const phrase = questionFor({ ...word, word: 'drift apart', sentence: 'They drifted  apart.' }, index)
  expect(phrase).toMatchObject({ answer: 'drifted apart', initials: 'd… a…', parts: ['They ', '.'] })
  expect(normalized("  DON’T  go ")).toBe("don't go")
  expect(normalized('run')).not.toBe(normalized('ran'))
})

it('skips missing context, substrings and ambiguous variants, preferring exact matches', () => {
  for (const sentence of [undefined, 'Run!', 'The runner left.', 'They ran while I was running.']) {
    expect(questionFor({ ...word, sentence }, index)).toBeUndefined()
  }
  expect(questionFor({ ...word, sentence: 'They ran but I run.' }, index)?.answer).toBe('run')
})

it('spends a slot only on usable sentences, excludes mastered cards and prioritizes misses', () => {
  const day = '2026-01-01'
  const words: Word[] = [{ ...word, practiced_on: day }, { ...word, mastery: 'mastered' },
    { ...word, sentence: undefined }, word, { ...word, priority: true, id: 'b' }]
  const { done, queue } = practicePlan(words, index, day, 2)
  expect(done).toBe(1)
  expect(queue.map(q => q.word.id)).toEqual(['b'])
})
