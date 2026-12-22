import { useEffect, useState } from 'react'
import { library, readingTime, storyCards, type StoryInfo, type StoryInput } from './library'
import type { Word } from '../types'
import { Drill } from '../popup/pages/Notebook'
import { WordCard } from '../popup/components/WordCard'
import { Icon } from '../Icon'

function open(id: string) {
  return chrome.tabs.create({ url: chrome.runtime.getURL('src/popup/index.html#reader=' + id) })
}

export function SaveStory({ story }: { story: StoryInput }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(read: boolean) {
    setBusy(true)
    try {
      const { id } = await library({ action: 'save', story })
      if (read && id) await open(id)
      setMessage('已在阅读库中')
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <button className="primary flex-1" disabled={busy} onClick={() => void save(true)}>
          沉浸阅读 ↗
        </button>
        <button
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-white font-semibold text-otter-accent"
          disabled={busy}
          onClick={() => void save(false)}
        >
          <Icon name="bookmark" size={15} />
          稍后阅读
        </button>
      </div>
      <p className="text-center text-[11px] text-otter-muted" role="status">
        {message || '两种方式都会把正文保存到本机阅读库'}
      </p>
    </div>
  )
}

export function Shelf({ words }: { words: Word[] }) {
  const [items, setItems] = useState<StoryInfo[]>([])
  const [error, setError] = useState('')
  const [status, filter] = useState('全部')
  const [site, setSite] = useState('')
  const [level, setLevel] = useState('')
  const [find, search] = useState('')
  const [drill, start] = useState<Word[]>()
  useEffect(() => {
    let alive = true
    function refresh() {
      void library({ action: 'list' })
        .then((r) => {
          if (alive) setItems(r.list ?? [])
        })
        .catch((e) => setError(e.message))
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      alive = false
      window.removeEventListener('focus', refresh)
    }
  }, [words])
  if (drill) return <Drill initial={drill} origin="阅读库" finish={() => start(undefined)} />
  const visible = items.filter(
    (s) =>
      (!site || site === s.site) &&
      (!level || level === (s.level || '未分级')) &&
      (!find || s.title.toLowerCase().includes(find.toLowerCase())) &&
      (status === '全部' || status === (s.progress >= 100 ? '已读' : s.progress ? '阅读中' : '未读')),
  )
  return (
    <div className="space-y-3">
      <input
        type="search"
        placeholder="搜索文章标题"
        aria-label="搜索文章标题"
        value={find}
        onChange={(e) => search(e.target.value)}
        className="field"
      />
      <div className="flex gap-2">
        <select
          className="field min-w-0 flex-1"
          aria-label="来源"
          value={site}
          onChange={(e) => setSite(e.target.value)}
        >
          <option value="">全部来源</option>
          {[...new Set(items.map((s) => s.site))].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select
          className="field min-w-0 flex-1"
          aria-label="难度"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="">全部难度</option>
          {[...new Set(items.map((s) => s.level || '未分级'))].sort().map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <div className="flex gap-1">
        {['全部', '未读', '阅读中', '已读'].map((t) => (
          <button key={t} aria-pressed={t === status} onClick={() => filter(t)} className="chip flex-1">
            {t}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {!visible.length && (
        <p className="py-8 text-center text-otter-muted">
          {items.length ? '没有匹配的文章' : '在当前网页点击「稍后阅读」来收藏文章。'}
        </p>
      )}
      {visible.map((s) => {
        const cards = storyCards(s, words)
        return (
          <article key={s.id} className="panel space-y-2">
            <div className="flex justify-between gap-2 text-xs text-otter-muted">
              <a href={s.url} target="_blank" rel="noreferrer" className="truncate">
                {s.site} ↗
              </a>
              <button
                aria-label={'移除 ' + s.title}
                onClick={async () => {
                  if (!confirm('移除这篇文章和阅读进度？收藏的词卡将保留。')) return
                  try {
                    await library({ action: 'remove', id: s.id })
                    setItems((old) => old.filter((x) => x.id !== s.id))
                    setLevel('')
                    setSite('')
                  } catch (e) {
                    setError((e as Error).message)
                  }
                }}
              >
                <Icon name="trash" size={15} />
              </button>
            </div>
            <button
              className="block text-left text-base font-bold hover:text-otter-accent"
              onClick={() => void open(s.id)}
            >
              {s.title}
            </button>
            <p className="text-xs text-otter-muted">
              {s.level || '未分级'} · {s.total} 词 · 收藏时 {s.unfamiliar} 个生词 · 已读 {readingTime(s)}
            </p>
            <div className="flex items-center gap-2 text-xs text-otter-accent">
              <progress className="h-1.5 flex-1 accent-current" max="100" value={s.progress} />
              {s.progress}%
            </div>
            <div className="flex justify-between">
              <button className="text-otter-accent" onClick={() => void open(s.id)}>
                {s.progress ? '继续阅读' : '开始阅读'} ↗
              </button>
              <button disabled={!cards.length} className="text-otter-accent" onClick={() => start(cards)}>
                本文专项 · {cards.length} 张
              </button>
            </div>
            {!!cards.length && (
              <details>
                <summary className="cursor-pointer text-xs">本文收藏词汇</summary>
                {cards.map((w) => (
                  <WordCard key={w.id} word={w} compact />
                ))}
              </details>
            )}
          </article>
        )
      })}
    </div>
  )
}
