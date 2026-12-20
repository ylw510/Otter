import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs'
import { dayMs } from './learning'
import type { Schedule, Word } from './types'

const scheduler = fsrs({
  request_retention: 0.9, enable_fuzz: false,
  learning_steps: ['10m'], relearning_steps: ['10m'],
})
export const grades = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const
export const gradeLabels = { 1: '忘记', 2: '困难', 3: '良好', 4: '简单' }

export function validSchedule(s: Schedule) {
  const integer = (v: number) => Number.isSafeInteger(v) && v >= 0
  return s && integer(s.last_review) && integer(s.due) && s.due > s.last_review && s.due <= 8640000000000000 &&
    Number.isFinite(s.stability) && s.stability > 0 && s.stability <= 36500 &&
    Number.isFinite(s.difficulty) && s.difficulty >= 1 && s.difficulty <= 10 &&
    integer(s.scheduled_days) && integer(s.elapsed_days) && integer(s.learning_steps) &&
    integer(s.reps) && s.reps > 0 && integer(s.lapses) && s.lapses <= s.reps && [1, 2, 3].includes(s.state)
}

function scheduled(word: Word, grade: Grade, card: Card) {
  const mastery = grade === Rating.Again ? 'new' :
    word.mastery === 'mastered' && grade >= Rating.Good ? 'mastered' : 'learning'
  const last_review = card.last_review!.getTime()
  const due = Math.max(card.due.getTime(), mastery === 'mastered' ? last_review + 30 * dayMs : 0)
  const schedule: Schedule = { ...card, due, last_review }
  return { mastery, schedule } as const
}

export function preview(word: Word, now: number) {
  const choices = scheduler.repeat(word.schedule ?? createEmptyCard(now), now)
  return grades.map(grade => {
    const { schedule } = scheduled(word, grade, choices[grade].card)
    const delta = schedule.due - now
    const interval = delta >= dayMs ? Math.round(delta / dayMs) + ' 天' : Math.max(1, Math.round(delta / 60000)) + ' 分钟'
    return { grade, interval }
  })
}

export function rate(word: Word, grade: Grade, now: number) {
  if (!grades.includes(grade)) throw new Error('无效的复习评分')
  return scheduled(word, grade, scheduler.next(word.schedule ?? createEmptyCard(now), now, grade).card)
}
