import { strengthOf } from '../explainContext'
import { readStudySettings, validLimit } from '../learning'
import { readSpeech } from '../utils/speakText'
import { STORAGE_KEYS as keys } from '../constants'
import { readCacheSettings, validateCacheSettings, type CacheSettings } from './cache'
import type { ContentPreferences, StudySettings } from '../types'
import { providerDefaults, type DirectConfig } from './direct'

export type AppConfig = ContentPreferences & {
  study: StudySettings
  direct: DirectConfig
  cache: CacheSettings
  autoSaveOnExplain: boolean
  highlightEnabled: boolean
  excludedHosts: string[]
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

export function contentPreferences(cfg: AppConfig): ContentPreferences {
  return {
    contextMode: strengthOf(cfg.contextMode), contextAccepted: !!cfg.contextAccepted,
    ...(cfg.theme ? { theme: cfg.theme } : {}),
    ...(cfg.bilingualKey ? { bilingualKey: cfg.bilingualKey } : {}),
    speech: cfg.speech, translationMode: cfg.translationMode, hoverTranslateEnabled: cfg.hoverTranslateEnabled,
  }
}

export async function loadAppConfig(): Promise<AppConfig> {
  const r = await chrome.storage.local.get(Object.values(keys))
  const scope = r[keys.context] as { mode?: string; accepted?: boolean } | undefined
  const excluded = r[keys.excludedHosts]
  const translationMode = r[keys.translationMode] === 'direct' ? 'direct' : 'browser'
  const saved = r[keys.direct] as Partial<DirectConfig> | undefined
  let direct = providerDefaults('openai')
  if (saved?.provider === 'custom' || saved?.provider === 'deepseek' || saved?.provider === 'openai') {
    direct = {
      provider: saved.provider, model: str(saved.model),
      base: str(saved.base), apiKey: str(saved.apiKey),
    }
  }

  return {
    contextMode: strengthOf(scope?.mode),
    contextAccepted: scope?.accepted === true && scope.mode === strengthOf(scope.mode),
    theme: r[keys.theme]==='light'?'light':r[keys.theme]==='dark'?'dark':undefined,
    bilingualKey: /^(?:[AC-Z]|off)$/.test(str(r[keys.bilingualKey])) ? str(r[keys.bilingualKey]) : undefined,
    study: readStudySettings(r[keys.study]),
    speech: readSpeech(r[keys.speech]),
    highlightEnabled: r[keys.highlightEnabled] !== false,
    excludedHosts: Array.isArray(excluded) ? excluded.filter(h => typeof h === 'string') : [],
    autoSaveOnExplain: r[keys.autoSaveOnExplain] !== false,
    cache: readCacheSettings(r[keys.cache]),
    translationMode, direct, hoverTranslateEnabled: r[keys.hoverTranslateEnabled] !== false,
  }
}

export async function saveAppConfig(cfg: AppConfig): Promise<void> {
  if (!validLimit(cfg.study.limit)) throw new Error('每日数量须为 1 到 100 之间的整数')
  validateCacheSettings(cfg.cache)
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
  await chrome.storage.local.set({
    [keys.context]: { mode: strengthOf(cfg.contextMode), accepted: !!cfg.contextAccepted },
    [keys.bilingualKey]: cfg.bilingualKey || 'B',
    [keys.study]: readStudySettings(cfg.study),
    [keys.speech]: readSpeech(cfg.speech),
    [keys.highlightEnabled]: cfg.highlightEnabled,
    [keys.excludedHosts]: cfg.excludedHosts,
    [keys.translationMode]: cfg.translationMode,
    [keys.direct]: cfg.direct,
    [keys.cache]: cfg.cache,
    [keys.autoSaveOnExplain]: cfg.autoSaveOnExplain,
    [keys.hoverTranslateEnabled]: cfg.hoverTranslateEnabled,
  })
}
