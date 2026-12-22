import { expect, it } from 'vitest'
import { groupContexts } from './contexts'
import type { Word } from './types'

const one: Word = { word: ' Run ', id: 'a', mastery: 'mastered', created_at: 1, encounters: 5, sentence: 'Run home.' }
const two: Word = { ...one, word: 'run', id: 'b', mastery: 'new', sentence: 'They run a shop.', encounters: 3 }

it('groups spelling variants without changing the source cards, order or individual progress', () => {
  const groups = groupContexts([two, { ...one, word: 'running' }, one])
  expect(groups.map(g => g.key)).toEqual(['run', 'running'])
  expect(groups[0]).toMatchObject({ encounters: 5, mastered: 1, cards: [two, one] })
  expect(groups[0].cards[1]).toBe(one)
  expect(groupContexts([two])[0]).toMatchObject({ encounters: 3, mastered: 0, cards: [two] })
})

it('normalizes whitespace and apostrophes but keeps punctuation and distinct terms', () => {
  expect(groupContexts(["Don't go", 'DON’T  go', 'C', 'C++'].map(word => ({ ...one, word })))
    .map(group => group.key)).toEqual(["don't go", 'c', 'c++'])
})
