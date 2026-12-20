import { phraseSurface } from '../../phrases'
import { Icon } from '../../Icon'
import { useContext, useState } from 'react'
import { splitSummary } from '../../analysis'
import { Labels } from './Organize'
import { Explanation, ExplanationDetails } from '../../Explanation'
import { ReadingPreferences } from '../readingPreferences'
import type { Word } from '../../types'
import { appendReturnHighlightUrl } from '../../utils/appendReturnHighlightUrl'
import { deleteWord, focusAction, updateWord, updateExplanation } from '../../utils/storage'
import { wordMeaning } from '../../utils/wordMeaning'
import { MasterySelect } from './Mastery'
import { SpeakButton } from './SpeakButton'
import { Phonetic } from './Phonetic'

type Props = { word: Word; compact: boolean }

function Sentence({ text, term }: { text: string; term: string }) {
  const index = text.toLowerCase().indexOf(term.toLowerCase())
  if (index < 0) return text

  return (
    <>
      {text.slice(0, index)}
      <mark className="bg-transparent font-semibold text-otter-accent">{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length)}
    </>
  )
}

export function WordCard({ word, compact }: Props) {
  const prefs = useContext(ReadingPreferences)
  const { translationMode } = prefs
  const [expanded, setExpanded] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const date = new Date(word.created_at)
  const sentence = word.sentence
  const surface = phraseSurface(word.word, sentence)
  const meaning = wordMeaning(word)
  const summary = splitSummary(meaning)
  const long = summary.meaning.length > 85 || summary.meaning.split('\n').length > 3
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view')
  const [draft, setDraft] = useState(meaning)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const openEdit = () => {
    setDraft(meaning)
    setMode('edit')
  }

  const cancel = () => {
    setError(null)
    setMode('view')
  }

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      if (mode === 'delete') {
        await deleteWord(word.id)
      } else {
        await updateWord(word.id, draft)
        setMode('view')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (compact && !expanded && mode === 'view') {
    return (
      <article className="flex items-center gap-1 hover:bg-otter-canvas">
        <button type="button" onClick={() => setExpanded(true)} aria-expanded={false}
          aria-label={`展开「${word.word}」`} className="min-w-0 flex-1 py-2 text-left">
          <span className="flex items-baseline gap-1.5">
            <span lang="en" className="truncate text-[15px]/5 font-semibold">{word.word}</span>
            {word.encounters > 0 && <span title="遇见次数" className="shrink-0 text-[11px] text-otter-subtle">{word.encounters} 次</span>}
          </span>
          <span className="mt-0.5 block truncate text-xs/4 text-otter-muted">{summary.meaning || '暂无释义'}</span>
        </button>
        <SpeakButton text={word.word} />
        <button type="button" aria-label="查看词卡" aria-expanded={false} onClick={() => setExpanded(true)}
          className="grid size-7 place-items-center rounded-lg text-otter-subtle hover:bg-otter-tint">
          <Icon name="chevron" size={16} />
        </button>
      </article>
    )
  }

  return (
    <article className={`[overflow-wrap:anywhere] ${compact ? 'border-l-2 border-otter-accent p-3' : 'panel'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3 lang="en" className="text-[19px]/7 font-bold tracking-tight">
            {compact && mode === 'view' ? (
              <button type="button" aria-expanded="true" aria-label={`收起「${word.word}」`}
                onClick={() => setExpanded(false)} className="text-left">{word.word}</button>
            ) : word.word}
          </h3>
          <SpeakButton text={word.word} />
        </div>
        {mode === 'view' && (
          <div className="flex shrink-0 gap-1">
            {meaning && (
              <button type="button" onClick={openEdit} title="编辑释义" aria-label="编辑释义"
                className="flex size-7 items-center justify-center rounded-lg text-otter-subtle hover:bg-otter-tint hover:text-otter-accent">
                <Icon name="edit" size={16} />
              </button>
            )}
            <button type="button" onClick={() => setMode('delete')} title="删除收藏" aria-label={`删除收藏「${word.word}」`}
              className="flex size-7 items-center justify-center rounded-lg text-otter-subtle hover:bg-otter-danger/10 hover:text-otter-danger">
              <Icon name="trash" size={16} />
            </button>
            {compact && (
              <button type="button" aria-label="收起词卡" aria-expanded="true" onClick={() => setExpanded(false)}
                className="grid size-7 rotate-180 place-items-center rounded-lg text-otter-subtle hover:bg-otter-tint">
                <Icon name="chevron" size={16} />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <Phonetic key={word.word} text={word.word} />
        {mode === 'view' && <MasterySelect word={word} />}
      </div>
      {mode === 'delete' && (
        <div className="my-2 rounded-lg bg-otter-danger/5 p-2 text-xs"
          role="group" aria-label={`删除收藏「${word.word}」`}
          onKeyDown={(e) => { if (e.key === 'Escape' && !busy) cancel() }}>
          <div className="flex flex-wrap items-center justify-end gap-1">
            <span className="mr-auto font-medium">删除这条收藏？</span>
            <button type="button" autoFocus className="rounded-lg px-2 py-2 text-otter-muted hover:bg-white"
              onClick={cancel} disabled={busy}>取消</button>
            <button type="button" className="rounded-lg bg-otter-danger px-3 py-2 font-semibold text-white hover:bg-otter-danger/90"
              onClick={submit} disabled={busy}>{busy ? '删除中…' : '确认删除'}</button>
          </div>
          {error && <p role="alert" className="mt-1 text-otter-danger">{error}</p>}
        </div>
      )}
      {mode === 'edit' ? (
        <div className="mt-2">
          <textarea
            autoFocus
            aria-label="释义"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Escape') cancel()
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void submit()
            }}
            rows={2}
            placeholder="输入释义或简短说明…"
            className="field resize-y"
            disabled={busy}
          />
          {error && <p role="alert" className="text-xs text-otter-danger">{error}</p>}
          <div className="mt-1 flex justify-end gap-2 text-xs">
            <button className="rounded-lg px-3 text-otter-muted hover:bg-otter-canvas" onClick={cancel} disabled={busy}>
              取消
            </button>
            <button className="primary" onClick={submit} disabled={busy}>
              {busy ? '保存中…' : '保存'}
            </button>
          </div>
        </div>
      ) : meaning ? (
        <div className="mt-1 text-sm leading-relaxed">
          <p className={`whitespace-pre-line ${long && !compact && !showAll ? 'line-clamp-3' : ''}`}>{summary.meaning}</p>
          {long && !compact && <button type="button" className="text-xs font-medium text-otter-accent"
            aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? '收起释义' : '展开完整释义'}</button>}
          <ExplanationDetails summary={summary} />
        </div>
      ) : mode === 'view' && (
        <button type="button" className="mt-1 py-0.5 font-medium text-otter-accent hover:underline" onClick={openEdit}>
          ＋ 添加释义
        </button>
      )}
      {sentence && sentence.trim() !== word.word.trim() && (
        <p className="mt-2.5 border-l-2 border-indigo-200 pl-2.5 leading-relaxed text-otter-muted">
          <Sentence text={sentence} term={surface} />
          <SpeakButton text={sentence} sentence />
        </p>
      )}
      {mode === 'view' && translationMode === 'direct' && <Explanation card prefs={prefs}
        text={word.word} sentence={sentence} page={{ title: word.source_title, site: word.source_site }}
        apply={async value => { await updateExplanation(word.id, value) }} />}
      {mode === 'view' && word.mastery !== 'mastered' && (word.priority || word.schedule) && (
        <p className="mt-2 text-xs text-otter-accent">
          {word.priority ? '填空错题 · 重点复习' : '复习到期时间 · ' + new Date(word.schedule!.due).toLocaleString('zh-CN', {
            month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
          })}
        </p>
      )}
      {mode === 'view' && <Labels word={word}/>}
      {mode === 'view' && <div className="mt-2 text-xs">
        <button type="button" className="rounded-lg bg-otter-canvas px-2 py-1.5 text-otter-accent aria-pressed:bg-otter-tint"
          disabled={busy} aria-pressed={word.focus === 'marked'} onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              await focusAction(word.id, word.focus === 'marked' ? 'reset' : 'mark')
            } catch (e) {
              setError(e instanceof Error ? e.message : '标记失败')
            } finally {
              setBusy(false)
            }
          }}>{word.focus === 'marked' ? '已标记易混淆 · 取消' : '标记易混淆'}</button>
        {error && <p role="alert" className="text-otter-danger">{error}</p>}
      </div>}
      <footer className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-otter-subtle">
        <span className="shrink-0" title="每张词卡在同一页面内最多记录一次">遇见 {word.encounters} 次</span>
        {word.source_url ? (
          <a
            href={appendReturnHighlightUrl(word.source_url, surface)}
            target="_blank"
            rel="noreferrer"
            title={word.source_title || word.source_url}
            className="flex min-w-0 items-center gap-0.5 hover:text-otter-accent hover:underline"
          >
            <span className="truncate">{word.source_site || word.source_title || word.source_url}</span>
            <Icon name="link" size={14} />
          </a>
        ) : <span className="truncate">{word.source_site}</span>}
        <time className="ml-auto shrink-0" title={date.toLocaleString()}>
          {date.toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })}
        </time>
      </footer>
    </article>
  )
}
