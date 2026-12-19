import type { HighlightTerm } from '../types'

type Level = HighlightTerm['mastery']
type Branch = { next: Map<string, Branch>; level?: Level }
const tokens = /[\p{Script=Latin}\d_]+(?:['’][\p{Script=Latin}\d_]+)*|\s+|[^\s]/gu

function key(token: string) {
  return /^\s/.test(token) ? ' ' : token.toLowerCase().replaceAll('’', "'")
}

// Match literal tokens, including punctuation, without compiling user text as regex.
export function vocabularyMatcher(terms: HighlightTerm[]) {
  const root: Branch = { next: new Map() }
  for (const { word, mastery } of terms) {
    const text = word.trim()
    if (!/[a-z]/i.test(text)) continue
    let node = root
    for (const [token] of text.matchAll(tokens)) {
      const value = key(token)
      let branch = node.next.get(value)
      if (!branch) {
        branch = { next: new Map() }
        node.next.set(value, branch)
      }
      node = branch
    }
    // A term may have separate cards for different contexts.
    if (node.level !== 'new') node.level = mastery
  }

  return function* match(text: string) {
    // Stop tokenizing as soon as the page reaches the highlight limit.
    const cursor = new RegExp(tokens)
    let first
    while ((first = cursor.exec(text))) {
      let node = root.next.get(key(first[0]))
      if (!node) continue
      const resume = cursor.lastIndex
      let best = node.level ? { level: node.level, end: resume } : undefined
      while (node.next.size) {
        const next = cursor.exec(text)
        if (!next) break
        node = node.next.get(key(next[0]))
        if (!node) break
        if (node.level) best = { level: node.level, end: cursor.lastIndex }
      }
      cursor.lastIndex = best?.end ?? resume
      if (best) yield { start: first.index, ...best }
    }
  }
}
