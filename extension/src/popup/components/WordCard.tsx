import { Icon } from '../../Icon'
import { useState } from 'react'
import type { Word } from '../../types'
import { appendReturnHighlightUrl } from '../../utils/appendReturnHighlightUrl'
import { deleteWord, updateWord } from '../../utils/storage'
import { wordMeaning } from '../../utils/wordMeaning'
import { MasterySelect } from './Mastery'
import { SpeakButton } from './SpeakButton'
import { Phonetic } from './Phonetic'

type Props = { word: Word }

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

export function WordCard({ word }: Props) {
  const date = new Date(word.created_at)
  const sentence = word.sentence
  const meaning = wordMeaning(word)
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

  return (
    <article className="panel [overflow-wrap:anywhere]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3 lang="en" className="text-[19px]/7 font-bold tracking-tight">{word.word}</h3>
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
        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{meaning}</p>
      ) : mode === 'view' && (
        <button type="button" className="mt-1 py-0.5 font-medium text-otter-accent hover:underline" onClick={openEdit}>
          ＋ 添加释义
        </button>
      )}
      {sentence && sentence.trim() !== word.word.trim() && (
        <p className="mt-2.5 border-l-2 border-indigo-200 pl-2.5 leading-relaxed text-otter-muted">
          <Sentence text={sentence} term={word.word} />
        </p>
      )}
      <footer className="mt-3 flex items-center gap-3 text-xs text-otter-subtle">
        {word.source_url ? (
          <a
            href={appendReturnHighlightUrl(word.source_url, word.word)}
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
