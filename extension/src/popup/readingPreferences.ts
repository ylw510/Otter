import { createContext } from 'react'
import type { ContentPreferences } from '../types'
import { defaultSpeech } from '../utils/speakText'

export const defaults: ContentPreferences = {
  speech: defaultSpeech, translationMode: 'browser', hoverTranslateEnabled: false,
}

export const ReadingPreferences = createContext(defaults)
