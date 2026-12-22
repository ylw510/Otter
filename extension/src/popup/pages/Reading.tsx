import { useContext, useEffect, useState } from 'react'
import { SaveStory, Shelf } from '../../reader/Shelf'
import type { Word } from '../../types'
import type { ReadingMode } from '../../content/bilingual'
import { ReadingPreferences } from '../readingPreferences'
import { Icon } from '../../Icon'
import { inflectionIndex } from '../../background/inflections'
import type { Article } from '../../content/article'
import { levelNames } from '../../learning'
import { analyzeReading, bands, parseLevels, type FocusTerm } from '../../readingLevel'
import { getWords, saveWord } from '../../utils/storage'

async function dictionary() {
  const response = await fetch(chrome.runtime.getURL('reading/levels.txt'))
  if (!response.ok) throw new Error('分级词表读取失败，请重新加载扩展。')
  return parseLevels(await response.text())
}

async function currentArticle() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id || tab.incognito || !/^https?:\/\//.test(tab.url ?? '')) {
    throw new Error('请在普通窗口打开英文网页，再查看阅读分析。')
  }
  const article: Article | undefined = await chrome.tabs.sendMessage(tab.id, { type: 'OTTER_READ_ARTICLE' })
    .catch(() => undefined)
  if (!article || typeof article.text !== 'string') throw new Error('无法读取此页。请刷新网页后重试，或换一篇英文文章。')
  const [words, index, lexicon] = await Promise.all([getWords(), inflectionIndex().catch(() => new Map<string, string[]>()), dictionary()])
  const { text, ...source } = article
  const report = analyzeReading(text, words, index, lexicon)
  if (!report.total) throw new Error('未找到英文正文。请等文章加载完成后再试。')
  return { ...report, text, source, tabId: tab.id }
}

type Report = Awaited<ReturnType<typeof currentArticle>>

function Term({ term, source, onSaved }: { term: FocusTerm; source: Report['source']; onSaved: () => void }) {
  const [state, setState] = useState<'ready' | 'busy' | 'saved'>('ready')
  const [error, setError] = useState('')
  async function save() {
    setState('busy')
    setError('')
    try {
      const { source_url, source_title, source_site } = source
      await saveWord({ word: term.word, sentence: term.sentence, source_url, source_title, source_site })
      setState('saved')
      onSaved()
    } catch (e) {
      setState('ready')
      setError(e instanceof Error ? e.message : '保存失败')
    }
  }
  return <li className="py-2">
    <details className="group">
      <summary className="flex cursor-pointer items-center gap-2 text-xs">
        <strong lang="en" className="min-w-0 flex-1 truncate text-sm">{term.word}</strong>
        <span className="text-otter-muted">{term.count} 次</span>
        <span className="rounded-md bg-otter-tint px-1.5 py-0.5 text-otter-accent">
          {term.mastery ? levelNames[term.mastery] : state === 'saved' ? '已收藏' : term.band}
        </span>
        <span className="group-open:rotate-180"><Icon name="chevron" size={14} /></span>
      </summary>
      {term.meaning && <p className="mt-1 text-xs text-otter-muted">收藏释义 · {term.meaning}</p>}
      <p lang="en" className="my-2 border-l-2 border-indigo-200 pl-2 leading-relaxed">{term.sentence}</p>
      {!term.mastery && <button type="button" disabled={state !== 'ready'} onClick={save}
        className="text-xs font-semibold text-otter-accent">
        {state === 'saved' ? '已收藏' : state === 'busy' ? '保存中…' : '收藏单词和原句'}
      </button>}
      {error && <p role="alert" className="text-xs text-otter-danger">{error}</p>}
    </details>
  </li>
}

const colors = ['bg-teal-500', 'bg-cyan-500', 'bg-blue-500', 'bg-indigo-500', 'bg-violet-500', 'bg-fuchsia-500']

