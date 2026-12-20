import { variants } from './background/inflections'
import { groupContexts } from './contexts'
import { vocabularyMatcher } from './content/vocabularyMatcher'
import type { Mastery, Word } from './types'
import { wordMeaning } from './utils/wordMeaning'

export const bands = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

export function parseLevels(data: string) {
  const levels = new Map<string, number>()
  const common = new Set<string>()
  for (const line of data.trim().split(/\r?\n/)) {
    const [tag, ...words] = line.split(' ')
    for (const word of words) {
      if (tag === 'TOP') common.add(word)
      else if (bands.includes(tag)) levels.set(word, bands.indexOf(tag))
    }
  }
  return { levels, common }
}

export type FocusTerm = {
  word: string
  count: number
  sentence: string
  meaning?: string
  mastery?: Mastery
  band?: string
}

// Use the 90th percentile of recognized tokens. Long sentences and a
// substantial share of less frequent, advanced words can add one band.
function estimate(counts: number[], known: number, total: number, sentences: number, rare: number) {
  if (total < 30 || known < total / 2) return
  let accumulated = 0
  const index = counts.findIndex(count => (accumulated += count) >= known * 0.9)
  const adjustment = total / sentences >= 24 || rare / known >= 0.12 ? 1 : 0
  return bands[Math.min(bands.length - 1, index + adjustment)]
}

function context(text: string, start: number, end: number) {
  const stops = /[.!?。！？\n]/
  let left = start
  let right = end
  while (left && start - left < 180 && !stops.test(text[left - 1])) left--
  while (right < text.length && right - end < 180 && !stops.test(text[right])) right++
  if (right < text.length && stops.test(text[right])) right++
  return text.slice(left, right).trim()
}

export function analyzeReading(text: string, cards: Word[], index: Map<string, string[]>, lexicon: ReturnType<typeof parseLevels>) {
  const groups = groupContexts(cards)
  const definitions = new Map(groups.map(group => [group.key, group]))
  const match = vocabularyMatcher(groups.map(({ key }) => ({
    word: key, id: key, mastery: 'new', forms: variants(key, index),
  })))
  const { levels, common } = lexicon
  const saved = new Map<string, FocusTerm>()
  const candidates = new Map<string, FocusTerm>()
  const counts = bands.map(() => 0)
  let total = 0
  let sentences = 0
  let rare = 0
  let known = 0
  for (const line of text.split(/\n+/)) {
    if (!/[a-z]/i.test(line)) continue
    const covered = []
    for (const { ids, start, end } of match(line)) {
      covered.push({ start, end })
      for (const id of ids) {
        const existing = saved.get(id)
        if (existing) { existing.count++; continue }
        const group = definitions.get(id)!
        const first = group.cards.find(card => card.mastery === 'new') ??
          group.cards.find(card => card.mastery === 'learning') ?? group.cards[0]
        saved.set(id, { word: first.word, count: 1, sentence: context(line, start, end),
          mastery: first.mastery, meaning: wordMeaning(first).split('\n')[0] })
      }
    }
    sentences += line.split(/[.!?。！？]+/).filter(s => /[a-z]/i.test(s)).length
    let i = 0
    for (const token of line.matchAll(/[a-z]+(?:['’][a-z]+)*/gi)) {
      total++
      const raw = token[0]
      const word = raw.toLowerCase().replace(/['’]s$/, '')
      const lemma = levels.has(word) ? word : index.get(word)?.find(form => levels.has(form))
      if (!lemma) continue
      const band = levels.get(lemma)!
      known++
      counts[band]++
      const uncommon = !common.has(lemma) && !common.has(word)
      if (band >= 3 && uncommon) rare++
      while (covered[i]?.end <= token.index) i++
      if (covered[i]?.start <= token.index || band < 2 || (band === 2 && !uncommon)) continue
      const existing = candidates.get(lemma)
      if (existing) existing.count++
      else candidates.set(lemma, { word: raw, count: 1, band: bands[band],
        sentence: context(line, token.index, token.index + raw.length) })
    }
  }
  const byCount = (a: FocusTerm, b: FocusTerm) => b.count - a.count
  const active = [...saved.values()].filter(term => term.mastery !== 'mastered').sort(byCount)
  const advanced = [...candidates.values()].sort((a, b) => byCount(a, b) || b.band!.localeCompare(a.band!))
  return {
    total, unfamiliar: active.length + candidates.size, minutes: Math.ceil(total / 180), saved: saved.size, active: active.length, counts,
    known, level: estimate(counts, known, total, sentences, rare),
    focus: active.slice(0, 20), advanced: advanced.slice(0, 12),
  }
}
