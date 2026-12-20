import { useState } from 'react'
import type { Grade } from 'ts-fsrs'
import { Icon } from '../../Icon'
import { levelNames, type dailyReview } from '../../learning'
import { gradeLabels, preview } from '../../schedule'
import type { Word } from '../../types'
import { rateReview } from '../../utils/storage'
import { wordMeaning } from '../../utils/wordMeaning'
import { Phonetic } from '../components/Phonetic'
import { SpeakButton } from '../components/SpeakButton'

const colors = {
  1: 'text-rose-800 bg-rose-50 hover:bg-rose-100',
  2: 'text-amber-900 bg-amber-50 hover:bg-amber-100',
  3: 'text-blue-800 bg-blue-50 hover:bg-blue-100',
  4: 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100',
}

function RecallCard({ word, day, now }: { word: Word; day: string; now: number }) {
  const [revealed, setRevealed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const meaning = wordMeaning(word)

  async function submit(grade: Grade) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await rateReview({ id: word.id, grade, day, reps: word.schedule?.reps ?? 0 })
      // WORDS_CHANGED refreshes the queue after the SQLite transaction commits.
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存复习进度失败')
      setBusy(false)
    }
  }

  return (
    <article className="panel flex min-h-0 flex-col [overflow-wrap:anywhere]">
      <div className="overflow-y-auto px-1 pb-3 [scrollbar-width:thin]">
        <div className="flex flex-col items-center gap-1 py-4">
          <span className="text-xs font-medium text-otter-muted">
            {word.priority ? '填空错题 · 重点复习' : levelNames[word.mastery]}
          </span>
          <div className="flex items-center justify-center gap-2">
            <h3 lang="en" className="text-center text-2xl font-bold">{word.word}</h3>
            <SpeakButton text={word.word} />
          </div>
          <Phonetic text={word.word} />
        </div>
        {word.sentence && word.sentence.trim() !== word.word.trim() && (
          <p lang="en" className="mb-3 rounded-xl bg-otter-canvas p-3 text-sm leading-relaxed text-otter-muted">{word.sentence}<SpeakButton text={word.sentence} sentence /></p>
        )}
        {revealed && <p role="status" className="whitespace-pre-line text-sm leading-relaxed">
          {meaning || '这张词卡还没有释义。可以先自评，稍后在词库中补充。'}
        </p>}
      </div>
      {error && <p role="alert" className="mb-2 text-xs text-otter-danger">{error}</p>}
      {revealed ? (
        <div className="border-t border-otter-border pt-3">
          <p className="mb-2 text-center text-xs text-otter-muted">回忆得怎么样？ · FSRS 预计间隔</p>
          <div className="grid grid-cols-4 gap-1.5">
            {preview(word, now).map(({ grade, interval }) => (
              <button key={grade} type="button" disabled={busy}
                className={`rounded-xl py-2 font-semibold ${colors[grade]}`} onClick={() => void submit(grade)}>
                {gradeLabels[grade]}<span className="mt-0.5 block text-[11px] font-normal">{interval}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <button type="button" className="primary py-2.5" onClick={() => setRevealed(true)}>显示释义</button>
      )}
    </article>
  )
}

type Props = {
  plan: ReturnType<typeof dailyReview>
  day: string
  now: number
  onBack: () => void
  practice: () => void
}

export function DailyReview({ plan: { done, total, next, nextDue, remaining }, day, now, onBack, practice }: Props) {
  return (
    <section className="flex h-full bg-otter-canvas flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <button type="button" className="flex items-center gap-1 text-otter-muted hover:text-otter-accent" aria-label="返回今日练习" onClick={onBack}>
          <Icon name="back" size={16} />练习
        </button>
        <h2 className="text-base font-bold">今日复习</h2>
        <span className="font-semibold text-otter-accent" aria-live="polite">{done} / {total}</span>
      </div>
      <progress className="h-1.5 w-full overflow-hidden rounded-full appearance-none [&::-webkit-progress-bar]:bg-otter-border [&::-webkit-progress-value]:bg-otter-accent" aria-label="今日复习进度"
        max={total || 1} value={done} />
      {next ? (
        <>
          <RecallCard key={next.id} word={next} day={day} now={now} />
          <p className="text-center text-xs text-otter-muted">当前待复习 {remaining} 张 · 同日重练不重复计数</p>
        </>
      ) : (
        <div className="panel py-9 text-center" role="status">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-otter-tint text-otter-accent">
            <Icon name="check" size={26} />
          </div>
          <h3 className="text-lg font-bold">{done ? '本轮复习完成' : '当前没有到期词卡'}</h3>
          <p className="mt-2 text-otter-muted">
            {Number.isFinite(nextDue) ? '下次复习 · ' + new Date(nextDue).toLocaleString('zh-CN', {
              month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
            }) : '可以在设置中开启已掌握词汇的低频复习。'}
          </p>
          <button type="button" onClick={practice} className="primary mt-5">原句填空</button>
        </div>
      )}
    </section>
  )
}
