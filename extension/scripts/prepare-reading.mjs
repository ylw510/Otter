// Optional maintenance step. Read extracted data files, never package code.
// Usage: node scripts/prepare-reading.mjs path/to/dict.ts path/to/words.js
import { readFileSync, writeFileSync } from 'node:fs'

const [dictionary, frequency] = process.argv.slice(2).map(path => readFileSync(path, 'utf8'))
const entries = JSON.parse(dictionary.slice(dictionary.indexOf('['), dictionary.lastIndexOf(']') + 1))
const levels = new Map()
for (const { word, cefr } of entries) {
  const term = word.toLowerCase()
  if (!/^[a-z]+$/.test(term) || !/^[abc][12]$/i.test(cefr)) continue
  const level = cefr.toUpperCase()
  if (!levels.has(term) || level < levels.get(term)) levels.set(term, level)
}
const common = new Set(Array.from(frequency.matchAll(/'([a-z]+)'/g), m => m[1]).slice(0, 5000))
const lines = []
function append(tag, words) {
  for (let i = 0; i < words.length; i += 80) lines.push(tag + ' ' + words.slice(i, i + 80).join(' '))
}
for (const band of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) {
  append(band, [...levels.keys()].filter(word => levels.get(word) === band).sort())
}
append('TOP', [...common].sort())
writeFileSync(new URL('../public/reading/levels.txt', import.meta.url), lines.join('\n') + '\n')
