import { useState } from 'react'
import { topics, type Topic } from './analysis'
import { Icon } from './Icon'
import type { ExplainRequest, ExplainResponse } from './types'

type Props = Pick<ExplainRequest, 'text' | 'sentence'>

function Section({ text, sentence, topic }: Props & { topic: Topic }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [answer, setAnswer] = useState('')

  async function load() {
    if (busy || answer) return
    setBusy(true)
    setError('')
    try {
      const result: ExplainResponse & { error?: string } = await chrome.runtime.sendMessage({
        type: 'EXPLAIN_TEXT', payload: { text, sentence, topic },
      })
      if (!result?.explanation) throw new Error(result?.error || '未能获取解析，请重试')
      setAnswer(result.explanation)
    } catch (e) {
      setError(e instanceof Error ? e.message : '未能获取解析，请重试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="otter-topic">
      <button type="button" aria-expanded={open} onClick={e => {
        if (!e.isTrusted) return
        setOpen(!open)
        if (!open) void load()
      }}>
        {topics[topic]} <Icon name="chevron" size={14} />
      </button>
      {open && (
        error ? <p role="alert">{error} <button type="button" onClick={e => { if (e.isTrusted) void load() }}>重试</button></p>
          : <p role="status">{busy ? '正在生成…' : answer}</p>
      )}
    </div>
  )
}

export function AnalysisPanel({ text, sentence }: Props) {
  // Only mount the nine sections for cards that have been opened.
  const [visited, setVisited] = useState(false)
  return (
    <details className="otter-analysis" onToggle={e => { if (e.currentTarget.open) setVisited(true) }}>
      <summary><Icon name="sparkle" size={15} />AI 深度解析<Icon name="chevron" size={14} /></summary>
      <small>点击下方单项生成，可能产生模型费用。</small>
      {visited && (Object.keys(topics) as Topic[]).map(topic =>
        <Section key={topic} topic={topic} text={text} sentence={sentence} />)}
    </details>
  )
}
