import { APP_SLUG } from './brand'

/** chrome.storage.local keys for AppConfig (avoid collisions). */
export const STORAGE_KEYS = {
  context: 'otter_explain_context',
  theme: 'otter_theme',
  bilingualKey: 'otter_bilingual_key',
  study: `${APP_SLUG}_study`,
  speech: `${APP_SLUG}_speech`,
  highlightEnabled: `${APP_SLUG}_highlightEnabled`,
  excludedHosts: `${APP_SLUG}_excludedHosts`,
  translationMode: `${APP_SLUG}_translationMode`,
  autoSaveOnExplain: `${APP_SLUG}_autoSaveOnExplain`,
  cache: `${APP_SLUG}_cacheSettings`,
  direct: `${APP_SLUG}_direct`,
  /** Hover-to-explain/translate; default true when unset. */
  hoverTranslateEnabled: `${APP_SLUG}_hoverTranslateEnabled`,
} as const

export const EXPLANATION_CACHE = `${APP_SLUG}_explanations`

export const GROUP_CONTEXTS = `${APP_SLUG}_groupContexts`
export const COMPACT_VIEW = `${APP_SLUG}_compactView`
