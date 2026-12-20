import type { MistakeDay, Word } from './types'

export const categories = ['全部', '反复遗忘', '拼写困难', '高频生词', '长期未掌握', '易混淆', '已移出'] as const
export type Category = (typeof categories)[number]

export function weakWords(words: Word[], records: MistakeDay[], day: string) {
  const history = new Map<string, MistakeDay[]>()
  for (const row of records) {
    const rows = history.get(row.id) ?? []
    rows.push(row)
    history.set(row.id, rows)
  }
  const threshold = new Date(day + 'T00:00:00')
  threshold.setDate(threshold.getDate() - 13)
  const result = []
  for (const word of words) {
    const rows = history.get(word.id) ?? []
    const sum = (field: 'forgot' | 'spelling' | 'missed') => rows.reduce((n, row) => n + row[field], 0)
    const forgotten = sum('forgot') + sum('missed')
    const spelling = sum('spelling')
    const tags: Category[] = []
    if (word.focus === 'marked') tags.push('易混淆')
    if (forgotten >= 2) tags.push('反复遗忘')
    if (spelling >= 2) tags.push('拼写困难')
    if (word.encounters >= 3 && word.mastery !== 'mastered') tags.push('高频生词')
    if (word.mastery === 'new' && word.created_at < threshold.getTime()) tags.push('长期未掌握')
    const removed = word.focus === 'dismissed'
    if (!removed && word.focus !== 'marked' && (word.mastery === 'mastered' || (!tags.length && !forgotten && !spelling))) continue
    result.push({ word, tags, rows, removed, forgotten, spelling, errors: forgotten + spelling })
  }
  return result.sort((a, b) => b.errors - a.errors || b.word.encounters - a.word.encounters)
}
