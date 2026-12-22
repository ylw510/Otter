import { mobile } from '../../platform'
import { useEffect, useState } from 'react'
import { Organize } from '../components/Organize'
import { Drill } from './Notebook'
import { groupContexts } from '../../contexts'
import { ContextGroup } from '../components/ContextGroup'
import { COMPACT_VIEW, GROUP_CONTEXTS } from '../../constants'
import { Icon } from '../../Icon'
import readingOtter from '../../assets/reading-otter.svg'
import { wordMeaning } from '../../utils/wordMeaning'
import { levelNames, levels } from '../../learning'
import type { Mastery, Word } from '../../types'
import { WordCard } from '../components/WordCard'

const views = {
  compact: ['list', '紧凑列表'],
  cards: ['cards', '完整卡片'],
  grouped: ['layers', '语境分组'],
} as const
type View = keyof typeof views

export type ListFilters = { query: string; filter: Mastery | 'all'; oldestFirst: boolean }

type Props = {
  words: Word[]
  filters: ListFilters
  update: (filters: ListFilters) => void
}

export function WordList({ words, filters, update }: Props) {
  const { query, filter, oldestFirst } = filters
  const [view, setView] = useState<View>('compact')
  const [book,choose]=useState('')
  const [tag,mark]=useState('')
  const [round,start]=useState<Word[]>()
  const grouped = view === 'grouped'
  const compact = view === 'compact'

  useEffect(() => {
    void chrome.storage.local.get([COMPACT_VIEW, GROUP_CONTEXTS]).then(stored => {
      setView(stored[GROUP_CONTEXTS] ? 'grouped' : stored[COMPACT_VIEW] === false ? 'cards' : 'compact')
    }).catch(() => {})
  }, [])

  function switchView(value: View) {
    setView(value)
    void chrome.storage.local.set({
      [GROUP_CONTEXTS]: value === 'grouped',
      ...(value === 'grouped' ? {} : { [COMPACT_VIEW]: value === 'compact' }),
    }).catch(() => { /* Keep the view for this session. */ })
  }

  if (round) return <Drill origin="词库" initial={round} finish={()=>start(undefined)}/>
  if (!words.length) {
    return (
      <section className="flex flex-col items-center px-5 pt-8 pb-10 text-center">
        <img src={readingOtter} width="202" height="132" alt="" />
        <h2 className="mt-5 text-lg font-bold">收藏你的第一个单词</h2>
        <p className="mt-2 leading-6 text-otter-muted">
          {mobile ? <>
            在「阅读」中点选单词或短语，点击「收藏」。
            <br />在 X 里划词可通过右上角设置开启悬浮窗。
          </> : <>
            在网页上选中单词或短语，点击
            <strong className="mx-1 inline-flex items-center gap-1 align-middle text-otter-accent">
              <Icon name="bookmark" size={15} /> 保存
            </strong>
            <br />模型直连默认在解释成功后自动收藏。
          </>}
        </p>
      </section>
    )
  }

  const search = query.trim().toLowerCase()
  const matches = words.filter(w => (!book || w.book===book) && (!tag || w.tags?.includes(tag)) && (filter === 'all' || w.mastery === filter) &&
    (!search || [w.word, wordMeaning(w), w.sentence, w.source_title, w.source_site, w.book, ...w.tags??[]]
      .some(value => value?.toLowerCase().includes(search))))
  const results = oldestFirst ? [...matches].reverse() : matches

  return (
    <section className="flex h-full flex-col">
      <div className="shrink-0 px-4">
        <div className="page-title">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            我的词库
            <span aria-live="polite" className="rounded-md bg-otter-tint px-2 text-xs/5 font-semibold text-otter-accent">
              {search || tag || book || filter !== 'all' ? `${results.length} / ${words.length}` : words.length}
            </span>
          </h2>
          <label className="relative flex items-center gap-1 py-2 text-xs text-otter-muted hover:text-otter-accent focus-within:ring-2">
            <Icon name={views[view][0]} size={14} />{views[view][1]}<Icon name="chevron" size={13} />
            <select aria-label="词库视图" className="absolute inset-0 w-full cursor-pointer opacity-0"
              value={view} onChange={e => switchView(e.target.value as View)}>
              {Object.entries(views).map(([id, [, label]]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <span className="absolute top-1/2 left-2.5 -translate-y-1/2 text-otter-subtle">
              <Icon name="search" size={16} />
            </span>
            <input type="search" aria-label="搜索词汇" placeholder="搜索单词、释义或原句"
              className="field h-9 rounded-lg bg-otter-canvas pl-8 text-xs" value={query} onChange={e => update({ ...filters, query: e.target.value })} />
          </div>
          <button type="button" onClick={() => update({ ...filters, oldestFirst: !oldestFirst })}
            className="grid size-9 place-items-center rounded-lg border border-otter-border text-otter-muted hover:bg-otter-tint"
            aria-label={oldestFirst ? '最早收藏' : '最新收藏'} title={oldestFirst ? '最早收藏优先，点击切换' : '最新收藏优先，点击切换'}>
            <span className={oldestFirst ? '-scale-y-100' : ''}><Icon name="sort" size={17} /></span>
          </button>
        </div>
        <div className="flex h-[47px] items-center justify-around border-b border-otter-border" role="group" aria-label="按掌握程度筛选">
          {(['all', ...levels] as const).map(level => (
            <button type="button" key={level} aria-pressed={filter === level}
              onClick={() => update({ ...filters, filter: level })}
              className="min-w-[54px] whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-otter-muted hover:bg-otter-tint aria-pressed:bg-otter-tint aria-pressed:font-semibold aria-pressed:text-otter-accent">
              {level === 'all' ? '全部' : levelNames[level]}
            </button>
          ))}
        </div>
        <div className="pb-2"><Organize words={words} filtered={results} book={book} tag={tag} choose={choose} mark={mark} practice={()=>start(results)}/></div>
      </div>
      {results.length && grouped ? (
        <ul className="space-y-3 overflow-y-auto bg-otter-canvas p-4 [scrollbar-width:thin]">
          {groupContexts(results).map(group => <ContextGroup key={group.key} group={group} />)}
        </ul>
      ) : results.length ? (
        <ul className={`overflow-y-auto [scrollbar-width:thin] ${compact
          ? 'divide-y divide-otter-border px-4'
          : 'space-y-3 bg-otter-canvas p-4'}`}>
          {results.map((word) => (
            <li key={word.id}>
              <WordCard word={word} compact={compact} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="py-12 text-center">
          <p className="font-semibold">没有找到匹配的词汇</p>
          <button className="mt-2 text-otter-accent hover:underline" onClick={() => {choose('');mark('');update({ ...filters, query: '', filter: 'all' })}}>
            {filter === 'all' ? '清空搜索' : '清空筛选'}
          </button>
        </div>
      )}
    </section>
  )
}
