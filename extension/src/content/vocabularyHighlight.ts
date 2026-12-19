import { DOM_ID_PREFIX, HIGHLIGHT_ATTR } from '../brand'
import type { HighlightTerm } from '../types'
import { vocabularyMatcher } from './vocabularyMatcher'

const skip = `script,style,noscript,template,pre,code,kbd,textarea,input,select,button,svg,canvas,
  [hidden],[aria-hidden="true"],[role="textbox"],[contenteditable]:not([contenteditable="false"]),
  [id^="${DOM_ID_PREFIX}-"],[${HIGHLIGHT_ATTR}]`
const block = 'body,main,section,article,aside,header,footer,nav,div,p,li,td,th,h1,h2,h3,h4,h5,h6,blockquote,figure'
const limit = 200

function paint(terms: HighlightTerm[]) {
  const match = vocabularyMatcher(terms)
  const marks = { new: new Highlight(), learning: new Highlight() }
  CSS.highlights.set('otter-new', marks.new)
  CSS.highlights.set('otter-learning', marks.learning)
  const full = () => marks.new.size + marks.learning.size >= limit

  // Adjacent inline elements can split a phrase. Never join across paragraphs or editors.
  function scan(root: Element) {
    if (!root.isConnected || root.closest(skip) || full()) return
    let text = ''
    const spans: { node: Text; offset: number }[] = []
    function flush() {
      if (text && !full() && /[a-z]/i.test(text)) {
        let i = 0
        for (const { start, end, level } of match(text)) {
          while (spans[i + 1]?.offset <= start) i++
          const first = spans[i]
          while (spans[i + 1]?.offset < end) i++
          marks[level].add(new StaticRange({
            startContainer: first.node, startOffset: start - first.offset,
            endContainer: spans[i].node, endOffset: end - spans[i].offset,
          }))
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
        if (!range.startContainer.isConnected || !range.endContainer.isConnected ||
            changed.some(el => el.contains(range.startContainer))) mark.delete(range)
      }
    }
    for (const el of dirty) scan(el)
    dirty.clear()
  }

  const observer = new MutationObserver(records => {
    for (const { target } of records) {
      const el = target instanceof Element ? target : target.parentElement
      const root = el?.closest(block)
      if (root) dirty.add(root)
    }
    timer ??= window.setTimeout(refresh, 180)
  })
  scan(document.body)
  observer.observe(document.body, {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['hidden', 'aria-hidden', 'contenteditable', 'role'],
  })
  return () => {
    observer.disconnect()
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
  async function reload() {
    const current = ++version
    pending = document.hidden
    if (pending) return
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
    if (message?.type === 'HIGHLIGHTS_CHANGED') void reload()
  })
  document.addEventListener('visibilitychange', () => { if (pending) void reload() })
  window.addEventListener('pageshow', e => { if (e.persisted) void reload() })
  void reload()
}
