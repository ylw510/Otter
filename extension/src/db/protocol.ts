import type { HighlightTerm, SetMasteryRequest, DeleteWordRequest, SaveWordRequest, UpdateWordRequest, Word } from '../types'

export type DatabaseInfo = { count: number; bytes: number; revision: string }
type Snapshot = DatabaseInfo & { url: string }
export type ImportMode = 'merge' | 'replace'
export type ImportResult = { imported: number; skipped: number }

export type DbCommand =
  | { type: 'SAVE_WORD'; payload: SaveWordRequest }
  | { type: 'UPDATE_WORD'; payload: UpdateWordRequest }
  | { type: 'DELETE_WORD'; payload: DeleteWordRequest }
  | { type: 'SET_MASTERY'; payload: SetMasteryRequest }
  | { type: 'GET_HIGHLIGHTS' }
  | { type: 'GET_WORDS' }
  | { type: 'INFO' }
  | { type: 'EXPORT' }
  | { type: 'IMPORT'; mode: ImportMode; url: string; revision: string }
  | { type: 'RELEASE'; url: string }

export type DbResults = {
  SAVE_WORD: Word
  UPDATE_WORD: Word
  DELETE_WORD: string
  GET_WORDS: Word[]
  SET_MASTERY: Word
  GET_HIGHLIGHTS: HighlightTerm[]
  INFO: DatabaseInfo
  EXPORT: Snapshot
  IMPORT: ImportResult
  RELEASE: null
}
