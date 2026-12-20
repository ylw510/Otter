import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../Icon'
import type { FocusAction, MistakeDay, Word } from '../../types'
import { categories, weakWords, type Category } from '../../weakWords'
import { focusAction, getMistakes } from '../../utils/storage'
import { wordMeaning } from '../../utils/wordMeaning'
import { SpeakButton } from '../components/SpeakButton'

type Props = { words: Word[]; day: string; back: () => void }
type Entry = ReturnType<typeof weakWords>[number]

export function Drill({ initial, finish, origin = '错题本' }: { initial: Word[]; finish: () => void; origin?: string }) {
  const [queue, setQueue] = useState(initial)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [retry, setRetry] = useState<Word[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const word = queue[index]
  async function rate(pass: boolean) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await focusAction(word.id, pass ? 'pass' : 'miss')
      if (!pass) setRetry(current => [...current, word])
      setRevealed(false)
      setIndex(n => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : '记录失败')
    } finally {
      setBusy(false)
    }
  }

  return <section className="space-y-3 px-4 pb-4">
    <div className="page-title">
      <button type="button" onClick={finish} className="text-otter-accent">‹ {origin}</button>
      <h2>专项练习</h2><span>{Math.min(index + 1, queue.length)}/{queue.length}</span>
    </div>
    {word ? <div className="space-y-4 [overflow-wrap:anywhere]">
      <div className="rounded-2xl bg-otter-tint p-4 text-center">
        <p className="text-xs text-otter-muted">回忆词义和用法</p>
        <h3 className="my-3 flex items-center justify-center gap-2 text-xl font-bold">{word.word}<SpeakButton text={word.word} /></h3>
        {word.sentence && <p className="text-left text-sm">{word.sentence}<SpeakButton text={word.sentence} sentence /></p>}
      </div>
      {!revealed ? <button type="button" className="primary w-full" onClick={() => setRevealed(true)}>显示释义</button> : <>
        <p role="status" className="whitespace-pre-line">{wordMeaning(word) || '暂无释义，可回到词库补充。'}</p>
        {error && <p role="alert" className="text-otter-danger">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="rounded-lg bg-orange-50 text-orange-900" disabled={busy} onClick={() => void rate(false)}>还没记住</button>
          <button type="button" className="primary" disabled={busy} onClick={() => void rate(true)}>记住了</button>
        </div>
      </>}
      <p className="text-xs text-otter-muted">加练单独记录，不占每日额度，不改变掌握程度和 FSRS 排程。</p>
    </div> : <div className="panel space-y-4 text-center">
      <h3 className="text-lg font-bold">本轮记住 {queue.length - retry.length} / {queue.length} 张</h3>
      {!!retry.length && <button className="primary w-full" onClick={() => { setQueue(retry); setRetry([]); setIndex(0) }}>再练未记住的 {retry.length} 张</button>}
      <button className="text-otter-accent" onClick={finish}>返回{origin}</button>
    </div>}
  </section>
}

function Item({ entry }: { entry: Entry }) {
  const { word, removed, tags, forgotten, spelling, rows } = entry
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function change(action: FocusAction['action']) {
    setBusy(true)
    setError('')
    try {
      await focusAction(word.id, action)
    } catch (e) {
      setError(e instanceof Error ? e.message : '更新失败')
    } finally {
      setBusy(false)
    }
  }
  return <li className="py-3 [overflow-wrap:anywhere]">
    <details className="group">
      <summary className="flex cursor-pointer items-center gap-2">
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-[15px]">{word.word}</strong>
          <span className="text-xs text-otter-muted">遗忘 {forgotten} · 填错 {spelling} · 遇见 {word.encounters}</span>
        </span>
        <span className="rounded-lg bg-otter-tint px-2 py-1 text-xs text-otter-accent">{tags[0] || '错题'}</span>
        <span className="group-open:rotate-180"><Icon name="chevron" size={15} /></span>
      </summary>
      <div className="mt-2 space-y-2 rounded-xl bg-otter-canvas p-3">
        <p>{wordMeaning(word) || '暂无释义'}<SpeakButton text={word.word} /></p>
        {word.sentence && <p className="text-otter-muted">{word.sentence}</p>}
        {tags.length > 1 && <p className="text-xs text-otter-accent">{tags.join(' · ')}</p>}
        <h3 className="font-semibold">错误与加练记录</h3>
        <ul className="max-h-28 overflow-y-auto text-xs leading-5 text-otter-muted">
          {rows.map(row => <li key={row.day}>{row.day} {[
            row.forgot && '复习忘记 ' + row.forgot, row.spelling && '填空错误',
            row.drills && `加练记住 ${row.drills - row.missed}/${row.drills}`,
          ].filter(Boolean).join(' · ')}</li>)}
          {!rows.length && <li>暂无答错记录</li>}
        </ul>
        <button type="button" disabled={busy} className="text-otter-accent" onClick={() => void change(removed ? 'reset' : 'dismiss')}>
          {removed ? '恢复自动收录' : '移出错题本'}</button>
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  </li>
}

export function Notebook({ words, day, back }: Props) {
  const [category, setCategory] = useState<Category>('全部')
  const [rows, setRows] = useState<MistakeDay[]>()
  const [error, setError] = useState('')
  const [queue, setQueue] = useState<Word[]>()
  useEffect(() => {
    let active = true
    if (!queue) void getMistakes().then(data => {
      if (active) { setRows(data); setError('') }
    }).catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [words, queue])
  const entries = useMemo(() => weakWords(words, rows ?? [], day), [words, rows, day])
  const list = entries.filter(item => category === '已移出' ? item.removed
    : !item.removed && (category === '全部' || item.tags.includes(category)))
  if (queue) return <Drill initial={queue} finish={() => setQueue(undefined)} />
  return <section className="px-4 pb-4">
    <div className="page-title">
      <button type="button" onClick={back} className="text-otter-accent">‹ 练习</button>
      <h2>错题本</h2><span className="text-xs text-otter-muted">{list.length} 张</span>
    </div>
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="薄弱类型">
      {categories.map(tag => <button type="button" key={tag} onClick={() => setCategory(tag)} aria-pressed={category === tag}
        className="rounded-lg bg-otter-canvas px-2 py-1.5 text-xs text-otter-muted aria-pressed:bg-otter-accent aria-pressed:text-white">{tag}</button>)}
    </div>
    <details className="my-3 text-xs leading-5 text-otter-muted">
      <summary className="cursor-pointer">如何收录和移出？</summary>
      遗忘或填错一次就收录，同类累计两次归入反复遗忘或拼写困难。遇见至少 3 次、收藏满 14 天仍为生词也会推荐。
      可在词卡上标记易混淆。已掌握词默认隐藏，手动标记除外。移出保留历史，再答错会重新收录。
    </details>
    {error ? <p role="alert">{error}</p> : !rows ? <p>正在读取记录…</p> : !list.length ?
      <p className="rounded-xl bg-otter-canvas p-5 text-center text-otter-muted">此分类暂无词卡</p> : <>
        {category !== '已移出' && <button className="primary w-full" onClick={() => setQueue(list.map(e => e.word))}>开始专项练习 · {list.length} 张</button>}
        <ul className="divide-y divide-otter-border">{list.map(entry => <Item key={entry.word.id} entry={entry} />)}</ul>
      </>}
  </section>
}
