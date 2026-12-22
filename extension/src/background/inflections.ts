import type { HighlightTerm } from '../types'

let loading: Promise<Map<string, string[]>> | undefined

async function loadIndex() {
  const response = await fetch(chrome.runtime.getURL('phonetics/inflections.gz'))
  if (!response.ok || !response.body) throw new Error('无法读取本机词形表')
  const groups: string[][] = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
  const index = new Map<string, string[]>()
  for (const group of groups) {
    for (const form of group) {
      // The curated irregular groups come first. Do not chain ambiguous groups.
      if (!index.has(form)) index.set(form, group)
    }
  }
  return index
}

export function variants(word: string, index: Map<string, string[]>) {
  const parts = word.trim().toLowerCase().split(/\s+/)
  if (parts.length > 4 || !parts.every(part => /^[a-z]+$/.test(part))) return
  // Inflect the head of a phrasal verb or the final word of a short noun phrase.
  const head = /^(apart|away|back|down|for|in|into|off|on|out|over|through|to|up|with)$/.test(parts[1])
    ? 0 : parts.length - 1
  const original = parts[head]
  return index.get(original)?.filter(form => form !== original).map(form => {
    parts[head] = form
    return parts.join(' ')
  })
}

export function inflectionIndex() {
  return loading ??= loadIndex().catch(error => {
    loading = undefined
    throw error
  })
}

export async function withForms(terms: HighlightTerm[]) {
  if (!terms.length) return terms
  try {
    const index = await inflectionIndex()
    return terms.map(term => ({ ...term, forms: variants(term.word, index) }))
  } catch {
    return terms // Exact matches still work if a dictionary is missing.
  }
}
