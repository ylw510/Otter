import { expect, it } from 'vitest'
import { vocabularyMatcher } from './vocabularyMatcher'

const match = vocabularyMatcher([
  { id: '0', word: 'drift', mastery: 'new' },
  { id: '1', word: 'drift apart', mastery: 'learning' },
  { id: '2', word: 'paws', mastery: 'learning' },
  { id: '3', word: 'Paws', mastery: 'new' },
  { id: '4', word: "don't", mastery: 'learning' },
  { id: '5', word: 'C++', mastery: 'new' },
])

function hits(text: string) {
  return [...match(text)].map(({ start, end, level }) => [text.slice(start, end), level])
}

it('prefers complete phrases, handles whitespace and keeps exact offsets', () => {
  expect(hits('🦦 They DRIFT\napart. 漂流drift!')).toEqual([['DRIFT\napart', 'learning'], ['drift', 'new']])
})

it('respects whole words and gives new cards priority across duplicate contexts', () => {
  expect(hits('paws paws2 pawsome drifted _paws Paws')).toEqual([['paws', 'new'], ['Paws', 'new']])
})

it('treats punctuation literally and matches both kinds of apostrophes', () => {
  expect(hits("Don’t use C++ if you don't like it.")).toEqual([
    ['Don’t', 'learning'], ['C++', 'new'], ["don't", 'learning'],
  ])
})

it('keeps the longest match, then the exact spelling and all its contexts', () => {
  const lookup = vocabularyMatcher([
    { id: 'run', word: 'run', mastery: 'new', forms: ['ran', 'running', 'runs'] },
    { id: 'race', word: 'running', mastery: 'learning', forms: ['run', 'ran'] },
    { id: 'race2', word: 'RUNNING', mastery: 'learning' },
    { id: 'phrase', word: 'run out', mastery: 'learning', forms: ['ran out', 'running out'] },
  ])
  const text = 'running run Ran OUT, ran. runners outrun'
  expect([...lookup(text)].map(m => [text.slice(m.start, m.end), m.level, m.ids])).toEqual([
    ['running', 'learning', ['race', 'race2']],
    ['run', 'new', ['run']],
    ['Ran OUT', 'learning', ['phrase']],
    ['ran', 'new', ['run', 'race']],
  ])
})