function ParallelControls({ report }: { report: Report }) {
  const { translationMode,bilingualKey } = useContext(ReadingPreferences)
  const [mode, setMode] = useState(report.source.mode)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function toggle(next: ReadingMode) {
    if (translationMode === 'direct' && next !== 'off' &&
        !window.confirm(`将把${next === 'all' ? '进入视野' : '鼠标悬停'}的英文段落发送给模型服务商，可能产生费用。开启双语阅读？`)) return
    setBusy(true)
    setError('')
    try {
      const result = await chrome.tabs.sendMessage(report.tabId, {
        type: 'OTTER_BILINGUAL', mode: next, url: report.source.source_url, translationMode,
      })
      if (!result?.mode) throw new Error(result?.error || '请刷新网页后重试')
      setMode(result.mode)
    } catch (e) {
      setError(e instanceof Error ? e.message : '无法切换双语阅读')
    } finally {
      setBusy(false)
    }
  }
  return <section className="mb-3 space-y-2">
    <div className="flex items-center justify-between">
      <h3 className="font-semibold">双语对照</h3>
      <span className="text-[11px] text-otter-muted">{translationMode === 'direct' ? '模型直连 · 可能收费' : '本机翻译'}{bilingualKey!=='off' && ' · Alt+Shift+'+(bilingualKey||'B')}</span>
    </div>
    <div className="flex gap-1 rounded-xl bg-otter-canvas p-1" role="group" aria-label="双语对照">
      {([['off', '原文'], ['all', '全文双语'], ['hover', '悬浮译段']] as const).map(([id, label]) =>
        <button key={id} disabled={busy} aria-pressed={mode === id} onClick={() => void toggle(id)}
          className="flex-1 rounded-lg py-1.5 text-xs text-otter-muted aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-otter-accent aria-pressed:shadow-sm">
          {label}
        </button>)}
    </div>
    {mode === 'selection' && <p className="text-xs text-otter-muted">已翻译选中段落，点「原文」收起。</p>}
    {error && <p role="alert" className="text-xs text-otter-danger">{error}</p>}
  </section>
}

function Overview({ report }: { report: Report }) {
  const { source, total, minutes, saved, active, level, known, counts, tabId } = report
  const [failed, setFailed] = useState(false)
  async function start() {
    const ok = await chrome.tabs.sendMessage(tabId, { type: 'OTTER_START_READING', url: source.source_url }).catch(() => false)
    if (!ok) setFailed(true)
    else if (!location.pathname.endsWith('panel.html')) window.close()
  }
  return <>
    <section className="space-y-3 rounded-2xl bg-otter-tint p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] text-otter-accent">{source.source_site}</p>
          <h3 className="line-clamp-2 text-base font-semibold leading-snug">{source.source_title || '当前网页'}</h3>
        </div>
        <div className="shrink-0 rounded-xl bg-white px-3 py-2 text-center text-otter-accent">
          <strong aria-label={'预估难度 ' + (level ?? '未知')} className="block text-xl">{level ?? '—'}</strong>
        </div>
      </div>
      <dl className="grid grid-cols-4 gap-1 py-0.5 text-center text-xs text-otter-muted">
        {([['英文词数', total], ['预计用时', minutes + ' 分钟'], ['已收藏', saved], ['未掌握', active]] as const)
          .map(([label, value]) => <div key={label} className="flex flex-col-reverse">
            <dt>{label === '未掌握' && (report.focus.length || report.advanced.length) ?
              <button type="button" title="查看重点词汇" className="text-otter-accent hover:underline"
                onClick={() => document.getElementById('reading-terms')?.scrollIntoView({ block: 'start' })}>{label}</button>
              : label}</dt>
            <dd className="text-[15px] font-bold text-otter-ink">{value.toLocaleString()}</dd>
          </div>)}
      </dl>
      {source.truncated && <p className="text-xs text-amber-800">文章较长，仅分析了前段内容。</p>}
      <button type="button" className="flex w-full items-center justify-center gap-1 text-xs text-otter-accent" onClick={start}>
        定位网页原文<span className="rotate-180"><Icon name="back" size={16} /></span>
      </button>
      <SaveStory story={{ url: source.source_url, title: source.source_title || report.text.slice(0,80), site: source.source_site,
        level: level ?? '', total, unfamiliar: report.unfamiliar, text: report.text, truncated: source.truncated }}/>
      {failed && <p role="alert" className="text-xs text-otter-danger">网页已变化，请重新分析。</p>}
    </section>
    <details className="group border-b border-otter-border pb-2.5 text-xs">
      <summary className="flex cursor-pointer items-center justify-between pt-2.5 text-otter-muted">
        预估难度 · 词表覆盖 {Math.round(known / total * 100)}%
        <span className="flex items-center gap-1 text-otter-accent">词汇分布
          <span className="group-open:rotate-180"><Icon name="chevron" size={14} /></span>
        </span>
      </summary>
      <h3 className="my-2 font-semibold">CEFR 词汇分布</h3>
      <div className="flex h-2 gap-px overflow-hidden rounded-full bg-otter-canvas">
        {counts.map((n, i) => n > 0 && <span key={i} className={colors[i]} style={{ flex: n }} />)}
      </div>
      <div className="my-2 grid grid-cols-3 gap-x-3 gap-y-1 text-xs text-otter-muted">
        {bands.map((band, i) => <span key={band} className="flex items-center gap-1">
          <i className={`size-2 rounded-sm ${colors[i]}`} />{band}<strong className="ml-auto">{counts[i]}</strong>
        </span>)}
      </div>
      <p className="text-xs leading-relaxed text-otter-muted">{level
        ? '结合词汇级别、词频和句长估算，仅供参考。'
        : total < 30 ? '英文不足 30 词，暂不估级。' : '词表覆盖不足一半，暂不估级。'}</p>
    </details>
  </>
}

