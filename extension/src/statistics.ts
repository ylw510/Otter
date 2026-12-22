import { levels, localDay } from './learning'
import type { Activity, Word } from './types'

export function learningStats(words: Word[], activity: Activity[], period: 7 | 30, now: Date) {
  const days = new Map(activity.map(row => [row.day, row]))
  function previous(offset: number) {
    // Walk calendar dates, including local 23/25-hour days.
    return localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset, 12))
  }
  const trend = Array.from({ length: period }, (_, i) => {
    const day = previous(period - 1 - i)
    return days.get(day) ?? { day, ratings: 0, remembered: 0, attempts: 0, correct: 0 }
  })
  const active = (offset: number) => {
    const record = days.get(previous(offset))
    return record && (record.ratings || record.attempts)
  }
  const start = active(0) ? 0 : 1
  let streak = 0
  while (active(streak + start)) streak++
  const sum = (key: Exclude<keyof Activity, 'day'>) => trend.reduce((total, row) => total + row[key], 0)
  const counts = levels.map(level => words.filter(w => w.mastery === level).length)
  const frequent = new Map<string, Word>()
  for (const w of words) {
    if (w.mastery === 'mastered' || !w.encounters) continue
    const key = w.word.trim().toLowerCase()
    if (w.encounters > (frequent.get(key)?.encounters ?? 0)) frequent.set(key, w)
  }
  return {
    total: words.length, counts, streak, trend,
    today: trend[trend.length - 1],
    calendar: period === 7 && trend.filter(d => d.attempts || d.ratings).length < 2,
    ratings: sum('ratings'), remembered: sum('remembered'), attempts: sum('attempts'), correct: sum('correct'),
    frequent: [...frequent.values()].sort((a, b) => b.encounters - a.encounters),
  }
}
