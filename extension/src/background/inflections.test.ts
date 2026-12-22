import { gzipSync } from 'node:zlib'
import { dictionary } from 'cmu-pronouncing-dictionary'
import { afterEach, expect, it, vi } from 'vitest'
import { inflectionGroups } from '../../scripts/inflections.mjs'
import { withForms } from './inflections'

afterEach(() => vi.unstubAllGlobals())

it('falls back to exact matches when the dictionary cannot load', async () => {
  const terms = [{ id: 'a', word: 'run', mastery: 'new' as const }]
  vi.stubGlobal('chrome', { runtime: { getURL: String } })
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('missing dictionary')))
  expect(await withForms(terms)).toEqual(terms)
})

it('indexes regular and irregular variants offline in both directions, including short phrases', async () => {
  const compressed = gzipSync(JSON.stringify(inflectionGroups(dictionary)))
  const fetch = vi.fn(async () => new Response(compressed))
  vi.stubGlobal('chrome', { runtime: { getURL: (path: string) => 'chrome-extension://test/' + path } })
  vi.stubGlobal('fetch', fetch)
  const pairs = [
    ['run', 'ran', 'running', 'runs'], ['running', 'run', 'ran'], ['went', 'go', 'gone'],
    ['agree', 'agreed', 'agreeing'], ['hide', 'hid', 'hidden'], ['seducer', 'seducers'],
    ['write', 'written', 'wrote', 'writing'], ['child', 'children'], ['paws', 'paw'],
    ['study', 'studies', 'studied', 'studying'], ['stop', 'stopped', 'stopping'],
    ['happy', 'happier', 'happiest'], ['big', 'bigger', 'biggest'], ['best', 'good', 'better'],
    ['Drift apart', 'drifting apart', 'drifted apart'], ['clear timetable', 'clear timetables'],
    ['hop', 'hopped', 'hopping'], ['car', 'cars'], ['box', 'boxes'],
  ]
  for (const [word, ...forms] of pairs) {
    const [term] = await withForms([{ id: 'a', word, mastery: 'learning' }])
    expect(term.forms, word).toEqual(expect.arrayContaining(forms))
    expect(term.forms).not.toContain(word)
    expect(term.forms).not.toContain('runner')
    if (word === 'car') expect(term.forms).not.toContain('caring')
    if (word === 'hop') expect(term.forms).not.toContain('hoping')
  }
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch).toHaveBeenCalledWith('chrome-extension://test/phonetics/inflections.gz')
})
