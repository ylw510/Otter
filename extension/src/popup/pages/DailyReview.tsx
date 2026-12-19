import { useState } from 'react'
import { Icon } from '../../Icon'
import { dailyLimit, levelNames, levels, type dailyReview } from '../../learning'
import type { Mastery, Word } from '../../types'
import { setMastery } from '../../utils/storage'
import { wordMeaning } from '../../utils/wordMeaning'
import { Phonetic } from '../components/Phonetic'
import { SpeakButton } from '../components/SpeakButton'

const answers = { new: '不认识', learning: '模糊', mastered: '认识' }
const colors = {
  new: 'text-amber-900 bg-amber-50 hover:bg-amber-100',
  learning: 'text-blue-800 bg-blue-50 hover:bg-blue-100',
  mastered: 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100',
}

function RecallCard({ word }: { word: Word }) {
  const [revealed, setRevealed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const meaning = wordMeaning(word)

  async function rate(mastery: Mastery) {
    setBusy(true)
    setError('')
    try {
      await setMastery({ id: word.id, mastery, review: true })
      // WORDS_CHANGED replaces this card with the next one after the transaction.
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存复习进度失败')
      setBusy(false)
    }
  }

  return (
    <article className="panel flex min-h-0 flex-col [overflow-wrap:anywhere]">
      <div className="overflow-y-auto px-1 pb-3 [scrollbar-width:thin]">
        <div className="flex flex-col items-center gap-1 py-4">
          <span className="text-xs font-medium text-otter-muted">{levelNames[word.mastery]}</span>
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
        <div className="grid grid-cols-3 gap-2 border-t border-otter-border pt-3">
          {levels.map(level => (
            <button key={level} type="button" disabled={busy}
              className={`rounded-xl py-2 font-semibold ${colors[level]}`} onClick={() => void rate(level)}>
              {answers[level]}<span className="mt-0.5 block text-[11px] font-normal">{levelNames[level]}</span>
            </button>
          ))}
        </div>
      ) : (
        <button type="button" className="primary py-2.5" onClick={() => setRevealed(true)}>显示释义</button>
      )}
    </article>
  )
}

type Props = { plan: ReturnType<typeof dailyReview>; onBack: () => void }

export function DailyReview({ plan: { done, total, next }, onBack }: Props) {
  return (
    <section className="flex max-h-[524px] flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <button type="button" className="flex items-center gap-1 text-otter-muted hover:text-otter-accent" onClick={onBack}>
          <Icon name="back" size={16} />词库
        </button>
        <h2 className="text-base font-bold">今日复习</h2>
        <span className="font-semibold text-otter-accent" aria-live="polite">{done} / {total}</span>
      </div>
      <progress className="h-1.5 w-full overflow-hidden rounded-full appearance-none [&::-webkit-progress-bar]:bg-otter-border [&::-webkit-progress-value]:bg-otter-accent" aria-label="今日复习进度"
        max={total || 1} value={done} />
      {next ? (
        <>
          <RecallCard key={next.id} word={next} />
          <p className="text-center text-xs text-otter-muted">每天最多 {dailyLimit} 张，答题后自动保存进度</p>
        </>
      ) : (
        <div className="panel py-9 text-center" role="status">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-otter-tint text-otter-accent">
            <Icon name="check" size={26} />
          </div>
          <h3 className="text-lg font-bold">{done ? '今日复习完成' : '所有词卡都已掌握'}</h3>
          <p className="mt-2 text-otter-muted">
            {done ? `今天已复习 ${done} 张词卡，明天再来吧。` : '新收藏的词卡会出现在这里。'}
          </p>
          <button type="button" onClick={onBack} className="primary mt-5">返回词库</button>
        </div>
      )}
    </section>
  )
}
