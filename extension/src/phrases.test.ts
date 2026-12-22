import { expect, it } from 'vitest'
import { phraseAt, phraseSurface } from './phrases'
import { vocabularyMatcher } from './content/vocabularyMatcher'
import { questionFor } from './cloze'

it.each([
  ['They went all out to welcome us.', 'out', 'go all out'],
  ['She took his help for granted.', 'took', 'take … for granted'],
  ['They take their clean water for granted.', 'granted', 'take … for granted'],
  ['We looked it up.', 'up', 'look … up'],
  ['They came up  with a plan.', 'came', 'come up with'],
  ['The teams were drifting apart.', 'apart', 'drift apart'],
  ['The launch was a piece of cake.', 'piece', 'a piece of cake'],
  ['Heavy rain began at noon.', 'rain', 'heavy rain'],
  ['As a result of the storm', 'result', 'as a result of'],
  ['We made sense of the message.', 'sense', 'make sense of'],
])('matches the expression around the selection in %s', (sentence, selected, term) => {
  const match = phraseAt(sentence, sentence.indexOf(selected), selected.length)
  expect(match?.term).toBe(term)
  expect(match?.meaning).toBeTruthy()
  expect(match?.surface).toBe(phraseSurface(term, sentence))
})

it('uses the selected occurrence and skips unrelated objects, punctuation, clauses and long gaps', () => {
  const text = 'I took notes and took it for granted.'
  expect(phraseAt(text, text.indexOf('took'), 4)).toBeUndefined()
  expect(phraseAt(text, text.lastIndexOf('took'), 4)?.surface).toBe('took it for granted')
  for (const [line, selection] of [
    ['I took his help for granted.', 'help'], ['take it. For granted.', 'take'],
    ['take one two three four five six for granted', 'take'], ['undertake it for granted', 'take'],
    ['look forward tomorrow', 'look'], ['we take it for granteds', 'take'],
  ]) expect(phraseAt(line, line.indexOf(selection), selection.length)).toBeUndefined()
})

it('highlights complete expressions across inflections and retains all independent active contexts', () => {
  const match = vocabularyMatcher([
    { word: 'take', id: 'single', mastery: 'learning', forms: ['took'] },
    { word: 'take … for granted', id: '1', mastery: 'learning' },
    { word: 'TAKE … FOR GRANTED', id: '2', mastery: 'new' },
  ])
  const text = 'She took his help for granted. I take notes. We take it for granted.'
  const hits = [...match(text)].map(m => [text.slice(m.start, m.end), m.ids, m.level])
  expect(hits).toEqual([
    ['took his help for granted', ['1', '2'], 'new'], ['take', ['single'], 'learning'],
    ['take it for granted', ['1', '2'], 'new'],
  ])
})

it('preserves a literal selection over a pattern of equal length', () => {
  const match = vocabularyMatcher([
    { word: 'pick … up', id: '1', mastery: 'new' },
    { word: 'picked it up', id: '2', mastery: 'learning' },
  ])
  expect([...match('I picked it up.')][0].ids).toEqual(['2'])
})

it('can practice the actual text saved from an expression in its original sentence', () => {
  const question = questionFor({
    word: 'take … for granted', sentence: 'She took his help for granted.',
    mastery: 'new', id: '1', encounters: 0, created_at: 1,
  }, new Map())
  expect(question).toMatchObject({ answer: 'took his help for granted', parts: ['She ', '.'] })
})
