import { inflectionGroups } from './inflections.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { dictionary } from 'cmu-pronouncing-dictionary'
import { toIpa } from './phonetics.mjs'

// Load only the initials needed by the popup or service worker. No dictionary code runs on web pages.
const output = new URL('../public/phonetics/', import.meta.url)
mkdirSync(output, { recursive: true })
const shards = new Map()
for (const [entry, pronunciation] of Object.entries(dictionary)) {
  const word = entry.replace(/\(\d+\)$/, '')
  if (!/^[a-z][a-z'-]*$/.test(word)) continue
  const ipa = toIpa(pronunciation)
  if (!ipa) continue
  if (!shards.has(word[0])) shards.set(word[0], Object.create(null))
  const readings = (shards.get(word[0])[word] ??= [])
  if (!readings.includes(ipa)) readings.push(ipa)
}
for (const [letter, words] of shards) {
  writeFileSync(new URL(letter + '.bin', output), gzipSync(JSON.stringify(words)))
}

writeFileSync(new URL('inflections.gz', output), gzipSync(JSON.stringify(inflectionGroups(dictionary))))
