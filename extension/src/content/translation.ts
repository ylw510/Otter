import { setSurfaceTheme } from './surfaceTheme'
import { defaultSpeech } from '../utils/speakText'
import type { ContentPreferences, ExplainRequest, ExplainResponse } from '../types'
import { siteLabel } from '../utils/dom'
import { translateInBrowser } from './browserTranslator'

export const preferences: ContentPreferences = { speech: defaultSpeech, translationMode: 'browser', hoverTranslateEnabled: false }

export function initPreferences(onChange: () => void) {
  const update = (value: ContentPreferences) => {
    if (!value?.translationMode) return
    setSurfaceTheme(value.theme)
    preferences.bilingualKey = value.bilingualKey
    preferences.contextMode = value.contextMode
    preferences.contextAccepted = value.contextAccepted
    preferences.speech = value.speech ?? defaultSpeech
    preferences.translationMode = value.translationMode
    preferences.hoverTranslateEnabled = value.hoverTranslateEnabled
    onChange()
  }
  let changed = false
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type !== 'PREFERENCES_CHANGED') return
    changed = true
    update(message.payload)
  })
  void chrome.runtime.sendMessage({ type: 'GET_PREFERENCES', payload: {} })
    .then(value => {
      if (!changed) update(value)
    })
    .catch(() => { /* extension reloaded */ })
}

export function selectionSource() {
  return { source_url: location.href, source_site: siteLabel(), source_title: document.title || undefined }
}

export async function explain(
  payload: ExplainRequest,
  trigger: 'hover' | ((progress: string) => void),
): Promise<ExplainResponse> {
  const onProgress = trigger === 'hover' ? undefined : trigger
  if (preferences.translationMode === 'browser') {
    return { explanation: await translateInBrowser(payload.text, onProgress) }
  }
  const data: ExplainResponse & { error?: string } = await chrome.runtime.sendMessage({
    type: 'EXPLAIN_TEXT', payload, hover: trigger === 'hover',
    source: trigger === 'hover' ? undefined : selectionSource(),
  })
  if (data?.error) throw new Error(data.error)
  if (!data?.explanation) throw new Error('暂无释义')
  return data
}
