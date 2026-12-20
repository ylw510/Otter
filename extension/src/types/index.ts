import type { Card, Grade } from 'ts-fsrs'
import type { Topic } from '../analysis'
import type { SpeechSettings } from '../utils/speakText'

export type TranslationMode = 'browser' | 'direct'
export type ContentPreferences = {
  contextMode?: import('../explainContext').Strength
  contextAccepted?: boolean
  theme?: 'light' | 'dark'; bilingualKey?: string; translationMode: TranslationMode; hoverTranslateEnabled: boolean; speech: SpeechSettings }

export type Mastery = 'new' | 'learning' | 'mastered'
export type SetMasteryRequest = { id: string; mastery: Mastery }
export type Schedule = Omit<Card, 'due' | 'last_review'> & { due: number; last_review: number }
export type StudySettings = { limit: number; reviewMastered: boolean }
export type ReviewRequest = { id: string; day: string; grade: Grade; reps: number }
export type PracticeRequest = { id: string; day: string; correct: boolean }
export type Activity = { day: string; ratings: number; remembered: number; attempts: number; correct: number }
export type HighlightTerm = { id: string; forms?: string[]; word: string; mastery: Exclude<Mastery, 'mastered'> }

export type HighlightCard = Pick<Word, 'id' | 'word' | 'sentence' | 'source_site' | 'created_at' | 'mastery' | 'encounters'> & {
  meaning: string
}
export type HighlightAction = { id: string; action: 'remove' | Mastery }

export type FocusAction = { id: string; action: 'mark' | 'dismiss' | 'reset' | 'miss' | 'pass' }
export type MistakeDay = { id: string; day: string; forgot: number; spelling: number; missed: number; drills: number }
export type SentenceTask = { text: string; sentence: string }
export type Feedback = { grammar: string; usage: string; improved: string; reason: string; example: string; translation: string }

export type Word = {
  book?: string
  tags?: string[]
  focus?: 'marked' | 'dismissed'
  schedule?: Schedule
  practiced_on?: string
  priority?: boolean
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
  context?: import('../explainContext').Evidence
  domain?: string
  refresh?: boolean
  more?: boolean
  topic?: Topic
  text: string
  sentence?: string
}

export type ExplainResponse = {
  needsUpdate?: boolean
  cached?: boolean
  saved?: boolean
  explanation: string
}

export type SaveWordRequest = {
  preserveExisting?: boolean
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

export type UpdateWordRequest = { id: string; translation: string } | { id: string; explanation: string }

export type DeleteWordRequest = { id: string }

type MessageType =
  | 'LIBRARY' | 'LESSON' | 'SNAPSHOT' | 'RELEASE_SNAPSHOT'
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
  | 'RATE_REVIEW'
  | 'CHECK_PRACTICE'
  | 'GET_ACTIVITY'
  | 'GET_MISTAKES'
  | 'FOCUS_ACTION'
  | 'COACH_SENTENCE'
  | 'TRANSLATE_PARAGRAPH'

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
