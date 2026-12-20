import { useEffect, useState, type FormEvent } from 'react'
import { Icon } from '../../Icon'
import { inflectionIndex } from '../../background/inflections'
import { normalized, practicePlan, type Question } from '../../cloze'
import type { Word } from '../../types'
import { checkPractice } from '../../utils/storage'
import { wordMeaning } from '../../utils/wordMeaning'
import { appendReturnHighlightUrl } from '../../utils/appendReturnHighlightUrl'
import { SpeakButton } from '../components/SpeakButton'

type Props = {
  words: Word[]
  day: string
  limit: number
  back: () => void
  review: () => void
}

function Exercise({ question, day, next }: { question: Question; day: string; next: (correct: boolean) => void }) {
  const { word, parts, answer, initials } = question
  const [value, setValue] = useState('')
  const [hint, setHint] = useState(false)
  const [result, setResult] = useState<boolean>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const meaning = wordMeaning(word)
  const checked = result !== undefined
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (checked || busy || !value.trim()) return
    setBusy(true)
    setError('')
    const correct = normalized(value) === normalized(answer)
    try {
      await checkPractice({ id: word.id, day, correct })
      setResult(correct)
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存练习失败')
    } finally {
      setBusy(false)
    }
  }

  const guess = normalized(value)
  const typo = [...normalized(answer)].findIndex((ch, i) => ch !== guess[i])
  const hintText = meaning.split('\n')[0].replace(/^[a-z]+\.\s*/i, '').replace(/[a-z]+(?:['’-][a-z]+)*/gi, '…')
  return (
    <form className="panel flex min-h-0 flex-col gap-3 [overflow-wrap:anywhere]" onSubmit={submit}>
      <div className="space-y-3 -mx-1 overflow-y-auto px-1 pb-1 [scrollbar-width:thin]">
        <div className="rounded-xl bg-otter-canvas p-3">
          <p className="text-xs font-medium text-otter-muted">按原句填写{answer.includes(' ') ? '短语' : '单词'} · 注意词形</p>
          <p lang="en" className="mt-2 text-lg leading-relaxed">
            {parts.map((part, i) => <span key={i}>
              {i > 0 && <strong className="text-otter-accent">{checked ? answer : hint ? initials : '____'}</strong>}
              {part}
            </span>)}
          </p>
        </div>
        {!checked && /\p{Script=Han}/u.test(hintText) && <p className="text-otter-muted">{hintText}</p>}
        {checked ? (
          <div role="status" className={`rounded-xl p-3 ${result ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-950'}`}>
            <strong>{result ? '回答正确' : '已加入重点复习'}</strong>
            {!result && <p className="mt-1">你的答案 · {value.trim()}<br />正确答案 · <strong lang="en">{answer}</strong>
              <br />{typo < 0 ? '末尾有多余字符' : `从第 ${typo + 1} 个字符开始有差异`}</p>}
            {word.source_url && <a className="mt-2 inline-flex items-center gap-1 text-xs underline" target="_blank" rel="noreferrer"
              href={appendReturnHighlightUrl(word.source_url, answer)}>{word.source_site || '查看来源'} <Icon name="link" size={13} /></a>}
          </div>
        ) : (
          <input autoFocus maxLength={240} className="field" aria-label="英文答案" autoComplete="off" spellCheck={false} disabled={busy}
            placeholder="输入英文答案" value={value} onChange={e => setValue(e.target.value)} />
        )}
        {checked && meaning && <p className="whitespace-pre-line text-otter-muted">{meaning}</p>}
      </div>
      <div className="flex items-center justify-between text-xs text-otter-accent">
        <SpeakButton text={word.sentence!} sentence showLabel />
        {!checked && <button type="button" aria-pressed={hint} onClick={() => setHint(!hint)}>{hint ? '隐藏提示' : '提示首字母'}</button>}
      </div>
      {error && <p className="text-otter-danger" role="alert">{error}</p>}
      {checked ? <button type="button" autoFocus className="primary py-2.5" onClick={() => next(result)}>下一题</button>
        : <button type="submit" className="primary py-2.5" disabled={busy || !value.trim()}>检查答案</button>}
    </form>
  )
}

export function Practice({ words, day, limit, back, review }: Props) {
  const [plan, setPlan] = useState<ReturnType<typeof practicePlan>>()
  const [position, setPosition] = useState(0)
  const [score, setScore] = useState(0)
  // Snapshot the queue once. A successful save immediately broadcasts WORDS_CHANGED,
  // but the learner should still see feedback until they choose the next question.
  const [initial] = useState(words)
  useEffect(() => {
    let active = true
    void inflectionIndex().catch(() => new Map<string, string[]>()).then(index => {
      if (active) setPlan(practicePlan(initial, index, day, limit))
    })
    return () => { active = false }
  }, [initial, day, limit])
  const question = plan?.queue[position]
  return (
    <section className="flex h-full bg-otter-canvas flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <button type="button" className="flex items-center gap-1 text-otter-muted" aria-label="返回今日练习" onClick={back}><Icon name="back" size={16} />练习</button>
        <h2 className="text-base font-bold">原句填空</h2>
        <span className="font-semibold text-otter-accent">{plan && `${plan.done + position + Number(!!question)} / ${plan.done + plan.queue.length}`}</span>
      </div>
      {!plan ? <p role="status">正在准备原句…</p> : question ? (
        <Exercise key={question.word.id} day={day} question={question} next={correct => {
          if (correct) setScore(s => s + 1)
          setPosition(i => i + 1)
        }} />
      ) : (
        <div className="panel space-y-3 py-8 text-center" role="status">
          <h3 className="text-lg font-bold">{position || plan.done ? '今日填空完成' : '暂时没有适合的原句'}</h3>
          <p className="text-otter-muted">{position ? `本轮答对 ${score} / ${position} 题` : plan.done
            ? `今天已完成 ${plan.done} 道填空` : '在网页的完整英文句子中收藏单词或短语，就能在这里练习。'}</p>
          <button type="button" className="primary" onClick={review}>今日复习</button>
        </div>
      )}
    </section>
  )
}
