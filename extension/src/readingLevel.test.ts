import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { analyzeReading, parseLevels } from './readingLevel'
import type { Word } from './types'

const lexicon = parseLevels('A1 we run the it\nA2 day\nB1 ocean\nB2 research\nC1 substantial\nC2 paradigm\nTOP we run day')
const index = new Map([['run', ['run', 'ran', 'running']], ['ran', ['run', 'ran', 'running']]])
const base: Word = { word: 'run', id: 'a', mastery: 'mastered', created_at: 1, encounters: 3 }

it('loads the packaged word lists with levels and frequency data', () => {
  const { levels, common } = parseLevels(readFileSync(new URL('../public/reading/levels.txt', import.meta.url), 'utf8'))
  expect(levels.size).toBeGreaterThan(9000)
  expect(new Set(levels.values()).size).toBe(6)
  expect(common.size).toBe(5000)
  expect(common.has('the')).toBe(true)
})

it('counts distinct saved terms and repeated matches without changing encounter totals', () => {
  const report = analyzeReading('We ran. We run. They took it for granted. The ocean.', [
    base, { ...base, word: 'Run', mastery: 'learning', id: 'b' },
    { ...base, word: 'take … for granted', mastery: 'new', id: 'c' },
    { ...base, word: 'ocean', id: 'd' },
  ], index, lexicon)
  expect(report).toMatchObject({ total: 11, saved: 3, active: 2, minutes: 1, level: undefined })
  expect(report.focus).toMatchObject([
    { word: 'Run', count: 2, mastery: 'learning', sentence: 'We ran.' },
    { word: 'take … for granted', count: 1, sentence: 'They took it for granted.' },
  ])
  expect(report.advanced).toEqual([])
  expect(base.encounters).toBe(3)
})

it('uses the first sentence for preview and omits candidates inside saved phrases', () => {
  const text = 'We run the research. Ocean life. The ocean is vast.'
  const report = analyzeReading(text, [{ ...base, word: 'the research' }], index, lexicon)
  expect(report.advanced).toEqual([{ word: 'Ocean', count: 2, band: 'B1', sentence: 'Ocean life.' }])
  expect(report.active).toBe(0)
})

it('uses coverage and sample size cutoffs instead of labeling unknown words C2', () => {
  expect(analyzeReading('', [], index, lexicon)).toMatchObject({ total: 0, minutes: 0, level: undefined })
  expect(analyzeReading('we '.repeat(29), [], index, lexicon).level).toBeUndefined()
  expect(analyzeReading('unknown '.repeat(50) + 'run', [], index, lexicon).level).toBeUndefined()
  const simple = analyzeReading('We ran. '.repeat(91), [], index, lexicon)
  expect(simple).toMatchObject({ total: 182, known: 182, minutes: 2, level: 'A1', counts: [182, 0, 0, 0, 0, 0] })
  expect(analyzeReading('We run '.repeat(20), [], index, lexicon).level).toBe('A2')
  expect(analyzeReading('We run substantial research. '.repeat(10), [], index, lexicon).level).toBe('C2')
})
