import { articleRoot, exclude } from './articleDom'
import { initBilingual, readingMode, setReadingMode } from './bilingual'
import { selectionSource } from './translation'

const blocks = 'article,main,section,header,div,p,li,td,th,h1,h2,h3,h4,h5,h6,blockquote,figure,br'
const limit = 100_000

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
  return { text: parts.join('').trim(), truncated: full(), ...selectionSource(), mode: readingMode() }
}

export type Article = ReturnType<typeof extract>

export function initArticle() {
  if (!/^https?:$/.test(location.protocol) || chrome.extension?.inIncognitoContext) return
  initBilingual()
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !['index','panel'].some(name=> sender.url?.split('#')[0] === chrome.runtime.getURL('src/popup/'+name+'.html'))) return
    if (msg?.type === 'OTTER_BILINGUAL') {
      if (msg.url !== location.href) return reply({ error: '网页已变化，请重新分析' })
      return reply(setReadingMode(msg.mode, msg.translationMode))
    }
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
