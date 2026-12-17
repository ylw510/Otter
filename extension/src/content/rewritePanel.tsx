import { Icon } from '../Icon'
/* eslint-disable react-refresh/only-export-components */
import type { Root } from 'react-dom/client'
import { mountSurface } from './mount'
import { useEffect, useRef, useState } from 'react'
import { prefixedDomId } from '../brand'
import {
  type Message,
  type RewriteRequest,
  type RewriteResponse,
  type RewriteResult,
  type RewriteStyle,
  DEFAULT_STYLES,
} from '../types'
import { setInputText } from '../utils/dom'

const STYLE_LABEL: Record<RewriteStyle, string> = {
  professional: '专业',
  native: '地道',
  casual: '日常',
  twitter_tech: '科技推文',
}

let rewriteHost: HTMLDivElement | null = null
let rewriteRoot: Root | null = null

function ensureRewriteMount() {
  if (rewriteHost) return
  rewriteHost = document.createElement('div')
  rewriteHost.id = prefixedDomId('rewrite-host')
  document.body.appendChild(rewriteHost)
  rewriteRoot = mountSurface(rewriteHost)
}

export function closeRewritePanel() {
  rewriteRoot?.render(null)
}

type PanelProps = {
  text: string
  targetInput: HTMLElement
  onClose: () => void
}

function RewritePanelView({ text, targetInput, onClose }: PanelProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [results, setResults] = useState<RewriteResult[] | null>(null)

  useEffect(() => {
    dialog.current?.showModal()
    const payload: RewriteRequest = { text, styles: DEFAULT_STYLES }
    const msg: Message<RewriteRequest> = {
      type: 'REWRITE_TEXT',
      payload,
    }
    chrome.runtime
      .sendMessage(msg)
      .then((data: RewriteResponse & { error?: string }) => {
        if (data?.error) {
          setErr(typeof data.error === 'string' ? data.error : '请求失败')
          setLoading(false)
          return
        }
        // Older or third-party servers may return empty or malformed variants.
        const valid = Array.isArray(data?.results)
          ? data.results.filter((r) =>
              DEFAULT_STYLES.includes(r?.style) && typeof r.text === 'string' && r.text.trim(),
            )
          : []
        setResults(valid)
        setLoading(false)
      })
      .catch((e: unknown) => {
        setErr(e instanceof Error ? e.message : String(e))
        setLoading(false)
      })
  }, [text])

  const apply = (t: string) => {
    if (!t.trim()) return
    setInputText(targetInput, t)
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="surface"
      aria-label="AI 改写"
      onCancel={onClose}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="heading">
        <Icon name="sparkle" size={20} /> AI 改写
        <button type="button" className="close" aria-label="关闭改写" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <div className="original">
        <strong>原文</strong>
        <div className="copy">{text}</div>
      </div>
      {loading ? (
        <div className="notice" role="status">正在生成改写建议…</div>
      ) : err ? (
        <div className="notice" role="alert">{err}</div>
      ) : results?.length ? (
        <ul className="results">
          {results.map((r) => (
            <li key={r.style}>
              <div className="variant">
                <strong>{STYLE_LABEL[r.style]}</strong>
                <button type="button" onClick={() => apply(r.text)}>替换原文</button>
              </div>
              <div className="copy">{r.text}</div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="notice">暂无改写建议</div>
      )}
    </dialog>
  )
}

export function openRewritePanel(text: string, targetInput: HTMLElement) {
  ensureRewriteMount()
  rewriteRoot?.render(
    <RewritePanelView
      text={text}
      targetInput={targetInput}
      onClose={closeRewritePanel}
    />,
  )
}
