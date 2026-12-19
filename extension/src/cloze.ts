import { variants } from './background/inflections'
import { vocabularyMatcher } from './content/vocabularyMatcher'
import type { Word } from './types'

export function normalized(text: string) {
  return text.toLowerCase().trim().replace(/\s+/g, ' ').replaceAll('’', "'")
}

export type Question = { word: Word; parts: string[]; answer: string; initials: string }

// Use the surface form from the saved sentence. Repeated identical answers
// share one input. Skip ambiguous forms instead of guessing an answer.
export function questionFor(word: Word, index: Map<string, string[]>): Question | undefined {
  const text = word.sentence?.trim()
  if (!text || !word.word.trim() || word.word.length > 100 || !/[a-z]/i.test(word.word)) return
  const match = vocabularyMatcher([{ id: word.id, word: word.word, mastery: 'new', forms: variants(word.word, index) }])
  const hits = [...match(text)]
  if (!hits.length) return
  const target = hits.find(hit => hit.exact) ?? hits[0]
  const answer = text.slice(target.start, target.end).replace(/\s+/g, ' ')
  const parts = []
  let offset = 0
  for (const hit of hits) {
    if (normalized(text.slice(hit.start, hit.end)) !== normalized(answer)) {
      if (!target.exact) return
      continue
    }
    parts.push(text.slice(offset, hit.start))
    offset = hit.end
  }
  parts.push(text.slice(offset))
  if (!/[a-z]/i.test(parts.join(''))) return
  const initials = answer.split(' ').map(w => w[0] + '…').join(' ')
  return { word, parts, answer, initials }
}

export function practicePlan(words: Word[], index: Map<string, string[]>, day: string, limit: number) {
  const done = words.filter(w => w.practiced_on === day).length
  const queue: Question[] = []
  const pending = words.filter(w => w.mastery !== 'mastered' && w.practiced_on !== day)
  pending.sort((a, b) => Number(!!b.priority) - Number(!!a.priority) ||
    (a.practiced_on ?? '').localeCompare(b.practiced_on ?? '') || b.encounters - a.encounters || a.created_at - b.created_at)
  for (const word of pending) {
    if (queue.length + done >= limit) break
    const question = questionFor(word, index)
    if (question) queue.push(question)
  }
  return { done, queue }
}
