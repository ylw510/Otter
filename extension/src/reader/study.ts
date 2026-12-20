import type { Activity, Word } from '../types'
import { localDay } from '../learning'
import type { StoryInfo } from './library'

export function normalizeAnswer(text: string) {
  return text
    .toLowerCase()
    .replaceAll('’', "'")
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .trim()
}

export function sample<T>(items: T[], count: number) {
  const copy = [...items]
  for (let i = 0; i < Math.min(count, copy.length); i++) {
    const j = i + Math.floor(Math.random() * (copy.length - i))
    const temp = copy[i]
    copy[i] = copy[j]
    copy[j] = temp
  }
  return copy.slice(0, count)
}

export function estimateVocabulary(sizes: number[], scores: number[], perBand: number) {
  let level = '低于 A1'
  for (let i = 0; i < scores.length && scores[i] >= perBand * 0.75; i++)
    level = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'][i]
  return { level, known: Math.round(sizes.reduce((n, size, i) => n + (size * scores[i]) / perBand, 0)) }
}

export function weekly(words: Word[], rows: Activity[], stories: StoryInfo[], today: string, offset = 0) {
  const date = new Date(today + 'T12:00:00')
  date.setDate(date.getDate() - offset * 7)
  const end = localDay(date)
  date.setDate(date.getDate() - 6)
  const start = localDay(date)
  const within = (day: string) => day >= start && day <= end
  const sessions = stories
    .map((s) => Object.entries(s.days).reduce((sum, [day, n]) => sum + (within(day) ? n : 0), 0))
    .filter(Boolean)
  const activity = rows.filter((r) => within(r.day))
  const total = (k: Exclude<keyof Activity, 'day'>) => activity.reduce((n, r) => n + r[k], 0)
  return {
    start,
    end,
    read: sessions.length,
    seconds: sessions.reduce((a, b) => a + b, 0),
    saved: words.filter((w) => within(localDay(new Date(w.created_at)))).length,
    reviews: total('ratings'),
    remembered: total('remembered'),
    cloze: total('attempts'),
    correct: total('correct'),
  }
}
