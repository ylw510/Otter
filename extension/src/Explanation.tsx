import { useState } from 'react'
import { splitSummary } from './analysis'
import { AnalysisPanel } from './AnalysisPanel'
import { domains, requestContext, strengths, type Evidence, type Passage } from './explainContext'
import type { ContentPreferences, ExplainRequest, ExplainResponse } from './types'

export function ExplanationDetails({ summary }: { summary: ReturnType<typeof splitSummary> }) {
  return (
    <div className="otter-details">
      {(summary.context || summary.domain) && (
        <div className="otter-context">
          <strong>{summary.domain || '当前语境'}</strong>
          {summary.context}
        </div>
      )}
      {summary.translation && (
        <details>
          <summary>原句翻译</summary>
          {summary.translation}
        </details>
      )}
      {summary.other && (
        <details>
          <summary>其他常见含义</summary>
          {summary.other}
        </details>
      )}
    </div>
  )
}

type Props = {
  text: string
  sentence?: string
  page: Passage
  prefs: ContentPreferences
  initial?: ExplainResponse
  scope?: Evidence
  card?: boolean
  apply: (value: string) => Promise<void>
  onPreview?: (active: boolean) => void
}

export function Explanation({ text, sentence, page, prefs, initial, scope, card, apply, onPreview }: Props) {
  const [preview, setPreview] = useState<{ value: string; request: ExplainRequest }>()
  const [domain, select] = useState('')
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [updated, done] = useState(false)
  const value = preview?.value ?? initial?.explanation
  const summary = splitSummary(value ?? '')
  const active = preview?.request.context ?? scope
  const canExtend = !card && active?.mode !== 'deep' && !chrome.extension?.inIncognitoContext
  const changed = !updated && (preview || initial?.needsUpdate)

  async function refresh(more: boolean) {
    const context = requestContext(prefs, page, more ? 'more' : 'click')
    if (!context) return
    const request = { text, sentence, context, domain, refresh: true, more }
    wait(true)
    report('')
    try {
      const answer = await chrome.runtime.sendMessage({ type: 'EXPLAIN_TEXT', payload: request })
      if (!answer?.explanation) throw new Error(answer?.error || '未能获取释义，请重试')
      setPreview({ value: answer.explanation, request })
      onPreview?.(true)
      done(false)
    } catch (e) {
      report((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function update() {
    if (
      !value ||
      !confirm('将这条 AI 释义保存到词库？同一词卡已有的 AI 释义将被替换，手动编辑的释义仍优先显示。')
    )
      return
    wait(true)
    report('')
    try {
      await apply(value)
      done(true)
      onPreview?.(false)
    } catch (e) {
      report((e as Error).message)
    } finally {
      wait(false)
    }
  }

  return (
    <>
      {value && (!card || !updated) && (
        <div className="otter-definition" key={value}>
          {card && <small>新释义预览</small>}
          <div role="status">{summary.meaning}</div>
          <ExplanationDetails summary={summary} />
        </div>
      )}
      <AnalysisPanel
        key={JSON.stringify(preview?.request ?? scope)}
        text={text}
        sentence={sentence}
        context={active}
        domain={preview?.request.domain}
        more={preview?.request.more}
      />
      <div className="otter-refine">
        <div className="otter-refine-row">
          <select
            aria-label="指定专业领域"
            value={domain}
            disabled={busy}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">自动识别领域</option>
            {domains.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <button
            type="button"
            title="跳过本地缓存，可能产生模型费用"
            disabled={busy}
            onClick={(e) => {
              if (e.isTrusted) void refresh(false)
            }}
          >
            重新解释
          </button>
          {canExtend && (
            <button
              type="button"
              disabled={busy}
              onClick={(e) => {
                if (e.isTrusted) void refresh(true)
              }}
            >
              更多上下文
            </button>
          )}
        </div>
        <small>
          {active && strengths[active.mode] + '模式 · '}
          {busy
            ? '正在处理…'
            : updated
              ? '已更新 AI 释义，手动释义优先'
              : changed
                ? '新释义尚未写入词库'
                : card
                  ? '仅使用词卡已有信息，重新解释可能收费'
                  : '重新解释可能产生模型费用'}
        </small>
        {error && <div role="alert">{error}</div>}
        {changed && (
          <button
            type="button"
            className="otter-apply"
            disabled={busy}
            onClick={(e) => {
              if (e.isTrusted) void update()
            }}
          >
            {card || initial?.saved ? '更新已收藏释义' : '保存新释义'}
          </button>
        )}
      </div>
    </>
  )
}
