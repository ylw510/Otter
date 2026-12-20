/* eslint-disable react-refresh/only-export-components */
import { readingMode } from './bilingual'
import { SavedHover } from './SavedHover'
import { highlightAt } from './vocabularyHighlight'
import type { Root } from 'react-dom/client'
import { mountSurface } from './mount'
import { siteLabel } from '../utils/dom'
import { nearby } from './passage'
import { requestContext } from '../explainContext'
import { splitSummary } from '../analysis'
import { explain, preferences } from './translation'
import { DOM_ID_PREFIX, prefixedDomId } from '../brand'

const SAVED_DELAY_MS = 250
const HOVER_DELAY_MS = 800

let hoverHost: HTMLDivElement | null = null
let hoverRoot: Root | null = null
let hoverTimer: ReturnType<typeof setTimeout> | null = null
let lastEvent: MouseEvent | null = null
let activeRect: DOMRect | undefined

function isOtterUi(e: MouseEvent): boolean {
  return e.composedPath().some(
    (n) =>
      n instanceof HTMLElement &&
      Boolean(n.id && n.id.startsWith(`${DOM_ID_PREFIX}-`)),
  )
}

function ensureHoverMount() {
  if (hoverHost) return
  hoverHost = document.createElement('div')
  hoverHost.id = prefixedDomId('hover-host')
  document.body.appendChild(hoverHost)
  hoverRoot = mountSurface(hoverHost, 'closed')
}

function hideTooltip() {
  if (hoverTimer) clearTimeout(hoverTimer)
  activeRect = undefined
  lastEvent = null
  hoverRoot?.render(null)
}

function caretRangeFromPoint(x: number, y: number): Range | null {
  if (!('caretRangeFromPoint' in document)) return null
  return (
    document as Document & {
      caretRangeFromPoint(x: number, y: number): Range | null
    }
  ).caretRangeFromPoint(x, y)
}

function getHoveredWord(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  if (!target) return null
  const isContent = target.closest(
    'article, p, h1, h2, h3, h4, li, td, [role="article"], main, .markdown-body',
  )
  if (!isContent) return null

  const range = caretRangeFromPoint(e.clientX, e.clientY)
  if (!range) return null
  try {
    const r = range as Range & { expand?(unit: string): void }
    r.expand?.('word')
  } catch {
    return null
  }
  const raw = range.toString().trim().replace(/[^a-zA-Z'-]/g, '')
  if (raw.length < 2) return null
  if (preferences.translationMode === 'browser') return { text: raw }
  const info = nearby(range, raw)
  const page = { ...info?.passage, title: document.title, site: siteLabel() }
  return { text: raw, sentence: info?.sentence ?? raw,
    context: requestContext(preferences, page, 'hover') }
}

type TipProps = {
  left: number
  top: number
  body: string
  loading: boolean
}

function TooltipView({ left, top, body, loading }: TipProps) {
  return (
    <div className="surface tip" role="tooltip" style={{ left, top }}>
      {loading ? '正在查询释义…' : body}
    </div>
  )
}

async function runHoverExplain(e: MouseEvent) {
  if (!preferences.hoverTranslateEnabled || readingMode() === 'hover') {
    hideTooltip()
    return
  }
  const word = getHoveredWord(e)
  if (!word) {
    hideTooltip()
    return
  }

  const pad = 12
  const left = Math.max(pad, Math.min(e.clientX + pad, window.innerWidth - 360 - pad))
  const top = Math.max(pad, Math.min(e.clientY + pad, window.innerHeight - 120))

  hoverRoot?.render(
    <TooltipView left={left} top={top} body="" loading />,
  )

  try {
    const { explanation } = await explain(word, 'hover')
    const { meaning, context } = splitSummary(explanation)
    const body = [meaning, context].filter(Boolean).join(' · ')
    if (e !== lastEvent) return
    hoverRoot?.render(<TooltipView left={left} top={top} body={body} loading={false} />)
  } catch (error) {
    if (e !== lastEvent) return
    const body = error instanceof Error ? error.message : '获取释义失败'
    hoverRoot?.render(<TooltipView left={left} top={top} body={body} loading={false} />)
  }
}

async function showHover(e: MouseEvent, allowTranslation = false) {
  const hit = await highlightAt(e.clientX, e.clientY)
  if (lastEvent !== e) return
  if (hit) {
    activeRect = hit.rect
    hoverRoot?.render(<SavedHover {...hit} close={hideTooltip} />)
  } else if (allowTranslation) {
    await runHoverExplain(e)
  } else if (preferences.hoverTranslateEnabled) {
    // Dynamic pages may add a highlight during the longer translation delay.
    hoverTimer = setTimeout(() => void showHover(e, true), HOVER_DELAY_MS - SAVED_DELAY_MS)
  }
}

export function initHoverExplain() {
  ensureHoverMount()
  function schedule(e: MouseEvent) {
    lastEvent = e
    hoverTimer = setTimeout(() => void showHover(e), SAVED_DELAY_MS)
  }
  const onMove = (e: MouseEvent) => {
    if (!e.isTrusted) return
    if (hoverTimer) clearTimeout(hoverTimer)
    if (e.composedPath().includes(hoverHost!)) return
    if (isOtterUi(e) || e.buttons || !window.getSelection()?.isCollapsed) {
      hideTooltip()
      return
    }
    if (activeRect) {
      const { left, right, top, bottom } = activeRect
      if (e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom) return
      // A short grace period lets the pointer cross from a word into its card.
      hoverTimer = setTimeout(() => {
        hideTooltip()
        schedule(e)
      }, 160)
      return
    }
    hideTooltip()
    schedule(e)
  }

  document.addEventListener('mousemove', onMove)
  document.addEventListener('mousedown', e => {
    if (!e.composedPath().includes(hoverHost!)) hideTooltip()
  }, true)
  document.addEventListener('scroll', hideTooltip, true)
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTooltip() })
  document.addEventListener('mouseleave', hideTooltip)
  window.addEventListener('blur', hideTooltip)
  window.addEventListener('resize', hideTooltip)
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type === 'HIGHLIGHTS_CHANGED') hideTooltip()
  })
  return hideTooltip
}
