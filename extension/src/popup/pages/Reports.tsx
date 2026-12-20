import { useEffect, useState } from 'react'
import { usageKey, type Usage } from '../../background/usage'
import { weekly } from '../../reader/study'
import { library, type StoryInfo } from '../../reader/library'
import type { Word, Activity } from '../../types'

export function Reports({ words, activity, day }: { words: Word[]; activity: Activity[]; day: string }) {
  const [tab, open] = useState('')
  const [stories, set] = useState<StoryInfo[]>([])
  const [error, report] = useState('')
  useEffect(() => {
    if (tab === '学习周报')
      void library({ action: 'list' })
        .then((r) => set(r.list || []))
        .catch((e) => report(e.message))
  }, [tab, words])
  const week = weekly(words, activity, stories, day)
  const prev = weekly(words, activity, stories, day, 1)
  const values = [
    ['阅读篇数', week.read, prev.read],
    ['阅读分钟', Math.round(week.seconds / 60), Math.round(prev.seconds / 60)],
    ['新增词卡', week.saved, prev.saved],
    ['复习次数', week.reviews, prev.reviews],
    ['填空题数', week.cloze, prev.cloze],
  ] as const
  return (
    <div className="mb-3 space-y-2">
      <div className="flex gap-2">
        {['学习周报', 'AI 用量与费用'].map((name) => (
          <button
            key={name}
            className="chip flex-1"
            aria-pressed={tab === name}
            onClick={() => open(tab === name ? '' : name)}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === '学习周报' && (
        <section className="panel space-y-2">
          <h3 className="font-bold">
            近 7 天 · {week.start} — {week.end}
          </h3>
          {error && <p role="alert">{error}</p>}
          <table className="w-full text-right">
            <thead>
              <tr>
                <th></th>
                <th>本期</th>
                <th>前 7 天</th>
                <th>变化</th>
              </tr>
            </thead>
            <tbody>
              {values.map(([label, v, b]) => (
                <tr key={label}>
                  <td className="text-left">{label}</td>
                  <td>{v}</td>
                  <td>{b}</td>
                  <td className="text-otter-accent">
                    {v > b ? '+' : ''}
                    {v - b}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-otter-muted">
            复习记住 {week.remembered}/{week.reviews} · 填空正确 {week.correct}/{week.cloze}
          </p>
          <p className="text-xs">
            阅读仅统计沉浸页前台时间。
            {week.reviews - week.remembered + week.cloze - week.correct
              ? '建议到错题本重练本周遗忘或填错的词。'
              : '试试用新词写一句英文。'}
          </p>
        </section>
      )}
      {tab === 'AI 用量与费用' && <UsageReport />}
    </div>
  )
}

function UsageReport() {
  const [rows, set] = useState<Usage[]>([])
  const [picked, choose] = useState('')
  useEffect(() => {
    const load = () => void chrome.storage.local.get(usageKey).then((r) => set((r[usageKey] ?? []) as Usage[]))
    const change = (changes: Record<string, unknown>) => {
      if (usageKey in changes) load()
    }
    load()
    chrome.storage.onChanged.addListener(change)
    return () => chrome.storage.onChanged.removeListener(change)
  }, [])
  const model = picked || rows[0]?.model
  const items = rows.filter((r) => r.model === model)
  if (!items.length) return <p>暂无模型用量记录</p>
  return (
    <div className="panel space-y-2">
      <select className="field" value={model} aria-label="用量模型" onChange={(e) => choose(e.target.value)}>
        {[...new Set(rows.map((r) => r.model))].map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      <Price key={model} model={model} items={items} />
    </div>
  )
}

function Price({ model, items }: { model: string; items: Usage[] }) {
  const key = 'otter.price.' + model
  const [prices, edit] = useState<string[]>(() => JSON.parse(localStorage.getItem(key) || '["",""]'))
  const sum = (k: 'input' | 'output' | 'unknown' | 'requests') => items.reduce((n, r) => n + r[k], 0)
  return (
    <>
      <strong>
        {sum('requests')} 次请求 · 输入 {sum('input')} / 输出 {sum('output')} Token
      </strong>
      <div className="flex gap-2">
        {['输入', '输出'].map((v, i) => (
          <label key={v}>
            {v}单价 / 百万
            <input
              className="field"
              type="number"
              min={0}
              step="any"
              placeholder="按服务商报价"
              value={prices[i]}
              onChange={(e) => {
                const next = [...prices]
                next[i] = e.target.value
                edit(next)
                localStorage.setItem(key, JSON.stringify(next))
              }}
            />
          </label>
        ))}
      </div>
      {prices.every((v) => v !== '' && Number(v) >= 0) && (
        <p>
          预计费用 {((sum('input') * Number(prices[0]) + sum('output') * Number(prices[1])) / 1e6).toFixed(6)}
          （同输入币种）
        </p>
      )}
      <p className="text-xs text-otter-muted">
        按本机保留记录估算，未返回用量的 {sum('unknown')} 次未纳入估算。实际以服务商账单为准。
      </p>
    </>
  )
}