export function Reading({ words }: { words: Word[] }) {
  const [shelf,show] = useState(location.hash === '#library')
  return <section className="px-4 pb-4 [overflow-wrap:anywhere]">
    <div className="page-title"><h2>阅读中心</h2>
      <div className="flex gap-1">
        <button className="chip" aria-pressed={!shelf} onClick={()=>show(false)}>当前网页</button>
        <button className="chip" aria-pressed={shelf} onClick={()=>show(true)}>阅读库</button>
      </div>
    </div>
    {shelf ? <Shelf words={words}/> : <CurrentPage/>}
  </section>
}

function CurrentPage() {
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    void currentArticle().then(result => {
      if (active) {setReport(result);setError('')}
    }).catch(e => {
      if (active) {setReport(undefined);setError(e instanceof Error ? e.message : '暂时无法分析当前网页')}
    })
    const update = () => {
      active = false
      setReport(undefined)
      setError('')
      setRevision(v => v + 1)
    }
    const navigate = (_id: number, change: { status?: string }, tab: chrome.tabs.Tab) => {
      if (tab.active && change.status === 'complete') update()
    }
    chrome.tabs.onUpdated?.addListener(navigate)
    chrome.tabs.onActivated?.addListener(update)
    return () => { active = false; chrome.tabs.onActivated?.removeListener(update); chrome.tabs.onUpdated?.removeListener(navigate) }
  }, [revision])
  function onSaved() {
    // Keep the expanded example in place and ignore late replies after a refresh.
    setReport(current => current && current.source === report?.source
      ? { ...current, saved: current.saved + 1, active: current.active + 1 } : current)
  }
  return (
    <section>
      <div className="mb-2 flex justify-between">
        <h2 className="font-bold">阅读分析</h2>
        <button type="button" className="flex items-center gap-1 text-xs text-otter-accent" disabled={!error && !report}
          onClick={() => { setReport(undefined); setError(''); setRevision(n => n + 1) }}>
          <Icon name="review" size={14} />重新分析
        </button>
      </div>
      {error ? <p className="panel text-otter-muted" role="alert">{error}</p> : !report
        ? <p role="status" className="text-otter-muted">正在本机分析正文…</p> : <>
          <ParallelControls key={report.source.source_url+report.tabId} report={report} />
          <Overview key={report.source.source_url+report.tabId} report={report} />
          <div id="reading-terms" />
          {report.focus.length > 0 && <section className="border-b border-otter-border pt-3">
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-sm font-bold">重点词汇</h3>
              <span className="text-xs text-otter-muted">{report.focus.length} 个未掌握</span>
            </div>
            <ul className="divide-y divide-otter-border">
              {report.focus.map(term => <Term key={term.word} term={term} source={report.source} onSaved={onSaved} />)}
            </ul>
          </section>}
          {report.advanced.length > 0 && <details className="group/preview">
            <summary className="flex cursor-pointer items-center justify-between py-2.5">
              <strong>建议预习</strong>
              <span className="flex items-center gap-1 text-xs text-otter-accent">
                查看 {report.advanced.length} 个词
                <span className="group-open/preview:rotate-180"><Icon name="chevron" size={14} /></span>
              </span>
            </summary>
            <ul className="divide-y divide-otter-border">
              {report.advanced.map(term => <Term key={term.word} term={term} source={report.source} onSaved={onSaved} />)}
            </ul>
          </details>}
          <p className="mt-3 text-xs leading-relaxed text-otter-muted">按每分钟 180 词估算。已收藏和未掌握按匹配词条去重，未掌握仅统计已收藏词条。分析只在本机进行。</p>
        </>}
    </section>
  )
}
