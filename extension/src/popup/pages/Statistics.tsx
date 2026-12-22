import { useState } from 'react'
import { Reports } from './Reports'
import { Icon } from '../../Icon'
import { levels, levelNames } from '../../learning'
import { learningStats } from '../../statistics'
import type { Activity, Word } from '../../types'
import { useActivity } from '../useStudy'

const colors = ['bg-amber-400', 'bg-blue-400', 'bg-emerald-500']

function percent(count: number, total: number) {
  return total ? Math.round(count * 100 / total) + '%' : '—'
}

function Metric({ label, count, total, review }: { label: string; count: number; total: number; review?: boolean }) {
  return <div className={`rounded-xl p-3 ${review ? 'bg-otter-tint' : 'bg-teal-50'}`}>
    <div className={`flex items-center gap-1 text-xs ${review ? 'text-indigo-900' : 'text-teal-900'}`}>
      <Icon name={review ? 'review' : 'edit'} size={14} />{label}
    </div>
    <strong className="my-1 block text-2xl">{percent(count, total)}</strong>
    <span className="text-[11px] text-otter-muted">
      {total ? `${review ? '记得' : '答对'} ${count} / ${total} ${review ? '次' : '题'}` : '暂无记录'}
    </span>
  </div>
}

function Trend({ trend, calendar }: { trend: Activity[]; calendar: boolean }) {
  const [selection, setSelected] = useState<number>()
  const selected = selection ?? trend.length - 1
  const peak = Math.max(1, ...trend.map(d => d.ratings + d.attempts))
  const current = trend[selected]
  const detail = (d: Activity) => `${d.day.slice(5).replace('-', '/')} · 复习 ${d.ratings} 次 · 填空 ${d.attempts} 题`
  if (calendar) {
    return <>
      <div className="flex justify-between" role="group" aria-label="学习日历">
        {trend.map((d, i) => <button type="button" key={d.day} title={detail(d)} aria-label={detail(d)}
          aria-pressed={i === selected} onClick={() => setSelected(i)}
          className="flex flex-col items-center gap-1 rounded-lg text-[11px] text-otter-muted hover:bg-otter-canvas aria-pressed:font-semibold aria-pressed:text-otter-accent">
          <span className={`grid size-7 place-items-center rounded-full ${d.attempts || d.ratings ? 'bg-otter-accent text-white' : 'bg-otter-canvas'}`}>
            {d.attempts || d.ratings ? <Icon name="check" size={15} /> : '–'}
          </span>
          {i === 6 ? '今天' : d.day.slice(-2)}
        </button>)}
      </div>
      {selection !== undefined && <p role="status" className="mt-2 text-center text-xs text-otter-muted">{detail(current)}</p>}
    </>
  }
  return <>
    <div className="mt-3 flex h-20 items-end gap-px border-b border-otter-border" role="group" aria-label="每日学习次数">
      {trend.map((d, i) => (
        <button type="button" key={d.day} aria-label={detail(d)} aria-pressed={i === selected}
          title={detail(d)} onClick={() => setSelected(i)}
          className="flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-t hover:bg-otter-canvas aria-pressed:bg-otter-tint">
          <span className="w-4/5 max-w-4 rounded-t bg-teal-500" style={{ height: 95 * d.attempts / peak + '%' }} />
          <span className={`w-4/5 max-w-4 bg-otter-accent ${d.attempts ? '' : 'rounded-t'}`}
            style={{ height: 95 * d.ratings / peak + '%' }} />
          {!d.attempts && !d.ratings && <span className="h-0.5 w-2/3 max-w-4 bg-otter-border" />}
        </button>
      ))}
    </div>
    <div className="mt-1 flex justify-between text-[11px] text-otter-subtle">
      {trend.map((d, i) => (trend.length === 7 || i % 7 === 0 && i < trend.length - 2 || i === trend.length - 1) &&
        <span key={d.day} className={trend.length === 7 ? 'flex-1 text-center' : ''}>
          {i === trend.length - 1 ? '今天' : d.day.slice(5).replace('-', '/')}
        </span>)}
    </div>
    <p aria-live="polite" className="mt-2 text-center text-xs text-otter-muted">{detail(current)}</p>
  </>
}

