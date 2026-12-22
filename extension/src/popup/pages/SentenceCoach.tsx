import { useContext, useState } from 'react'
import { Icon } from '../../Icon'
import type { Feedback, Word } from '../../types'
import { wordMeaning } from '../../utils/wordMeaning'
import { SpeakButton } from '../components/SpeakButton'
import { ReadingPreferences } from '../readingPreferences'

type Props = { words: Word[]; back: () => void; configure: () => void }

function Editor({ word, configure }: { word: Word; configure: () => void }) {
  const { translationMode } = useContext(ReadingPreferences)
  const [draft, setDraft] = useState('')
  const [feedback, setFeedback] = useState<Feedback>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function check() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await chrome.runtime.sendMessage({
        type: 'COACH_SENTENCE', payload: { text: word.word, sentence: draft.trim() },
      })
      if (!result?.improved) throw new Error(result?.error || '未收到批改结果，请重试')
      setFeedback(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : '批改失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  return <div className="space-y-3 [overflow-wrap:anywhere]">
    <div className="rounded-xl bg-otter-tint p-3">
      <div className="flex items-center gap-2"><strong className="text-lg">{word.word}</strong><SpeakButton text={word.word} /></div>
      <p className="text-otter-muted">{wordMeaning(word).split('\n')[0]}</p>
      {word.sentence && <details className="mt-1 text-xs">
        <summary className="cursor-pointer text-otter-accent">查看收藏原句</summary>
        <p className="mt-1 leading-relaxed">{word.sentence}</p>
      </details>}
    </div>
    {translationMode !== 'direct'
      ? <div className="space-y-3"><p>AI 批改需要模型直连。配置并保存后返回这里练习。</p>
        <button type="button" className="primary w-full" onClick={configure}>设置翻译方式</button></div>
      : <form className="space-y-2" onSubmit={e => { e.preventDefault(); void check() }}>
        <label className="block font-semibold" htmlFor="draft">用这个词或短语写一个英文句子</label>
        <textarea id="draft" className="field min-h-20" lang="en" maxLength={1000} value={draft} readOnly={busy}
          placeholder="写下你想表达的意思…" onChange={e => { setDraft(e.target.value); setFeedback(undefined); setError('') }} />
        <p className="text-xs text-otter-muted">仅在批改时向模型发送目标词和你的句子，可能收费。离开本题后草稿会清空。</p>
        {error && <p role="alert" className="text-otter-danger">{error}</p>}
        {!feedback && <button type="submit" disabled={busy || !/[a-z]/i.test(draft)} className="primary w-full">
          {busy ? '正在批改…' : 'AI 批改'}</button>}
      </form>}
    {feedback && <section className="space-y-2 pb-3" role="status">
      <div className="rounded-xl bg-teal-50 p-3 text-teal-950">
        <strong>推荐表达</strong><SpeakButton text={feedback.improved} sentence />
        <p className="mt-1 text-sm" lang="en">{feedback.improved}</p>
      </div>
      <p><strong>语法 </strong>{feedback.grammar}</p>
      <p><strong>用词 </strong>{feedback.usage}</p>
      <p><strong>理由 </strong>{feedback.reason}</p>
      <div className="rounded-xl bg-otter-canvas p-3">
        <strong>相似例句</strong><SpeakButton text={feedback.example} sentence />
        <p lang="en">{feedback.example}</p><p className="text-otter-muted">{feedback.translation}</p>
      </div>
    </section>}
  </div>
}

export function SentenceCoach({ words, back, configure }: Props) {
  const [selected, setSelected] = useState('')
  const cards = words.filter(w => /[a-z]/i.test(w.word) && w.word.length <= 240)
  const index = Math.max(0, cards.findIndex(w => w.id === selected))
  const word = cards[index]
  return <section className="px-4 pb-4">
    <div className="page-title">
      <button type="button" className="flex items-center gap-1 text-otter-accent" onClick={back}><Icon name="back" size={15} />练习</button>
      <h2>AI 造句</h2><span>{word ? index + 1 : 0}/{cards.length}</span>
    </div>
    {!word ? <p>在网页中收藏英文单词或短语后再来造句。</p> : <>
      <div className="mb-3 flex gap-2">
        <select className="field min-w-0 flex-1 truncate" aria-label="造句词汇" value={word.id} onChange={e => setSelected(e.target.value)}>
          {cards.map(w => <option key={w.id} value={w.id}>{w.word} · {(wordMeaning(w) || w.sentence || '').slice(0, 32)}</option>)}
        </select>
        <button type="button" className="rounded-lg bg-otter-tint px-3 text-otter-accent" disabled={cards.length < 2}
          onClick={() => setSelected(cards[(index + 1) % cards.length].id)}>下一词</button>
      </div>
      <Editor key={word.id} word={word} configure={configure} />
    </>}
  </section>
}
