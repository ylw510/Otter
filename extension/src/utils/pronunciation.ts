type Shard = Record<string, string[]>
const shards = new Map<string, Promise<Shard>>()

async function load(letter: string): Promise<Shard> {
  const response = await fetch(chrome.runtime.getURL(`phonetics/${letter}.bin`))
  if (!response.ok || !response.body) throw new Error('无法读取本机发音词典')
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
}

async function lookup(word: string) {
  const letter = word[0]
  if (!shards.has(letter)) shards.set(letter, load(letter).catch(error => {
    shards.delete(letter)
    throw error
  }))
  const entries = await shards.get(letter)!
  return Object.hasOwn(entries, word) ? entries[word] : undefined
}

export async function pronunciation(text: string) {
  // A selection can include surrounding quotes, brackets or sentence punctuation.
  // Keep apostrophes and hyphens inside words, and never join separate words.
  const term = text.trim().replace(/[‘’]/g, "'")
    .replace(/^[\p{Ps}\p{Pi}"]+|[\p{Pe}\p{Pf}".,!?;:…，。！？；：]+$/gu, '')
    .replace(/^'(.+)'$/s, '$1')
  const words = term.trim().toLowerCase().split(/\s+/)
  if (words.length > 5 || words.some(word => !/^[a-z][a-z'-]*$/.test(word))) return ''
  const matches = await Promise.all(words.map(lookup))
  if (matches.some(item => !item?.length)) return ''
  if (words.length === 1) return matches[0]!.slice(0, 3).map(ipa => `/${ipa}/`).join(' · ')
  return '/' + matches.map(item => item![0]).join(' ') + '/'
}
