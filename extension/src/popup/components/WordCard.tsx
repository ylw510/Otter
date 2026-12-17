import { Icon } from '../../Icon'
import { useState } from 'react'
import type { Word } from '../../types'
import { appendReturnHighlightUrl } from '../../utils/appendReturnHighlightUrl'
import { updateWord } from '../../utils/storage'
import { wordMeaning } from '../../utils/wordMeaning'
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
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(meaning)
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)

  const openEdit = () => {
    setDraft(meaning)
    setSaveErr(null)
    setEditing(true)
  }

  const cancelEdit = () => {
    setDraft(meaning)
    setSaveErr(null)
    setEditing(false)
  }

  const save = async () => {
    setSaving(true)
    setSaveErr(null)
    try {
      await updateWord(word.id, draft)
      setEditing(false)
    } catch (e) {
      setSaveErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <article className="panel [overflow-wrap:anywhere]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3 lang="en" className="text-[19px]/7 font-bold tracking-tight">{word.word}</h3>
          <SpeakButton text={word.word} />
        </div>
        {!editing && meaning && (
          <button type="button" onClick={openEdit} title="编辑释义" aria-label="编辑释义"
            className="flex size-7 shrink-0 items-center justify-center rounded-lg text-otter-subtle hover:bg-otter-tint hover:text-otter-accent">
            <Icon name="edit" size={16} />
          </button>
        )}
      </div>
      <Phonetic key={word.word} text={word.word} />
      {editing ? (
        <div className="mt-2">
          <textarea
            autoFocus
            aria-label="释义"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Escape') cancelEdit()
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void save()
            }}
            rows={2}
            placeholder="输入释义或简短说明…"
            className="field resize-y"
            disabled={saving}
          />
          {saveErr && <p role="alert" className="text-xs text-otter-danger">{saveErr}</p>}
          <div className="mt-1 flex justify-end gap-2 text-xs">
            <button className="rounded-lg px-3 text-otter-muted hover:bg-otter-canvas" onClick={cancelEdit} disabled={saving}>
              取消
            </button>
            <button className="primary" onClick={() => void save()} disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </button>
          </div>
        </div>
      ) : meaning ? (
        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{meaning}</p>
      ) : (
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
