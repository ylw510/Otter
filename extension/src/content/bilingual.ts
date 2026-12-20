import { isDark } from './surfaceTheme'
import { articleRoot, exclude } from './articleDom'
import { translateInBrowser } from './browserTranslator'
import { ParagraphTranslator } from './paragraphTranslator'
import { preferences } from './translation'
import type { TranslationMode } from '../types'

export type ReadingMode = 'off' | 'all' | 'hover' | 'selection'
const paragraphs = 'p,li,blockquote,h1,h2,h3,h4,h5,h6,figcaption,dd,td,[role="paragraph"],div'
const nested = paragraphs + ',section,article,main,ul,ol,table'
const own = '[id^="otter-parallel-"]'

function eligible(el: HTMLElement) {
  return !el.isContentEditable && !el.closest(exclude) && !el.querySelector(nested) &&
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
}

// Read only visible prose. Never send a hidden descendant, code or editable text.
function sourceText(el: HTMLElement) {
  if (!eligible(el)) return ''
  const parts: string[] = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement!
    if (!parent.closest(exclude) && parent.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
      parts.push(node.textContent ?? '')
    } else parts.push(' ')
  }
  const text = parts.join('').replace(/\s+/g, ' ').trim()
  return /[a-z]{2}/i.test(text) ? text : ''
}

type Output = { host: HTMLElement; line: HTMLElement; text: string }
let serial = 0

function createOutput(el: HTMLElement, text: string): Output {
  const host = document.createElement('span')
  host.id = 'otter-parallel-' + ++serial
  host.lang = 'zh-CN'
  host.translate = false
  host.style.cssText = 'display:block!important;clear:both;margin:6px 0 14px;text-align:left;'
  const line = document.createElement('span')
  line.style.cssText = 'display:block;border-left:3px solid #8b83ed;padding:7px 12px;background:#f4f3ff;color:#353458;font:normal 15px/1.75 system-ui,sans-serif;overflow-wrap:anywhere;border-radius:0 8px 8px 0'
  if (isDark()) { line.style.background='#2c2a46'; line.style.color='#e2e1ff' }
  line.textContent = '正在翻译…'
  host.attachShadow({ mode: 'closed' }).append(line)
  if (el.matches('li,td,dd')) el.append(host)
  else el.after(host)
  return { host, line, text }
}

let session: ParallelReading | undefined

class ParallelReading {
  readonly url = location.href
  readonly engine = preferences.translationMode
  readonly root = articleRoot()
  private readonly outputs = new Map<HTMLElement, Output>()
  private readonly translator = new ParagraphTranslator(async text => {
    if (this.engine === 'browser') return translateInBrowser(text)
    const reply = await chrome.runtime.sendMessage({ type: 'TRANSLATE_PARAGRAPH', payload: text })
    if (!reply?.translation) throw new Error(reply?.error || '翻译未返回结果')
    return reply.translation
  })
  private readonly visible = new Set<HTMLElement>()
  private readonly queue = new Set<HTMLElement>()
  private readonly observed = new Set<HTMLElement>()
  private readonly events = new AbortController()
  private running = false
  private hover?: HTMLElement
  private hoverTimer?: number
  private refreshTimer?: number
  private readonly observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement
      if (!this.observed.has(el)) continue
      if (entry.isIntersecting) {
        this.visible.add(el)
        this.enqueue(el)
      } else {
        this.visible.delete(el)
        this.queue.delete(el)
      }
    }
  })
  private readonly changes = new MutationObserver(records => {
    if (records.every(r => r.type === 'childList' && [...r.addedNodes, ...r.removedNodes]
      .every(n => n instanceof Element && n.matches(own)))) return
    this.refreshTimer ??= window.setTimeout(() => {
      this.refreshTimer = undefined
      if (this.current() && !document.hidden) this.scan()
    }, 300)
  })

  readonly mode: Exclude<ReadingMode, 'off'>
  constructor(mode: Exclude<ReadingMode, 'off'>) { this.mode = mode }

  start() {
    const { signal } = this.events
    if (this.mode === 'hover') {
      document.addEventListener('mousemove', this.move, { signal })
      document.addEventListener('mouseleave', this.leave, { signal })
    }
    if (this.mode === 'all') this.scan()
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.current()) {
        this.scan()
        void this.drain()
      }
    }, { signal })
    this.changes.observe(document.body, { subtree: true, childList: true, characterData: true })
  }

  private current() {
    if (session !== this) return false
    if (location.href !== this.url || this.engine !== preferences.translationMode || !this.root.isConnected) {
      stop()
      return false
    }
    return true
  }

  private scan() {
    for (const [el, output] of this.outputs) {
      if (!el.isConnected || !output.host.isConnected ||
          (this.mode !== 'selection' && !this.root.contains(el)) || sourceText(el) !== output.text) {
        this.remove(el)
      }
    }
    if (this.mode !== 'all') return
    for (const el of this.observed) {
      if (el.isConnected && this.root.contains(el)) continue
      this.observer.unobserve(el)
      this.observed.delete(el)
      this.visible.delete(el)
      this.queue.delete(el)
    }
    // A placeholder may receive text without crossing an intersection threshold.
    for (const el of this.visible) this.enqueue(el)
    for (const el of this.root.querySelectorAll<HTMLElement>(paragraphs)) {
      if (this.observed.has(el) || el.closest(exclude) || el.querySelector(nested)) continue
      this.observed.add(el)
      this.observer.observe(el)
    }
  }

  private leave = () => {
    clearTimeout(this.hoverTimer)
    if (this.hover) this.remove(this.hover)
    this.hover = undefined
  }

  private move = (e: MouseEvent) => {
    if (!e.isTrusted || !(e.target instanceof Element) || e.target.closest(own)) return
    const el = e.target.closest<HTMLElement>(paragraphs)
    if (el === this.hover) return
    this.leave()
    if (el && this.root.contains(el) && !e.buttons && eligible(el)) {
      this.hover = el
      this.hoverTimer = window.setTimeout(() => this.enqueue(el), 550)
    }
  }

  private remove(el: HTMLElement) {
    this.queue.delete(el)
    this.outputs.get(el)?.host.remove()
    this.outputs.delete(el)
  }

  enqueue(el: HTMLElement) {
    if (!this.current() || this.outputs.has(el)) return
    this.queue.add(el)
    void this.drain()
  }

  // Serial requests, bounded by the session. Stale replies never restore removed notes.
  private async drain() {
    if (this.running || document.hidden || !this.current()) return
    this.running = true
    try {
      for (const el of this.queue) {
        if (document.hidden || !this.current()) break
        this.queue.delete(el)
        if (!el.isConnected || this.outputs.has(el) || (this.mode !== 'selection' && !this.root.contains(el))) continue
        if (this.mode === 'all') {
          // Earlier translations can push a queued paragraph below the fold.
          const rect = el.getBoundingClientRect()
          if (rect.bottom <= 0 || rect.top >= innerHeight || rect.left >= innerWidth || rect.right <= 0) continue
        }
        const text = sourceText(el)
        if (!text) continue
        const output = createOutput(el, text)
        this.outputs.set(el, output)
        const { line } = output
        try {
          const translation = await this.translator.translate(text)
          if (!this.current()) return
          if (this.outputs.get(el) === output && sourceText(el) === text) line.textContent = translation
        } catch (e) {
          if (!this.current()) return
          line.textContent = e instanceof Error ? e.message : '翻译失败'
          const retry = document.createElement('button')
          retry.textContent = '重试'
          retry.style.cssText = 'margin-left:8px;color:#5146cb;border:none;background:transparent;cursor:pointer'
          retry.onclick = event => {
            if (!event.isTrusted) return
            this.translator.resume()
            for (const [source, note] of this.outputs) {
              if (!note.line.querySelector('button')) continue
              this.remove(source)
              if (this.mode !== 'all' || this.visible.has(source)) this.enqueue(source)
            }
          }
          line.append(retry)
        }
      }
    } finally {
      this.running = false
    }
  }

  close() {
    this.events.abort()
    clearTimeout(this.hoverTimer)
    clearTimeout(this.refreshTimer)
    this.observer.disconnect()
    this.changes.disconnect()
    this.queue.clear()
    for (const item of this.outputs.values()) item.host.remove()
    this.outputs.clear()
  }
}

