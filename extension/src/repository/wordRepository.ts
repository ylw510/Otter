import { otterDb } from '../db/otterDb'
import type { SaveWordRequest, Word } from '../types'

export async function createWord(input: SaveWordRequest): Promise<Word> {
  const word: Word = {
    id: crypto.randomUUID(),
    word: input.word,
    sentence: input.sentence,
    source_url: input.source_url,
    source_title: input.source_title,
    source_site: input.source_site,
    created_at: Date.now(),
  }
  await otterDb.words.put(word)
  return word
}

export async function listWords(): Promise<Word[]> {
  return otterDb.words.orderBy('created_at').reverse().toArray()
}

export async function updateWordTranslation(
  id: string,
  translation: string,
): Promise<Word> {
  const row = await otterDb.words.get(id)
  if (!row) {
    throw new Error('词条不存在')
  }
  const trimmed = translation.trim()
  const updated: Word = {
    ...row,
    translation: trimmed || undefined,
  }
  await otterDb.words.put(updated)
  return updated
}
