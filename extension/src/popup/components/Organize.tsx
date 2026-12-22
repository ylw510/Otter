import { useState } from 'react'
import { library } from '../../reader/library'
import { formats, formatCards, download } from '../../reader/export'
import type { Word } from '../../types'

export function Labels({ word }: { word: Word }) {
  const [editing, edit] = useState(false)
  const [message, notify] = useState('')
  return (
    <div className="my-2 text-xs">
      <button className="text-otter-accent" onClick={() => edit(!editing)}>
        {word.book || '分配词书'} · {word.tags?.length ? word.tags.map((t) => '#' + t).join(' ') : '添加标签'} ✎
      </button>
      {editing && (
        <form
          className="mt-2 space-y-2"
          onSubmit={async (e) => {
            e.preventDefault()
            const fields = new FormData(e.currentTarget)
            try {
              await library({
                action: 'labels',
                id: word.id,
                labels: { book: String(fields.get('book')), tags: String(fields.get('tags')).split(/[,，]/) },
              })
              edit(false)
              notify('')
            } catch (e) {
              notify((e as Error).message)
            }
          }}
        >
          <input
            className="field"
            name="book"
            list="books"
            placeholder="输入或选择词书"
            aria-label="词书"
            defaultValue={word.book}
            maxLength={40}
          />
          <input
            className="field"
            name="tags"
            placeholder="标签用逗号分隔，最多 12 个"
            aria-label="标签"
            defaultValue={word.tags?.join(', ')}
          />
          <button className="chip">保存分类</button>
          {message && <p role="alert">{message}</p>}
        </form>
      )}
    </div>
  )
}

export function Organize({
  words,
  filtered,
  book,
  tag,
  choose,
  mark,
  practice,
}: {
  words: Word[]
  filtered: Word[]
  book: string
  tag: string
  choose: (v: string) => void
  mark: (v: string) => void
  practice: () => void
}) {
  const books = [...new Set(words.flatMap((w) => (w.book ? [w.book] : [])))]
  return (
    <>
      <datalist id="books">
        {books.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </datalist>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer truncate text-otter-accent">
          词书与标签{book && ' · ' + book}
          {tag && ' · #' + tag} · 导出
        </summary>
        <div className="my-2 flex gap-2">
          <select
            className="field min-w-0 flex-1"
            aria-label="筛选词书"
            value={book}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">全部词书</option>
            {books.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            className="field min-w-0 flex-1"
            aria-label="筛选标签"
            value={tag}
            onChange={(e) => mark(e.target.value)}
          >
            <option value="">全部标签</option>
            {[...new Set(words.flatMap((w) => w.tags || []))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <p>展开词卡可创建词书或标签。导出含原句及来源。</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {formats.map((f, i) => (
            <button
              className="chip"
              key={f}
              disabled={!filtered.length}
              onClick={() => download(formatCards(filtered, f), 'Otter.' + ['csv', 'md', 'txt'][i])}
            >
              {f}
            </button>
          ))}
          <button disabled={!filtered.length} className="chip" onClick={practice}>
            专项练习
          </button>
        </div>
      </details>
    </>
  )
}
