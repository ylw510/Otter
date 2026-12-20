import type { Mastery, StudySettings, Word } from './types'

export const levels = ['new', 'learning', 'mastered'] as const
export const levelNames = { new: '生词', learning: '学习中', mastered: '已掌握' }
export const defaultStudy: StudySettings = { limit: 10, reviewMastered: false }
export const dayMs = 86_400_000

export function validLimit(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 100
}

export function readStudySettings(value: unknown): StudySettings {
  const settings = value as Partial<StudySettings> | undefined
  return {
    limit: validLimit(settings?.limit) ? settings.limit : defaultStudy.limit,
    reviewMastered: settings?.reviewMastered === true,
  }
}

export function localDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

export function isMastery(value: unknown): value is Mastery {
  return levels.some(level => level === value)
}

// Legacy reviews have only a calendar date. Keep their same-day progress.
export function dueAt(word: Word, settings: StudySettings) {
  if (word.mastery === 'mastered') {
    if (!settings.reviewMastered) return Infinity
    const last = word.schedule?.last_review ?? (word.reviewed_on
      ? new Date(word.reviewed_on + 'T00:00:00').getTime() : word.created_at)
    return Math.max(last + 30 * dayMs, word.schedule?.due ?? 0)
  }
  if (word.priority) return 0
  if (word.schedule) return word.schedule.due
  return word.reviewed_on ? new Date(word.reviewed_on + 'T24:00:00').getTime() : 0
}

export function dailyReview(words: Word[], now: number, settings = defaultStudy) {
  const day = localDay(new Date(now))
  const done = words.filter(w => w.reviewed_on === day).length
  const due = words.map(word => ({ word, time: dueAt(word, settings) }))
    .filter(({ time }) => Number.isFinite(time))
  const pending = due.filter(({ time }) => time <= now)
  // A same-day learning step never uses a second slot.
  const repeats = pending.filter(({ word }) => word.reviewed_on === day).length
  const slots = Math.max(0, settings.limit - done)
  const available = pending.filter(({ word }) => slots > 0 || word.reviewed_on === day)
  available.sort((a, b) =>
    Number(!!b.word.priority) - Number(!!a.word.priority) ||
    Number(!!b.word.schedule) - Number(!!a.word.schedule) ||
    a.time - b.time || a.word.created_at - b.word.created_at || a.word.id.localeCompare(b.word.id))
  const total = done + Math.min(slots, pending.length - repeats)
  const tomorrow = new Date(now)
  tomorrow.setHours(24, 0, 0, 0)
  const nextDue = due.reduce((time, item) => {
    const earliest = !slots && item.word.reviewed_on !== day ? tomorrow.getTime() : now
    return Math.min(time, Math.max(earliest, item.time))
  }, Infinity)
  return { done, total, next: available[0]?.word, nextDue, remaining: total - done + repeats }
}
