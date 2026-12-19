import { expect, it } from 'vitest'
import { vocabularyMatcher } from './vocabularyMatcher'

const match = vocabularyMatcher([
  { word: 'drift', mastery: 'new' },
  { word: 'drift apart', mastery: 'learning' },
  { word: 'paws', mastery: 'learning' },
  { word: 'Paws', mastery: 'new' },
  { word: "don't", mastery: 'learning' },
  { word: 'C++', mastery: 'new' },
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
