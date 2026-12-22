import type { Passage } from '../explainContext'
import { exclude } from './articleDom'

const blocked = exclude + ',[inert],[role="banner"],[role="contentinfo"]'
const paragraph = 'p,li,blockquote,figcaption,td,th,h1,h2,h3,h4,h5,h6,div,article,section,main,body'
const visible = (el: Element) =>
  !el.matches(blocked) && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })

// Work on a single visible text block, keeping the offset in the filtered text.
function readBlock(root: Element, range?: Range) {
  let text = ''
  let offset = -1
  let visits = 0
  function visit(node: Node, depth: number) {
    if (++visits > 1500 || text.length > 32000 || depth > 32) return
    if (node instanceof Text) {
      if (node === range?.startContainer) offset = text.length + range.startOffset
      text += node.data.slice(0, 32000)
    } else if (node instanceof Element && visible(node)) {
      if (node !== root && node.matches(paragraph)) {
        text += '\n'
        return
      }
      if (node.tagName === 'BR') text += '\n'
      for (const child of node.childNodes) {
        visit(child, depth + 1)
        if (visits > 1500 || text.length > 32000) break
      }
    }
  }
  visit(root, 0)
  return { text, offset }
}

export function nearby(range: Range | undefined, selected: string) {
  const node = range?.startContainer
  const el = node instanceof Element ? node : node?.parentElement
  const block = el?.closest(paragraph)
  if (!range || !block || !block.contains(range.endContainer) || el?.closest(blocked)) return
  const { text, offset } = readBlock(block, range)
  if (offset < 0) return
  const start = text.indexOf(selected, offset)
  if (start < 0 || text.slice(offset, start).trim()) return
  const end = start + selected.length
  const sentences = new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)
  const first = sentences.containing(start)
  const last = sentences.containing(end - 1)
  if (!first || !last) return
  let left = first.index
  let right = last.index + last.segment.length
  if (right - left > 5000) {
    left = Math.max(left, start - 150)
    right = Math.min(right, end + 150)
  }
  function sibling(prev: boolean) {
    if (!block || !block.matches('p,li,div,blockquote')) return
    let other = prev ? block.previousElementSibling : block.nextElementSibling
    for (let i = 0; other && i < 5; i++) {
      if (other.matches('p,li,blockquote,div') && visible(other)) {
        if (other.querySelector('article,section,p,li,div,form,[contenteditable]')) return
        const value = readBlock(other).text.trim()
        if (value) return prev ? value.slice(-1200) : value.slice(0, 1200)
      } else if (!other.matches(blocked) && visible(other)) return
      other = prev ? other.previousElementSibling : other.nextElementSibling
    }
  }
  const passage: Passage = {
    before: text.slice(Math.max(0, left - 1200), left),
    after: text.slice(right, right + 1200),
    previousParagraph: sibling(true),
    nextParagraph: sibling(false),
  }
  const raw = text.slice(left, right)
  return { sentence: raw.trim(), offset: start - left - (raw.length - raw.trimStart().length), passage }
}
