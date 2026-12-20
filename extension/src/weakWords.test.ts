import { expect, it } from 'vitest'
import { weakWords } from './weakWords'
import type { Word } from './types'

it('classifies by card, calendar age, manual override and cumulative mistakes', () => {
  const day = '2026-03-15'
  const word: Word = { id: 'a', word: 'bank', encounters: 2, mastery: 'new', created_at: new Date('2026-03-02T00:00:00').getTime() }
  const rows = [{ id: 'a', day, forgot: 1, spelling: 1, missed: 1, drills: 1 },
    { id: 'a', day: '2026-03-14', forgot: 0, spelling: 1, missed: 0, drills: 0 }]
  expect(weakWords([word, { ...word, id: 'b' }], rows, day).map(w => w.tags)).toEqual([['反复遗忘', '拼写困难']])
  expect(weakWords([{ ...word, encounters: 3, created_at: word.created_at - 1 }], [], day)[0].tags).toEqual(['高频生词', '长期未掌握'])
  expect(weakWords([{ ...word, mastery: 'mastered' }], rows, day)).toEqual([])
  expect(weakWords([{ ...word, focus: 'marked' }], [], day)[0].tags).toEqual(['易混淆'])
  expect(weakWords([{ ...word, focus: 'dismissed' }], rows, day)[0].removed).toBe(true)
})
