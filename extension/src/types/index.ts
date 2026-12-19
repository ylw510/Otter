import type { Topic } from '../analysis'
import type { SpeechSettings } from '../utils/speakText'

export type TranslationMode = 'browser' | 'direct'
export type ContentPreferences = { translationMode: TranslationMode; hoverTranslateEnabled: boolean; speech: SpeechSettings }

export type Mastery = 'new' | 'learning' | 'mastered'
export type SetMasteryRequest = { id: string; mastery: Mastery; review?: boolean }
export type HighlightTerm = { id: string; forms?: string[]; word: string; mastery: Exclude<Mastery, 'mastered'> }

export type HighlightCard = Pick<Word, 'id' | 'word' | 'sentence' | 'source_site' | 'created_at' | 'mastery' | 'encounters'> & {
  meaning: string
}
export type HighlightAction = { id: string; action: 'remove' | Mastery }

export type Word = {
  encounters: number
  mastery: Mastery
  reviewed_on?: string
  id: string
  word: string
  sentence?: string
  explanation?: string
  translation?: string
  source_url?: string
  source_title?: string
  source_site?: string
  created_at: number
}

export type ExplainRequest = {
  topic?: Topic
  text: string
  sentence?: string
}

export type ExplainResponse = {
  cached?: boolean
  saved?: boolean
  explanation: string
}

export type SaveWordRequest = {
  explanation?: string
  word: string
  sentence?: string
  source_url: string
  source_site: string
  source_title?: string
}

export type RewriteResult = {
  style: RewriteStyle
  text: string
}

export type RewriteStyle =
  | 'professional'
  | 'native'
  | 'casual'
  | 'twitter_tech'

export type UpdateWordRequest = {
  id: string
  translation: string
}

export type DeleteWordRequest = { id: string }

type MessageType =
  | 'PRONUNCIATION'
  | 'GET_PREFERENCES'
  | 'SAVE_WORD'
  | 'UPDATE_WORD'
  | 'DELETE_WORD'
  | 'REWRITE_TEXT'
  | 'EXPLAIN_TEXT'
  | 'GET_WORDS'
  | 'GET_HIGHLIGHTS'
  | 'GET_HIGHLIGHT_CARD'
  | 'CHANGE_HIGHLIGHT'
  | 'RECORD_ENCOUNTERS'
  | 'SET_MASTERY'

export type Message<T = unknown> = {
  type: MessageType
  hover?: boolean
  source?: Pick<SaveWordRequest, 'source_url' | 'source_site' | 'source_title'>
  payload: T
}

export type RewriteRequest = {
  text: string
  styles?: RewriteStyle[]
}

export type RewriteResponse = {
  results: RewriteResult[]
}

export const DEFAULT_STYLES: RewriteStyle[] = [
  'professional',
  'native',
  'casual',
  'twitter_tech',
]
