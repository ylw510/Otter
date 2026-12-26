import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { pronunciation } from './pronunciation'

const entries = {
  speculation: ['ˌspɛkjəˈleɪʃən'],
  pure: ['pjʊɹ'],
  "don't": ['doʊnt', 'doʊn'],
  "sayin'": ['ˈseɪɪn'],
  'co-op': ['ˈkoʊˌɑp'],
}

beforeEach(() => {
  vi.stubGlobal('chrome', { runtime: { getURL: String } })
  vi.stubGlobal('fetch', async () => new Response(gzipSync(JSON.stringify(entries))))
})
afterEach(() => vi.unstubAllGlobals())

it.each([
  ['Speculation.', '/ˌspɛkjəˈleɪʃən/'],
  [' “pure speculation!” ', '/pjʊɹ ˌspɛkjəˈleɪʃən/'],
  ['（speculation），', '/ˌspɛkjəˈleɪʃən/'],
  ["'speculation'", '/ˌspɛkjəˈleɪʃən/'],
  ['‘don’t’', '/doʊnt/ · /doʊn/'],
  ['sayin’', '/ˈseɪɪn/'],
  ['co-op?', '/ˈkoʊˌɑp/'],
])('looks up %s without losing meaningful punctuation', async (selection, expected) => {
  expect(await pronunciation(selection)).toBe(expected)
})

it.each(['...', 'specu.lation', 'pure unknown', 'pure pure pure pure pure pure'])(
  'does not show partial or misleading IPA for %s',
  async selection => {
    expect(await pronunciation(selection)).toBe('')
  },
)
