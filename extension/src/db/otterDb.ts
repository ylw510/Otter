import Dexie, { type EntityTable } from 'dexie'
import type { Word } from '../types'

export class OtterDatabase extends Dexie {
  words!: EntityTable<Word, 'id'>

  constructor() {
    super('otter')
    // Keep existing words and drop obsolete indexes on upgrade.
    this.version(4).stores({
      words: 'id, created_at, word',
    })
  }
}

export const otterDb = new OtterDatabase()
