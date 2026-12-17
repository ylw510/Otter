import { Icon } from '../Icon'
/* Content script entry: exports init hook + inline UI — not Fast Refresh oriented */
/* eslint-disable react-refresh/only-export-components */
import type { Root } from 'react-dom/client'
import { mountSurface } from './mount'
import { useEffect, useState } from 'react'
import { APP_NAME, LOG_PREFIX, prefixedDomId } from '../brand'
import type { ExplainRequest, Message } from '../types'
import { getContextSentence, siteLabel } from '../utils/dom'
import { saveWord } from '../utils/storage'

let host: HTMLDivElement | null = null
let reactRoot: Root | null = null

/** X 等站点常在 mouseup 时清空 Range；在 selectionchange 时缓存几何，mouseup 可回落 */
let lastSelectionSnapshot: { text: string; rect: DOMRect } | null = null

function updateSelectionSnapshot() {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount < 1) return
  const text = sel.toString().trim()
  if (!text) return
  const rect = sel.getRangeAt(0).getBoundingClientRect()
  lastSelectionSnapshot = { text, rect }
}

function ensureShadowMount() {
  if (host) return
  host = document.createElement('div')
  host.id = prefixedDomId('copilot-host')
  document.body.appendChild(host)
  reactRoot = mountSurface(host)
}

function closeMenu() {
  reactRoot?.render(null)
}

/** document 上监听时，点 Shadow 内节点会被重定向为 host，contains(内部) 不可靠 */
function eventPathIncludesBrandHost(e: Event): boolean {
  return Boolean(host && e.composedPath().includes(host))
}

type MenuProps = {
  text: string
  top: number
  left: number
  above: boolean
  onDone: () => void
}

function FloatingMenu({ text, top, left, above, onDone }: MenuProps) {
  const [toast, setToast] = useState<string | null>(null)
  const [isError, setIsError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [explainBusy, setExplainBusy] = useState(false)
  const [explainText, setExplainText] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDone()
    }
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onDone)
    window.addEventListener('scroll', onDone)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onDone)
      window.removeEventListener('scroll', onDone)
    }
  }, [onDone])

  useEffect(() => {
    if (!toast || isError) return
    const timer = window.setTimeout(onDone, 850)
    return () => window.clearTimeout(timer)
  }, [toast, isError, onDone])

  const handleSave = async () => {
    setSaving(true)
    setToast(null)
    const payload = {
      word: text,
      sentence: getContextSentence(text),
      source_url: location.href,
      source_site: siteLabel(),
      source_title: document.title || undefined,
    }
    console.info(`${LOG_PREFIX}[Save] click → saveWord()`, {
      word: payload.word,
      source_site: payload.source_site,
      source_url: payload.source_url.slice(0, 120),
    })
    try {
      const result = await saveWord(payload)
      console.info(`${LOG_PREFIX}[Save] saveWord() resolved`, {
        id: result.id,
        word: result.word,
      })
      setToast('已保存到我的词汇')
      setIsError(false)
    } catch (e) {
      console.error(`${LOG_PREFIX}[Save] saveWord() rejected`, e)
      setToast(e instanceof Error && e.message ? e.message : '保存失败')
      setIsError(true)
    } finally {
      setSaving(false)
    }
  }

  const handleExplain = async () => {
    setToast(null)
    setExplainBusy(true)
    setExplainText(null)
    try {
      const payload: ExplainRequest = {
        text,
        sentence: getContextSentence(text),
      }
      const msg: Message<ExplainRequest> = {
        type: 'EXPLAIN_TEXT',
        payload,
      }
      const data = (await chrome.runtime.sendMessage(msg)) as {
        explanation?: string
        error?: string
      }
      if (data?.error) {
        setToast(data.error)
        setIsError(true)
      } else {
        setExplainText(data?.explanation ?? '')
      }
    } catch {
      setToast('获取释义失败')
      setIsError(true)
    } finally {
      setExplainBusy(false)
    }
  }

  const feedbackPosition = {
    '--anchor': `${left}px`,
    ...(above ? { bottom: window.innerHeight - top + 8 } : { top: top + 50 }),
  }
  const busy = saving || explainBusy || (!!toast && !isError)

  return (
    <>
      <div className="surface tools" style={{ top, left }} onMouseDown={(e) => e.preventDefault()}>
        <button type="button" className="primary" title={`${APP_NAME} · 保存到词汇表`}
          disabled={busy} onClick={() => void handleSave()}>
          <Icon name="bookmark" size={16} /> {saving ? '保存中' : '保存'}
        </button>
        <button type="button" disabled={busy} onClick={() => void handleExplain()}>
          <Icon name="book" size={16} /> {explainBusy ? '查询中' : '解释'}
        </button>
      </div>
      {!toast && explainText !== null && (
        <div className="surface explanation" style={feedbackPosition} role="status">
          <div className="heading">
            <Icon name="book" /> {text}
            <button className="close" aria-label="关闭释义" onClick={onDone}>
              <Icon name="close" />
            </button>
          </div>
          {explainText || '暂无释义'}
        </div>
      )}
      {toast && (
        <div style={feedbackPosition} className={isError ? 'toast error' : 'toast'} role={isError ? 'alert' : 'status'}>
          {toast}
        </div>
      )}
    </>
  )
}

export function initSelectionMenu() {
  ensureShadowMount()

  document.addEventListener('selectionchange', updateSelectionSnapshot)

  /** capture：先于页面冒泡里清空选区的逻辑，尽量读到真实 Range */
  document.addEventListener(
    'mouseup',
    (e) => {
      const selection = window.getSelection()
      const selected = selection?.toString().trim() ?? ''

      if (eventPathIncludesBrandHost(e)) {
        return
      }

      if (!selected || selected.length < 1) {
        closeMenu()
        return
      }

      console.log(`${LOG_PREFIX} selected:`, selected)

      let rect: DOMRect | null = null
      if (selection && selection.rangeCount > 0) {
        rect = selection.getRangeAt(0).getBoundingClientRect()
      } else if (
        lastSelectionSnapshot &&
        lastSelectionSnapshot.text === selected
      ) {
        console.info(
          `${LOG_PREFIX} rangeCount=0 but text matches cache (e.g. X.com cleared range); using cached rect`,
        )
        rect = lastSelectionSnapshot.rect
      }

      if (!rect || (rect.width === 0 && rect.height === 0)) {
        const fallback = new DOMRect(e.clientX, e.clientY, 0, 0)
        console.warn(
          `${LOG_PREFIX} no usable rect; anchoring menu to pointer`,
          { rangeCount: selection?.rangeCount, selected },
        )
        rect = fallback
      }

      /** fixed + getBoundingClientRect 均为视口坐标，禁止再加 scrollX/Y（否则菜单会跑出屏幕） */
      const above = rect.top > window.innerHeight - rect.bottom
      const anchor = above ? rect.top - 50 : rect.bottom + 8
      const top = Math.max(4, Math.min(anchor, window.innerHeight - 46))
      const center = rect.left + rect.width / 2
      const margin = Math.min(100, window.innerWidth / 2)
      const left = Math.max(margin, Math.min(center, window.innerWidth - margin))

      reactRoot?.render(
        <FloatingMenu
          key={selected}
          text={selected}
          top={top}
          above={above}
          left={left}
          onDone={closeMenu}
        />,
      )
    },
    true,
  )

  document.addEventListener('mousedown', (e) => {
    if (eventPathIncludesBrandHost(e)) return
    closeMenu()
  })
}