export function Statistics({ words, day }: { words: Word[]; day: string }) {
  const { activity, error } = useActivity(words, day)
  const [period, setPeriod] = useState<7 | 30>(7)
  const [all, setAll] = useState(false)
  if (error) return <p className="p-4 text-otter-danger" role="alert">{error}</p>
  if (!activity) return <p className="p-4" role="status">正在读取学习记录…</p>
  const stats = learningStats(words, activity, period, new Date(day + 'T12:00:00'))
  const { today, calendar } = stats
  return (
    <section className="px-4 pb-4">
      <div className="page-title">
        <h2 className="text-lg font-bold">学习统计</h2>
        <div className="flex items-center gap-1 rounded-lg bg-orange-50 px-2 py-1 text-xs font-medium text-orange-800">
          <Icon name="streak" size={16} />连续学习 {stats.streak} 天
        </div>
      </div>
      <Reports words={words} activity={activity} day={day}/>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-bold">今日表现</h3>
        <time dateTime={day} className="text-xs text-otter-muted">{Number(day.slice(5, 7))} 月 {Number(day.slice(8))} 日</time>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Metric label="自评记得率" count={today.remembered} total={today.ratings} review />
        <Metric label="填空正确率" count={today.correct} total={today.attempts} />
      </div>
      <div className="space-y-2.5 border-b border-otter-border py-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">掌握程度</h3>
          <span className="text-xs text-otter-muted">共 {stats.total} 张词卡</span>
        </div>
        <div className="flex h-2 gap-px overflow-hidden rounded-full bg-otter-canvas">
          {stats.counts.map((n, i) => n ? <span key={i} className={colors[i]} style={{ flex: n }} /> : null)}
        </div>
        <div className="flex justify-between text-xs text-otter-muted">
          {levels.map((level, i) => <span key={level} className="flex items-center gap-1">
            <i className={`size-2 rounded-full ${colors[i]}`} />{levelNames[level]} {stats.counts[i]}
          </span>)}
        </div>
      </div>
      <div className="border-b border-otter-border py-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-bold">学习记录</h3>
          <div className="flex rounded-lg bg-otter-canvas p-0.5">
            {([7, 30] as const).map(n => <button type="button" key={n} aria-pressed={period === n}
              className="rounded-lg px-2 py-1 text-xs text-otter-muted aria-pressed:bg-white aria-pressed:shadow-sm aria-pressed:font-semibold aria-pressed:text-otter-accent"
              onClick={() => setPeriod(n)}>{n} 天</button>)}
          </div>
        </div>
        {(!calendar || (!today.ratings && !today.attempts && !!(stats.ratings || stats.attempts))) && (
          <div className="mb-3 flex justify-between text-xs text-otter-muted">
            <span className="flex items-center gap-1"><i className="size-2 rounded-sm bg-otter-accent" />
              复习 {stats.ratings} 次 · 记得 {percent(stats.remembered, stats.ratings)}</span>
            <span className="flex items-center gap-1"><i className="size-2 rounded-sm bg-teal-500" />
              填空 {stats.attempts} 题 · 答对 {percent(stats.correct, stats.attempts)}</span>
          </div>
        )}
        <Trend key={period} trend={stats.trend} calendar={calendar} />
      </div>
      <div className="py-3">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-sm font-bold">高频未掌握词汇</h3>
          {stats.frequent.length > 5 && <button type="button" className="text-xs text-otter-accent"
            aria-expanded={all} onClick={() => setAll(!all)}>{all ? '收起' : '查看全部'}</button>}
        </div>
        {stats.frequent.length ? <ol className="divide-y divide-otter-border">
          {(all ? stats.frequent : stats.frequent.slice(0, 5)).map(w => <li key={w.id} className="flex items-center justify-between gap-3 py-2">
            <strong className="truncate" title={w.word}>{w.word}</strong>
            <span className="shrink-0 text-xs text-otter-muted">遇见 {w.encounters} 次</span>
          </li>)}
        </ol> : <p className="py-2 text-xs text-otter-muted">在网页上遇到高亮词汇后，这里会显示累计次数。</p>}
      </div>
      <p className="text-xs leading-relaxed text-otter-muted">「困难」「良好」「简单」计为记得。连续天数按复习或填空计算。高频词按累计遇见次数排列，同词取最高值。</p>
    </section>
  )
}
