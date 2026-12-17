import { expect, it } from 'vitest'
import { dictionary } from 'cmu-pronouncing-dictionary'
import { toIpa } from '../../scripts/phonetics.mjs'

it.each([
  ['billows', 'ˈbɪloʊz'], ['otter', 'ˈɑtɚ'], ['hello', 'həˈloʊ'],
  ['computer', 'kəmˈpjutɚ'], ['drop', 'dɹɑp'], ['out', 'aʊt'],
])('converts the bundled pronunciation of %s to American IPA', (word, expected) => {
  expect(toIpa(dictionary[word])).toBe(expected)
})
