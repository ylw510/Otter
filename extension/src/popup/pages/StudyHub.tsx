import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../Icon'
import readingOtter from '../../assets/reading-otter.svg'
import { inflectionIndex } from '../../background/inflections'
import { practicePlan } from '../../cloze'
import type { dailyReview } from '../../learning'
import type { Word } from '../../types'
import { useActivity } from '../useStudy'

type Props = {
  words: Word[]
  day: string
  plan: ReturnType<typeof dailyReview>
  limit: number
  review: () => void
  practice: () => void
  configure: () => void
  list: () => void
  stats: () => void
}

export function StudyHub({ words, day, plan, limit, review, practice, configure, list, stats }: Props) {
  const [index, setIndex] = useState<Map<string, string[]>>()
  useEffect(() => {
    void inflectionIndex().then(setIndex).catch(() => setIndex(new Map()))
  }, [])
  const cloze = useMemo(() => index && practicePlan(words, index, day, limit), [index, words, day, limit])
  const { activity, error } = useActivity(words, day)
  const today = activity?.find(row => row.day === day)
  const score = today?.attempts ? `正确率 ${Math.round(today.correct * 100 / today.attempts)}%` : ''
  const started = !!(plan.done || cloze?.done)
  const pending = !!(plan.next || cloze?.queue.length)
  const heading = !cloze ? '正在准备练习…' : pending ? (started ? '继续今天的练习' : '开始今天的练习')
    : started ? '今天的练习完成了' : '当前没有待练习的词卡'
  const tasks = [
    {
      title: '间隔复习', icon: 'review', open: review,
      description: plan.next ? `FSRS · 待复习 ${plan.remaining} 张` : plan.done ? 'FSRS · 本轮已完成' : 'FSRS · 暂无到期词卡',
      progress: `${plan.done}/${plan.total}`, complete: !plan.next && plan.done > 0,
    },
    {
      title: '原句填空', icon: 'edit', open: practice,
      description: score || (!cloze ? '正在准备…' : cloze.queue.length ? '根据原句回忆词形' : cloze.done ? '本轮已完成' : '暂无适合的原句'),
      progress: cloze ? `${cloze.done}/${cloze.done + cloze.queue.length}` : '—', complete: cloze && !cloze.queue.length && cloze.done > 0,
    },
  ] as const
  return <section className="px-4 pb-4">
    <div className="page-title">
      <h2>今日练习</h2>
      <time dateTime={day} className="text-xs text-otter-muted">{Number(day.slice(5, 7))} 月 {Number(day.slice(8))} 日</time>
    </div>
    <div className="flex flex-col items-center rounded-2xl bg-otter-tint px-2 py-4 text-center" role="status">
      <img src={readingOtter} alt="" width="132" height="86" />
      <h3 className="mt-2 text-lg font-bold text-indigo-950">{heading}</h3>
      <p className="mt-1 text-xs text-otter-muted">{!words.length ? '在网页上收藏单词和原句后再来练习。'
        : started ? `复习 ${plan.done} 张词卡 · 填空${today ? '答对 ' + today.correct : '完成 ' + (cloze?.done ?? 0)} 题`
        : `每日计划 · 复习和填空各最多 ${limit} 张`}</p>
    </div>
    <div className="flex h-12 items-center justify-between">
      <h3 className="text-sm font-bold">练习项目</h3>
      <button type="button" className="flex items-center gap-1 text-xs text-otter-accent" onClick={configure}>
        学习计划<Icon name="settings" size={14} />
      </button>
    </div>
    <div className="divide-y divide-otter-border overflow-hidden rounded-xl border border-otter-border">
      {tasks.map(task => <button type="button" key={task.title} className="menu-row min-h-[62px]" onClick={task.open}>
        <span className="menu-icon"><Icon name={task.icon} /></span>
        <span className="flex-1"><strong className="block">{task.title}</strong>
          <span className="text-xs text-otter-muted">{task.description}</span>
        </span>
        <strong className={task.complete ? 'text-teal-700' : 'text-otter-accent'}>{task.progress}</strong>
        <span className="-rotate-90 text-otter-subtle"><Icon name="chevron" size={14} /></span>
      </button>)}
    </div>
    {error && <p role="alert" className="text-xs text-otter-danger">{error}</p>}
    <div className="mt-3 grid grid-cols-2 gap-2">
      <button type="button" className="rounded-lg bg-otter-tint font-semibold text-otter-accent" onClick={stats}>查看学习统计</button>
      <button type="button" className="primary py-2.5" disabled={!cloze && !plan.next} onClick={plan.next ? review : pending ? practice : list}>
        {!cloze && !plan.next ? '准备中…' : pending ? (started ? '继续练习' : '开始练习') : '返回词库'}
      </button>
    </div>
  </section>
}
