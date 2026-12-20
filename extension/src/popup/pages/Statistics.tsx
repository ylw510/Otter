import { useEffect, useState } from 'react'
import { Icon } from '../../Icon'
import { levels, levelNames } from '../../learning'
import { learningStats } from '../../statistics'
import type { Activity, Word } from '../../types'
import { getActivity, getWords } from '../../utils/storage'

const colors = ['bg-amber-400', 'bg-sky-500', 'bg-emerald-500']

function Metric({ label, count, total }: { label: string; count: number; total: number }) {
  return <div className="rounded-xl bg-otter-canvas px-3 py-2">
    <div className="text-xs text-otter-muted">{label}</div>
    <div className="flex flex-wrap items-baseline gap-x-2">
      <strong className="text-xl">{total ? Math.round(count * 100 / total) + '%' : '—'}</strong>
      <span className="text-[11px] text-otter-subtle">{total ? `${count}/${total}` : '暂无记录'}</span>
    </div>
  </div>
}

function Trend({ trend }: { trend: Activity[] }) {
  const [selected, setSelected] = useState(trend.length - 1)
  const peak = Math.max(1, ...trend.map(d => d.ratings + d.attempts))
  const current = trend[selected]
  const detail = (d: Activity) => `${d.day.slice(5).replace('-', '/')} · 复习 ${d.ratings} 次 · 填空 ${d.attempts} 题`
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

type Data = { words: Word[]; activity: Activity[]; now: Date }

export function Statistics() {
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  const [period, setPeriod] = useState<7 | 30>(7)
  useEffect(() => {
    let version = 0
    async function load() {
      const current = ++version
      try {
        const [words, activity] = await Promise.all([getWords(), getActivity()])
        if (current === version) {
          setData({ words, activity, now: new Date() })
          setError('')
        }
      } catch (e) {
        if (current === version) setError(e instanceof Error ? e.message : '统计读取失败')
      }
    }
    const update = (message: { type: string }) => { if (message.type === 'WORDS_CHANGED') void load() }
    void load()
    const timer = setInterval(load, 60_000)
    chrome.runtime.onMessage.addListener(update)
    return () => {
      version++
      clearInterval(timer)
      chrome.runtime.onMessage.removeListener(update)
    }
  }, [])

  if (error) return <p className="p-4 text-otter-danger" role="alert">{error}</p>
  if (!data) return <p className="p-4" role="status">正在读取学习记录…</p>
  const stats = learningStats(data.words, data.activity, period, data.now)
  return (
    <section className="max-h-[524px] space-y-3 overflow-y-auto p-4 [scrollbar-width:thin]">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">学习统计</h2>
        <div className="flex items-center gap-1 text-xs font-semibold text-otter-accent">
          <Icon name="streak" size={16} />连续学习 {stats.streak} 天
        </div>
      </div>
      <div className="panel space-y-2 py-3">
        <h3 className="font-semibold">词库概览 <span className="ml-1 text-otter-accent">{stats.total} 张</span></h3>
        <div className="flex h-2 gap-px overflow-hidden rounded-full bg-otter-canvas">
          {stats.counts.map((n, i) => n ? <span key={i} className={colors[i]} style={{ flex: n }} /> : null)}
        </div>
        <div className="flex justify-between text-xs text-otter-muted">
          {levels.map((level, i) => <span key={level} className="flex items-center gap-1">
            <i className={`size-2 rounded-full ${colors[i]}`} />{levelNames[level]} {stats.counts[i]}
          </span>)}
        </div>
      </div>
      <div className="panel py-3">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">学习趋势</h3>
          <div className="flex gap-1">
            {([7, 30] as const).map(n => <button type="button" key={n} aria-pressed={period === n}
              className="rounded-lg px-2 py-1 text-xs text-otter-muted aria-pressed:bg-otter-tint aria-pressed:font-semibold aria-pressed:text-otter-accent"
              onClick={() => setPeriod(n)}>近 {n} 天</button>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Metric label="自评记得率" count={stats.remembered} total={stats.ratings} />
          <Metric label="填空正确率" count={stats.correct} total={stats.attempts} />
        </div>
        <div className="mt-3 flex gap-4 text-xs text-otter-muted">
          <span className="flex items-center gap-1"><i className="size-2 rounded-sm bg-otter-accent" />复习 {stats.ratings} 次</span>
          <span className="flex items-center gap-1"><i className="size-2 rounded-sm bg-teal-500" />填空 {stats.attempts} 题</span>
        </div>
        <Trend key={period} trend={stats.trend} />
      </div>
      <div className="panel py-3">
        <h3 className="mb-1 font-semibold">高频遇见 · 尚未掌握</h3>
        {stats.frequent.length ? <ol className="divide-y divide-otter-border">
          {stats.frequent.map(w => <li key={w.id} className="flex items-center justify-between gap-3 py-2">
            <strong className="truncate" title={w.word}>{w.word}</strong>
            <span className="shrink-0 text-xs text-otter-muted">{w.encounters} 次</span>
          </li>)}
        </ol> : <p className="py-2 text-xs text-otter-muted">在网页上遇到高亮词汇后，这里会显示累计次数。</p>}
      </div>
      <p className="text-xs leading-relaxed text-otter-muted">「困难」「良好」「简单」计为记得。连续天数按复习或填空计算。高频词按累计遇见次数排列，同词取最高值。</p>
    </section>
  )
}
