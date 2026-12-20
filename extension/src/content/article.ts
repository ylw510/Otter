import { DOM_ID_PREFIX } from '../brand'
import { selectionSource } from './translation'

const exclude = `script,style,noscript,template,pre,code,kbd,textarea,input,select,button,svg,canvas,form,nav,aside,footer,
  [hidden],[aria-hidden="true"],[role="textbox"],[role="navigation"],[role="dialog"],[role="menu"],
  [contenteditable]:not([contenteditable="false"]),[id^="${DOM_ID_PREFIX}-"]`
const blocks = 'article,main,section,header,div,p,li,td,th,h1,h2,h3,h4,h5,h6,blockquote,figure,br'
const limit = 100_000

function articleRoot() {
  const visible = (el: Element) => !el.closest(exclude) && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  const articles = [...document.querySelectorAll('article')].filter(visible)
  if (articles.length === 1) return articles[0]
  return [...document.querySelectorAll('main,[role="main"]')].find(visible) ?? document.body
}

// Build plain text only when the learner opens the reading panel. Preserve
// inline word boundaries, separating paragraphs and excluded subtrees.
function extract() {
  const root = articleRoot()
  const parts: string[] = []
  let size = 0
  let visits = 0
  const full = () => size >= limit || visits >= 30_000
  function split() {
    if (!full() && size && parts.at(-1) !== '\n') {
      parts.push('\n')
      size++
    }
  }
  function walk(el: Element, depth = 0) {
    for (const node of el.childNodes) {
      if (full()) return
      visits++
      if (node instanceof Text) {
        const text = node.data.slice(0, limit - size).replace(/\s+/g, ' ')
        parts.push(text)
        size += text.length
      } else if (node instanceof HTMLElement) {
        if (depth >= 256 || node.matches(exclude) ||
          (!node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && getComputedStyle(node).display !== 'contents')) {
          split()
          continue
        }
        const block = node.matches(blocks)
        if (block) split()
        if (node.tagName !== 'BR') walk(node, depth + 1)
        if (block) split()
      }
    }
  }
  if (!root.closest(exclude)) walk(root)
  return { text: parts.join('').trim(), truncated: full(), ...selectionSource() }
}

export type Article = ReturnType<typeof extract>

export function initArticle() {
  if (!/^https?:$/.test(location.protocol) || chrome.extension?.inIncognitoContext) return
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('src/popup/index.html')) return
    if (msg?.type === 'OTTER_READ_ARTICLE') reply(extract())
    if (msg?.type === 'OTTER_START_READING') {
      if (msg.url !== location.href) return reply(false)
      const root = articleRoot()
      const start = root === document.body ? root.querySelector('h1,p') ?? root : root
      start.scrollIntoView({ behavior: 'smooth', block: 'start' })
      reply(true)
    }
  })
}
