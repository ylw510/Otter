/* eslint-disable react-refresh/only-export-components */
import type { Root } from 'react-dom/client'
import { mountSurface } from './mount'
import { getContextSentence } from '../utils/dom'
import { explain, preferences } from './translation'
import { DOM_ID_PREFIX, prefixedDomId } from '../brand'

const HOVER_DELAY_MS = 800

let hoverHost: HTMLDivElement | null = null
let hoverRoot: Root | null = null
let hoverTimer: ReturnType<typeof setTimeout> | null = null
let lastEvent: MouseEvent | null = null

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
  hoverRoot = mountSurface(hoverHost)
}

function hideTooltip() {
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
  return raw.length > 1 ? { text: raw, sentence: getContextSentence(raw, range).slice(0, 240) } : null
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
  if (!preferences.hoverTranslateEnabled) {
    hideTooltip()
    return
  }
  if (isOtterUi(e)) {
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
    const { explanation: body } = await explain(word, 'hover')
    if (e !== lastEvent) return
    hoverRoot?.render(<TooltipView left={left} top={top} body={body} loading={false} />)
  } catch (error) {
    if (e !== lastEvent) return
    const body = error instanceof Error ? error.message : '获取释义失败'
    hoverRoot?.render(<TooltipView left={left} top={top} body={body} loading={false} />)
  }
}

export function initHoverExplain() {
  ensureHoverMount()
  const onMove = (e: MouseEvent) => {
    if (!e.isTrusted) return
    if (hoverTimer) clearTimeout(hoverTimer)
    hideTooltip()
    if (!preferences.hoverTranslateEnabled || e.buttons || !window.getSelection()?.isCollapsed) return
    lastEvent = e
    hoverTimer = window.setTimeout(() => {
      if (lastEvent) void runHoverExplain(lastEvent)
    }, HOVER_DELAY_MS)
  }

  document.addEventListener('mousemove', onMove)
  document.addEventListener('mousedown', hideTooltip, true)
  document.addEventListener('scroll', hideTooltip, true)

  const resetHover = () => {
    if (hoverTimer) clearTimeout(hoverTimer)
    hideTooltip()
  }
  window.addEventListener('blur', resetHover, true)
  return resetHover
}