function stop() {
  session?.close()
  session = undefined
}

export function readingMode(): ReadingMode {
  if (session && session.url !== location.href) stop()
  return session?.mode ?? 'off'
}

export function setReadingMode(mode: ReadingMode, engine: TranslationMode) {
  if (mode === 'off') { stop(); return { mode } }
  if (mode !== 'all' && mode !== 'hover') return { error: '无效的双语模式' }
  if (preferences.translationMode !== engine) return { error: '翻译方式已变化，请刷新网页后重试' }
  stop()
  session = new ParallelReading(mode)
  session.start()
  return { mode }
}

function confirmDirect(scope: string) {
  return preferences.translationMode !== 'direct' || window.confirm(`Otter 将把${scope}发送给已配置的模型服务商，可能收费。继续吗？`)
}

export function selectedParagraphs(range: Range) {
  if (chrome.extension?.inIncognitoContext || !/^https?:$/.test(location.protocol)) return []
  const root = range.commonAncestorContainer
  const container = root instanceof Element ? root : root.parentElement
  if (!container) return []
  const first = container.closest<HTMLElement>(paragraphs)
  const candidates = first && !first.querySelector(nested) ? [first] : container.querySelectorAll<HTMLElement>(paragraphs)
  return [...candidates].filter(el => range.intersectsNode(el) && sourceText(el))
}

export function translateSelection(elements: HTMLElement[]) {
  if (!elements.length || !confirmDirect('选中内容所在的完整段落')) return
  if (readingMode() !== 'selection') {
    stop()
    session = new ParallelReading('selection')
    session.start()
  }
  for (const el of elements) session?.enqueue(el)
}

export function initBilingual() {
  window.addEventListener('pagehide', stop)
  window.addEventListener('popstate', stop)
  chrome.runtime.onMessage.addListener(msg => { if (msg?.type === 'PREFERENCES_CHANGED') stop() })
  document.addEventListener('keydown', e => {
    if (!e.isTrusted || e.repeat || e.isComposing || e.defaultPrevented || !e.altKey || !e.shiftKey ||
        e.ctrlKey || e.metaKey || e.code !== 'Key' + (preferences.bilingualKey || 'B') ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable],[role="textbox"]'))) return
    e.preventDefault()
    if (readingMode() !== 'off') stop()
    else if (confirmDirect('当前网页进入视野的英文段落')) setReadingMode('all', preferences.translationMode)
  })
}
