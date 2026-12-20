import { useEffect, useState } from 'react'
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
  return { ...report, source, tabId: tab.id }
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

function Overview({ report }: { report: Report }) {
  const { source, total, minutes, saved, active, level, known, counts, tabId } = report
  const [failed, setFailed] = useState(false)
  async function start() {
    const ok = await chrome.tabs.sendMessage(tabId, { type: 'OTTER_START_READING', url: source.source_url }).catch(() => false)
    if (ok) window.close()
    else setFailed(true)
  }
  return <>
    <section className="panel space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs text-otter-muted">{source.source_site}</p>
          <h3 className="line-clamp-2 text-base font-semibold leading-snug">{source.source_title || '当前网页'}</h3>
        </div>
        <div className="shrink-0 rounded-xl bg-otter-tint px-3 py-1.5 text-center text-otter-accent">
          <strong className="block text-xl">{level ?? '—'}</strong>
          <span className="text-[11px]">预估难度</span>
        </div>
      </div>
      <dl className="grid grid-cols-4 gap-1 rounded-xl bg-otter-canvas py-2 text-center text-xs text-otter-muted">
        {([['英文词数', total], ['预计分钟', minutes], ['已收藏', saved], ['未掌握', active]] as const)
          .map(([label, value]) => <div key={label} className="flex flex-col-reverse">
            <dt>{label}</dt><dd className="text-base font-bold text-otter-ink">{value.toLocaleString()}</dd>
          </div>)}
      </dl>
      {source.truncated && <p className="text-xs text-amber-800">文章较长，仅分析了前段内容。</p>}
      <div className="flex gap-2">
        {(report.focus.length > 0 || report.advanced.length > 0) && (
          <button type="button" className="flex-1 rounded-lg bg-otter-tint font-semibold text-otter-accent hover:bg-indigo-100"
            onClick={() => document.getElementById('reading-terms')?.scrollIntoView({ block: 'start' })}>查看重点词汇</button>
        )}
        <button type="button" className="primary flex-1" onClick={start}>开始阅读</button>
      </div>
      {failed && <p role="alert" className="text-xs text-otter-danger">网页已变化，请重新分析。</p>}
    </section>
    <section className="panel space-y-2 py-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">CEFR 词汇分布</h3>
        <span className="text-xs text-otter-muted">词表覆盖 {Math.round(known / total * 100)}%</span>
      </div>
      <div className="flex h-2 gap-px overflow-hidden rounded-full bg-otter-canvas">
        {counts.map((n, i) => n > 0 && <span key={i} className={colors[i]} style={{ flex: n }} />)}
      </div>
      <div className="grid grid-cols-3 gap-x-3 gap-y-1 text-xs text-otter-muted">
        {bands.map((band, i) => <span key={band} className="flex items-center gap-1">
          <i className={`size-2 rounded-sm ${colors[i]}`} />{band}<strong className="ml-auto">{counts[i]}</strong>
        </span>)}
      </div>
      <p className="text-xs leading-relaxed text-otter-muted">{level
        ? '结合词汇级别、词频和句长估算，仅供参考。'
        : total < 30 ? '英文不足 30 词，暂不估级。' : '词表覆盖不足一半，暂不估级。'}</p>
    </section>
  </>
}

export function Reading() {
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    void currentArticle().then(result => {
      if (active) setReport(result)
    }).catch(e => {
      if (active) setError(e instanceof Error ? e.message : '暂时无法分析当前网页')
    })
    return () => { active = false }
  }, [revision])
  function onSaved() {
    // Keep the expanded example in place and ignore late replies after a refresh.
    setReport(current => current && current.source === report?.source
      ? { ...current, saved: current.saved + 1, active: current.active + 1 } : current)
  }
  return (
    <section className="max-h-[524px] space-y-3 overflow-y-auto p-4 [overflow-wrap:anywhere] [scrollbar-width:thin]">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">阅读分析</h2>
        <button type="button" className="flex items-center gap-1 text-xs text-otter-accent" disabled={!error && !report}
          onClick={() => { setReport(undefined); setError(''); setRevision(n => n + 1) }}>
          <Icon name="review" size={14} />重新分析
        </button>
      </div>
      {error ? <p className="panel text-otter-muted" role="alert">{error}</p> : !report
        ? <p role="status" className="text-otter-muted">正在本机分析正文…</p> : <>
          <Overview report={report} />
          <div id="reading-terms" className="scroll-mt-3 space-y-3">
            {([['重点词汇 · 尚未掌握', report.focus], ['建议预习', report.advanced]] as const).map(([name, terms]) => (
              terms.length > 0 && <section key={name} className="panel py-3">
                <h3 className="mb-1 font-semibold">{name}</h3>
                <ul className="divide-y divide-otter-border">
                  {terms.map(term => <Term key={term.word} term={term} source={report.source} onSaved={onSaved} />)}
                </ul>
              </section>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-otter-muted">按每分钟 180 词估算。已收藏和未掌握按匹配词条去重，未掌握仅统计已收藏词条。分析只在本机进行。</p>
        </>}
    </section>
  )
}
