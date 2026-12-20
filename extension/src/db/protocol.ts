import type {
  Activity, FocusAction, MistakeDay, DeleteWordRequest, HighlightAction, HighlightCard, HighlightTerm, PracticeRequest, ReviewRequest,
  SaveWordRequest, SetMasteryRequest, StudySettings, UpdateWordRequest, Word,
} from '../types'

export type DatabaseInfo = { count: number; bytes: number; revision: string }
type Snapshot = DatabaseInfo & { url: string }
export type ImportMode = 'merge' | 'replace'
export type ImportResult = { imported: number; skipped: number; articles?: number }

export type DbCommand =
  | { type: 'LIBRARY'; payload: import('../reader/library').LibraryRequest }
  | { type: 'SAVE_WORD'; payload: SaveWordRequest }
  | { type: 'UPDATE_WORD'; payload: UpdateWordRequest }
  | { type: 'DELETE_WORD'; payload: DeleteWordRequest }
  | { type: 'SET_MASTERY'; payload: SetMasteryRequest }
  | { type: 'GET_HIGHLIGHTS' }
  | { type: 'GET_HIGHLIGHT_CARD'; id: string }
  | { type: 'CHANGE_HIGHLIGHT'; payload: HighlightAction }
  | { type: 'RECORD_ENCOUNTERS'; ids: string[] }
  | { type: 'GET_WORDS' }
  | { type: 'RATE_REVIEW'; payload: ReviewRequest; settings: StudySettings }
  | { type: 'CHECK_PRACTICE'; payload: PracticeRequest; settings: StudySettings }
  | { type: 'GET_ACTIVITY' }
  | { type: 'GET_MISTAKES' }
  | { type: 'FOCUS_ACTION'; payload: FocusAction }
  | { type: 'INFO' }
  | { type: 'EXPORT' }
  | { type: 'IMPORT'; mode: ImportMode; url: string; revision: string }
  | { type: 'RELEASE'; url: string }

export type DbResults = {
  LIBRARY: import('../reader/library').LibraryResult
  SAVE_WORD: Word
  UPDATE_WORD: Word
  DELETE_WORD: string
  GET_WORDS: Word[]
  RATE_REVIEW: Word
  CHECK_PRACTICE: Word
  GET_ACTIVITY: Activity[]
  GET_MISTAKES: MistakeDay[]
  FOCUS_ACTION: boolean
  SET_MASTERY: Word
  GET_HIGHLIGHTS: HighlightTerm[]
  GET_HIGHLIGHT_CARD: HighlightCard
  CHANGE_HIGHLIGHT: boolean
  RECORD_ENCOUNTERS: number
  INFO: DatabaseInfo
  EXPORT: Snapshot
  IMPORT: ImportResult
  RELEASE: null
}
