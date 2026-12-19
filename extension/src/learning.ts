import type { Mastery, Word } from './types'

export const levels = ['new', 'learning', 'mastered'] as const
export const levelNames = { new: '生词', learning: '学习中', mastered: '已掌握' }
export const dailyLimit = 10

export function localDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

export function isMastery(value: unknown): value is Mastery {
  return levels.some(level => level === value)
}

// Count today's ratings even when the answer moved a card to mastered.
export function dailyReview(words: Word[], day: string) {
  const done = Math.min(dailyLimit, words.filter(w => w.reviewed_on === day).length)
  const pending = words.filter(w => w.mastery !== 'mastered' && w.reviewed_on !== day)
  pending.sort((a, b) => (a.reviewed_on ?? '').localeCompare(b.reviewed_on ?? '') ||
    a.created_at - b.created_at || a.id.localeCompare(b.id))
  const total = Math.min(dailyLimit, done + pending.length)
  return { done, total, next: done < total ? pending[0] : undefined }
}
