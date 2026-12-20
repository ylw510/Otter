import { useCallback, useEffect, useMemo, useState } from 'react'
import { groupContexts } from '../../contexts'
import { ContextGroup } from '../components/ContextGroup'
import { COMPACT_VIEW, GROUP_CONTEXTS, STORAGE_KEYS } from '../../constants'
import { defaults, ReadingPreferences } from '../readingPreferences'
import { Icon } from '../../Icon'
import readingOtter from '../../assets/reading-otter.svg'
import { wordMeaning } from '../../utils/wordMeaning'
import { defaultStudy, readStudySettings, dailyReview, levelNames, levels, localDay } from '../../learning'
import { Practice } from './Practice'
import { DailyReview } from './DailyReview'
import type { Mastery, Word } from '../../types'
import { getWords } from '../../utils/storage'
import { WordCard } from '../components/WordCard'

export function WordList() {
  const [preferences, setPreferences] = useState(defaults)
  const [compact, setCompact] = useState(false)
  const [grouped, setGrouped] = useState(false)

  useEffect(() => {
    void chrome.runtime.sendMessage({ type: 'GET_PREFERENCES' })
      .then(value => { if (value?.speech && value.translationMode) setPreferences(value) }).catch(() => {})
    void chrome.storage.local.get([COMPACT_VIEW, GROUP_CONTEXTS]).then(stored => {
      setCompact(stored[COMPACT_VIEW] === true)
      setGrouped(stored[GROUP_CONTEXTS] === true)
    }).catch(() => {})
  }, [])

  const group = () => {
    setGrouped(!grouped)
    void chrome.storage.local.set({ [GROUP_CONTEXTS]: !grouped }).catch(() => {})
  }
  const toggle = () => {
    setCompact(!compact)
    void chrome.storage.local.set({ [COMPACT_VIEW]: !compact }).catch(() => { /* keep the session view */ })
  }
  return (
    <ReadingPreferences.Provider value={preferences}>
      <Vocabulary compact={compact} toggle={toggle} grouped={grouped} group={group} />
    </ReadingPreferences.Provider>
  )
}

