import { useEffect, useState } from 'react'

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

async function pronunciation(text: string) {
  const words = text.trim().toLowerCase().replaceAll('’', "'").split(/\s+/)
  if (words.length > 5 || words.some(word => !/^[a-z][a-z'-]*$/.test(word))) return ''
  const matches = await Promise.all(words.map(lookup))
  if (matches.some(item => !item?.length)) return ''
  if (words.length === 1) return matches[0]!.slice(0, 3).map(ipa => `/${ipa}/`).join(' · ')
  return '/' + matches.map(item => item![0]).join(' ') + '/'
}

export function Phonetic({ text }: { text: string }) {
  const [value, setValue] = useState('')
  useEffect(() => {
    let cancelled = false
    void pronunciation(text).then(result => {
      if (!cancelled) setValue(result)
    }).catch(() => { /* A missing dictionary must not block vocabulary or speech. */ })
    return () => { cancelled = true }
  }, [text])
  if (!value) return null
  return (
    <p className="mt-0.5 flex items-baseline gap-2 text-otter-muted">
      <span className="text-xs" title="美式发音">美</span>
      <span lang="en-US-fonipa" className="text-sm">{value}</span>
    </p>
  )
}
