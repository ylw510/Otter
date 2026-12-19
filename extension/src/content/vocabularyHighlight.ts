import { encounterTracker } from './encounters'
import { DOM_ID_PREFIX, HIGHLIGHT_ATTR } from '../brand'
import type { HighlightTerm } from '../types'
import { vocabularyMatcher } from './vocabularyMatcher'

const skip = `script,style,noscript,template,pre,code,kbd,textarea,input,select,button,svg,canvas,
  [hidden],[aria-hidden="true"],[role="textbox"],[contenteditable]:not([contenteditable="false"]),
  [id^="${DOM_ID_PREFIX}-"],[${HIGHLIGHT_ATTR}]`
const block = 'body,main,section,article,aside,header,footer,nav,div,p,li,td,th,h1,h2,h3,h4,h5,h6,blockquote,figure'
const limit = 200

const encounters = encounterTracker()
const ranges = new Map<Range, string[]>()
let loading: Promise<void> | undefined

function visibleParent(range: Range) {
  const parent = range.commonAncestorContainer
  const el = parent instanceof Element ? parent : parent.parentElement
  if (el?.isConnected && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return el
}

export async function highlightAt(x: number, y: number) {
  // Wait for the local index before considering an optional remote hover lookup.
  await loading
  for (const [range, ids] of ranges) {
    for (const rect of range.getClientRects()) {
      if (rect.left <= x && rect.right >= x && rect.top <= y && rect.bottom >= y) {
        if (visibleParent(range)?.contains(document.elementFromPoint(x, y))) {
          return { ids, rect, text: range.toString() }
        }
      }
    }
  }
}

function paint(terms: HighlightTerm[]) {
  const match = vocabularyMatcher(terms)
  const marks = { new: new Highlight(), learning: new Highlight() }
  CSS.highlights.set('otter-new', marks.new)
  CSS.highlights.set('otter-learning', marks.learning)
  const full = () => marks.new.size + marks.learning.size >= limit

  let checkTimer: number | undefined
  function checkViewport() {
    checkTimer = undefined
    if (document.hidden) return
    const visible = new Set<string>()
    for (const [range, ids] of ranges) {
      if (ids.every(id => encounters.seen.has(id) || visible.has(id))) continue
      const el = visibleParent(range)
      if (!el) continue
      for (const rect of range.getClientRects()) {
        const left = Math.max(rect.left, 0)
        const right = Math.min(rect.right, innerWidth)
        const top = Math.max(rect.top, 0)
        const bottom = Math.min(rect.bottom, innerHeight)
        if (right <= left || bottom <= top) continue
        // Skip clipped text in nested scroll panes and text behind overlays.
        const target = document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
        if (!target || !el.contains(target)) continue
        for (const id of ids) visible.add(id)
        break
      }
    }
    void encounters.record(visible)
  }
  function scheduleCheck() {
    checkTimer ??= window.setTimeout(checkViewport, 120)
  }

  // Adjacent inline elements can split a phrase. Never join across paragraphs or editors.
  function scan(root: Element) {
    if (!root.isConnected || root.closest(skip) || full()) return
    let text = ''
    const spans: { node: Text; offset: number }[] = []
    function flush() {
      if (text && !full() && /[a-z]/i.test(text)) {
        let i = 0
        for (const { start, end, level, ids } of match(text)) {
          while (spans[i + 1]?.offset <= start) i++
          const first = spans[i]
          while (spans[i + 1]?.offset < end) i++
          const range = document.createRange()
          range.setStart(first.node, start - first.offset)
          range.setEnd(spans[i].node, end - spans[i].offset)
          marks[level].add(range)
          ranges.set(range, ids)
          if (full()) break
        }
      }
      text = ''
      spans.length = 0
    }
    function walk(el: Element) {
      for (const child of el.childNodes) {
        if (full()) return
        if (child instanceof Text && child.length) {
          spans.push({ node: child, offset: text.length })
          text += child.data
        } else if (child instanceof Element) {
          if (child.matches(skip) || child.tagName === 'BR') {
            flush()
            continue
          }
          const separate = child.matches(block)
          if (separate) flush()
          walk(child)
          if (separate) flush()
        }
      }
    }
    walk(root)
    flush()
  }

  const dirty = new Set<Element>()
  let timer: number | undefined
  function refresh() {
    timer = undefined
    // Keep the outermost changed blocks, dropping stale ranges before rescanning.
    for (const el of dirty) {
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        if (dirty.has(parent)) { dirty.delete(el); break }
      }
    }
    const changed = Array.from(dirty)
    for (const mark of Object.values(marks)) {
      for (const range of mark) {
        if (range.collapsed || !range.startContainer.isConnected || !range.endContainer.isConnected ||
            changed.some(el => el.contains(range.startContainer))) {
          mark.delete(range)
          if (range instanceof Range) ranges.delete(range)
        }
      }
    }
    for (const el of dirty) scan(el)
    dirty.clear()
    scheduleCheck()
  }

  const observer = new MutationObserver(records => {
    for (const { target, attributeName } of records) {
      // Styles can reveal existing ranges without changing any text.
      if (attributeName === 'style' || attributeName === 'class') {
        scheduleCheck()
        continue
      }
      const el = target instanceof Element ? target : target.parentElement
      const root = el?.closest(block)
      if (root) dirty.add(root)
    }
    if (dirty.size) timer ??= window.setTimeout(refresh, 180)
  })
  scan(document.body)
  scheduleCheck()
  document.addEventListener('scroll', scheduleCheck, true)
  document.addEventListener('visibilitychange', scheduleCheck)
  window.addEventListener('resize', scheduleCheck)
  window.addEventListener('load', scheduleCheck)
  observer.observe(document.body, {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'contenteditable', 'role'],
  })
  return () => {
    observer.disconnect()
    document.removeEventListener('scroll', scheduleCheck, true)
    document.removeEventListener('visibilitychange', scheduleCheck)
    window.removeEventListener('resize', scheduleCheck)
    window.removeEventListener('load', scheduleCheck)
    clearTimeout(checkTimer)
    ranges.clear()
    clearTimeout(timer)
    CSS.highlights.delete('otter-new')
    CSS.highlights.delete('otter-learning')
  }
}

export function initVocabularyHighlight() {
  if (!CSS.highlights || typeof Highlight === 'undefined' || !/^https?:$/.test(location.protocol)) return
  let clear: (() => void) | undefined
  let version = 0
  let pending = false
  function reload() { loading = refreshTerms() }
  async function refreshTerms() {
    const current = ++version
    pending = document.hidden
    if (pending) {
      clear?.()
      clear = undefined
      return
    }
    let terms: unknown
    try {
      terms = await chrome.runtime.sendMessage({ type: 'GET_HIGHLIGHTS' })
    } catch {
      // An extension update invalidates content scripts in existing tabs.
    }
    if (version !== current) return
    clear?.()
    clear = Array.isArray(terms) && terms.length ? paint(terms) : undefined
  }
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type === 'HIGHLIGHTS_CHANGED') reload()
  })
  document.addEventListener('visibilitychange', () => { if (pending) reload() })
  window.addEventListener('pageshow', e => { if (e.persisted) reload() })
  reload()
}