function Vocabulary({ compact, toggle, grouped, group }: { compact: boolean; toggle: () => void; grouped: boolean; group: () => void }) {
  const [words, setWords] = useState<Word[]>([])
  const [loading, setLoading] = useState(true)

  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Mastery | 'all'>('all')
  const [page, setPage] = useState<'list' | 'review' | 'practice'>('list')
  const [now, setNow] = useState(Date.now)
  const day = localDay(new Date(now))
  const [settings, setSettings] = useState(defaultStudy)
  const [oldestFirst, setOldestFirst] = useState(false)

  const plan = useMemo(() => dailyReview(words, now, settings), [words, now, settings])

  useEffect(() => {
    void chrome.storage.local.get(STORAGE_KEYS.study)
      .then(data => setSettings(readStudySettings(data[STORAGE_KEYS.study]))).catch(() => {})
  }, [])

  // Keep the visible prompt stable while answering. Wake up at the next
  // due time when the queue is empty, and reset both modes at midnight.
  const nextDue = plan.nextDue
  useEffect(() => {
    const midnight = new Date(now)
    midnight.setHours(24, 0, 0, 0)
    const wakeAt = Math.min(midnight.getTime(), nextDue > now ? nextDue : Infinity)
    const update = () => setNow(Date.now())
    const timer = window.setTimeout(update, Math.max(1, wakeAt - Date.now()))
    window.addEventListener('focus', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', update)
    }
  }, [now, nextDue])

  const reload = useCallback(async () => {
    try {
      setWords(await getWords())
      setNow(Date.now())
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : '读取词库失败')
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void getWords()
      .then((list) => {
        if (!cancelled) setWords(list)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : '读取词库失败')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    const onMessage = (msg: unknown) => {
      if (
        msg &&
        typeof msg === 'object' &&
        'type' in msg &&
        (msg as { type: string }).type === 'WORDS_CHANGED'
      ) {
        void reload()
      }
    }

    chrome.runtime.onMessage.addListener(onMessage)
    return () => {
      cancelled = true
      chrome.runtime.onMessage.removeListener(onMessage)
    }
  }, [reload])

  if (loading) {
    return <p role="status" className="py-16 text-center text-otter-muted">正在读取词汇…</p>
  }

  if (error) return (
    <section className="space-y-3 p-4 text-center">
      <p role="alert" className="text-otter-danger">{error}</p>
      <button type="button" className="primary" onClick={reload}>重新读取</button>
    </section>
  )

  if (!words.length) {
    return (
      <section className="flex flex-col items-center px-5 pt-8 pb-10 text-center">
        <img src={readingOtter} width="202" height="132" alt="" />
        <h2 className="mt-5 text-lg font-bold">收藏你的第一个单词</h2>
        <p className="mt-2 leading-6 text-otter-muted">
          在网页上选中单词或短语，点击
          <strong className="mx-1 inline-flex items-center gap-1 align-middle text-otter-accent">
            <Icon name="bookmark" size={15} /> 保存
          </strong>
          <br />模型直连默认在解释成功后自动收藏。
        </p>
      </section>
    )
  }

  if (page === 'review') return <DailyReview key={day} day={day} now={now} plan={plan}
    onBack={() => { setNow(Date.now()); setPage('list') }} practice={() => setPage('practice')} />
  if (page === 'practice') return <Practice key={day} words={words} day={day} limit={settings.limit}
    back={() => { setNow(Date.now()); setPage('list') }} review={() => { setNow(Date.now()); setPage('review') }} />

  const search = query.trim().toLowerCase()
  const matches = words.filter(w => (filter === 'all' || w.mastery === filter) &&
    (!search || [w.word, wordMeaning(w), w.sentence, w.source_title, w.source_site]
      .some(value => value?.toLowerCase().includes(search))))
  const results = oldestFirst ? [...matches].reverse() : matches

  return (
    <section className="flex max-h-[524px] flex-col">
      <div className="px-4 pt-4 pb-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-y-2">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            我的词汇
            <span aria-live="polite" className="rounded-full bg-otter-tint px-2 text-xs/5 font-semibold text-otter-accent">
              {search || filter !== 'all' ? `${results.length} / ${words.length}` : words.length}
            </span>
          </h2>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => { setNow(Date.now()); setPage('practice') }}
              className="rounded-lg border border-otter-border bg-white px-2 py-2 text-xs font-semibold text-otter-accent hover:bg-otter-tint">
              原句填空
            </button>
            <button type="button" onClick={() => { setNow(Date.now()); setPage('review') }}
              className="flex items-center gap-1 rounded-lg bg-otter-tint px-2 py-2 text-xs font-semibold text-otter-accent hover:bg-indigo-100">
              <span className="max-[360px]:hidden"><Icon name={plan.next ? 'review' : 'check'} size={15} /></span>
              今日复习 <span>{plan.next && plan.done === plan.total ? '重练' : `${plan.done}/${plan.total}`}</span>
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <span className="absolute top-1/2 left-3 -translate-y-1/2 text-otter-subtle">
              <Icon name="search" />
            </span>
            <input type="search" aria-label="搜索词汇" placeholder={grouped ? '搜索单词、释义或原句' : '搜索词汇或原句'}
              className="field pr-11 pl-10" value={query} onChange={(e) => setQuery(e.target.value)} />
            <button type="button" onClick={() => setOldestFirst(!oldestFirst)}
              className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-otter-muted hover:bg-otter-tint hover:text-otter-accent"
              aria-label={oldestFirst ? '最早收藏' : '最新收藏'} title={oldestFirst ? '最早收藏优先，点击切换' : '最新收藏优先，点击切换'}>
              <span className={oldestFirst ? '-scale-y-100' : ''}><Icon name="sort" size={17} /></span>
            </button>
          </div>
          <button type="button" aria-label="按词汇合并查看语境" title="按词汇合并查看语境" aria-pressed={grouped}
            onClick={group} className="grid size-10 shrink-0 place-items-center rounded-xl border border-otter-border bg-white text-otter-accent hover:bg-otter-tint aria-pressed:bg-otter-accent aria-pressed:text-white">
            <Icon name="layers" />
          </button>
          {!grouped && <button type="button" onClick={toggle} aria-label={compact ? '切换到卡片视图' : '切换到紧凑列表'}
            title={compact ? '切换到卡片视图' : '切换到紧凑列表'}
            className="grid size-10 shrink-0 place-items-center rounded-xl border border-otter-border bg-white text-otter-accent hover:bg-otter-tint">
            <Icon name={compact ? 'cards' : 'list'} size={19} />
          </button>}
        </div>
        <div className="mt-2.5 flex justify-between gap-1" role="group" aria-label="按掌握程度筛选">
          {(['all', ...levels] as const).map(level => (
            <button type="button" key={level} aria-pressed={filter === level}
              onClick={() => setFilter(level)}
              className="flex-1 whitespace-nowrap rounded-lg px-1 py-1.5 text-xs font-medium text-otter-muted hover:bg-otter-tint aria-pressed:bg-otter-accent aria-pressed:text-white">
              {level === 'all' ? '全部' : levelNames[level]}
            </button>
          ))}
        </div>
      </div>
      {results.length && grouped ? (
        <ul className="space-y-3 overflow-y-auto px-4 pb-4 [scrollbar-width:thin]">
          {groupContexts(results).map(group => <ContextGroup key={group.key} group={group} />)}
        </ul>
      ) : results.length ? (
        <ul className={`overflow-y-auto [scrollbar-width:thin] ${compact
          ? 'mx-4 mb-4 divide-y divide-otter-border rounded-2xl border border-otter-border bg-white'
          : 'space-y-3 px-4 pb-4'}`}>
          {results.map((word) => (
            <li key={word.id}>
              <WordCard word={word} compact={compact} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="py-12 text-center">
          <p className="font-semibold">没有找到匹配的词汇</p>
          <button className="mt-2 text-otter-accent hover:underline" onClick={() => { setQuery(''); setFilter('all') }}>
            {filter === 'all' ? '清空搜索' : '清空筛选'}
          </button>
        </div>
      )}
    </section>
  )
}
