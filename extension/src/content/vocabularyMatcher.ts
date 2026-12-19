import type { HighlightTerm } from '../types'

type Level = HighlightTerm['mastery']
type Hit = { ids: string[]; level: Level; exact: boolean }
type Branch = { next: Map<string, Branch>; hit?: Hit }
const tokens = /[\p{Script=Latin}\d_]+(?:['’][\p{Script=Latin}\d_]+)*|\s+|[^\s]/gu

function key(token: string) {
  return /^\s/.test(token) ? ' ' : token.toLowerCase().replaceAll('’', "'")
}

// Match literal tokens, including punctuation, without compiling user text as regex.
export function vocabularyMatcher(terms: HighlightTerm[]) {
  const root: Branch = { next: new Map() }
  function add(word: string, id: string, mastery: Level, exact: boolean) {
    const text = word.trim()
    if (!/[a-z]/i.test(text)) return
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
    // An exact saved spelling wins over a generated variant of the same length.
    if (!node.hit || (exact && !node.hit.exact)) node.hit = { ids: [], level: mastery, exact }
    if (node.hit.exact !== exact) return
    node.hit.ids.push(id)
    if (mastery === 'new') node.hit.level = mastery
  }
  for (const { word, id, mastery, forms } of terms) {
    add(word, id, mastery, true)
    for (const form of forms ?? []) add(form, id, mastery, false)
  }

  return function* match(text: string) {
    // Stop tokenizing as soon as the page reaches the highlight limit.
    const cursor = new RegExp(tokens)
    let first
    while ((first = cursor.exec(text))) {
      let node = root.next.get(key(first[0]))
      if (!node) continue
      const resume = cursor.lastIndex
      let best = node.hit ? { ...node.hit, end: resume } : undefined
      while (node.next.size) {
        const next = cursor.exec(text)
        if (!next) break
        node = node.next.get(key(next[0]))
        if (!node) break
        if (node.hit) best = { ...node.hit, end: cursor.lastIndex }
      }
      cursor.lastIndex = best?.end ?? resume
      if (best) yield { start: first.index, ...best }
    }
  }
}
