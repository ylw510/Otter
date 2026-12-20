import { handleReading } from './reading'
import { pronunciation } from '../utils/pronunciation'
import { cachedExplanation, trimExplanationCache } from './explanationCache'
import { handleTranslation } from './translation'
import { contentPreferences, loadAppConfig } from '../config/appConfig'
import { notifyHighlightsChanged, notifyWordsChanged } from './wordsChanged'
import type { FocusAction, PracticeRequest, ReviewRequest, SetMasteryRequest, DeleteWordRequest, Message, SaveWordRequest, UpdateWordRequest } from '../types'
import type { BackupCommand } from '../db/backup'
import { handleBackup, registerBackups } from './backup'
import { database, saveVocabulary } from './database'
import { STORAGE_KEYS } from '../constants'

void chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
registerBackups()

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !Object.values(STORAGE_KEYS).some(key => key in changes)) return
  if (STORAGE_KEYS.highlightEnabled in changes || STORAGE_KEYS.excludedHosts in changes) {
    void notifyHighlightsChanged()
  }
  if (STORAGE_KEYS.cache in changes) void trimExplanationCache()
  const payload = contentPreferences(await loadAppConfig())
  for (const tab of await chrome.tabs.query({})) {
    if (tab.id == null) continue
    void chrome.tabs.sendMessage(tab.id, { type: 'PREFERENCES_CHANGED', payload })
      .catch(() => { /* restricted page or no content script */ })
  }
})

async function handleMessage(message: Message | BackupCommand, sender: chrome.runtime.MessageSender) {
  const extensionPage = ['index', 'panel'].some(name => sender.url?.split('#')[0] === chrome.runtime.getURL('src/popup/' + name + '.html'))
  switch (message.type) {
    case 'LIBRARY': {
      if (!extensionPage) throw new Error('仅允许在扩展内管理阅读库')
      const payload = message.payload as import('../reader/library').LibraryRequest
      const result = await database({ type: 'LIBRARY', payload })
      if (payload.action === 'labels' || payload.action === 'remove' || payload.action === 'save') notifyWordsChanged(false)
      return result
    }
    case 'SNAPSHOT':
      if (!extensionPage) throw new Error('请在备份页操作')
      return database({ type: 'EXPORT' })
    case 'RELEASE_SNAPSHOT':
      if (!extensionPage || typeof message.payload !== 'string') throw new Error('请在备份页操作')
      return database({ type: 'RELEASE', url: message.payload })
    case 'PRONUNCIATION':
      return typeof message.payload === 'string' ? pronunciation(message.payload) : ''
    case 'GET_PREFERENCES':
      return contentPreferences(await loadAppConfig())
    case 'LESSON':
    case 'COACH_SENTENCE':
      if (!extensionPage) throw new Error('仅允许在扩展内提交练习')
      return handleTranslation(await loadAppConfig(), message, sender.tab?.incognito)
    case 'TRANSLATE_PARAGRAPH':
      if (sender.tab?.incognito || (!extensionPage && (!sender.tab || !/^https?:/.test(sender.url ?? '')))) throw new Error('请在普通网页中打开双语阅读')
      return handleTranslation(await loadAppConfig(), message, sender.tab?.incognito)
    case 'REWRITE_TEXT':
    case 'EXPLAIN_TEXT':
      return handleTranslation(await loadAppConfig(), message, sender.tab?.incognito)
    case 'SAVE_WORD': {
      const payload = message.payload as SaveWordRequest
      if (!payload.explanation && !sender.tab?.incognito) {
        const config = await loadAppConfig().catch(() => undefined)
        if (config?.translationMode === 'direct') {
          payload.explanation = await cachedExplanation(config.direct, {
            text: payload.word, sentence: payload.sentence,
          }).catch(() => undefined)
        }
      }
      const saved = await saveVocabulary(payload)
      return extensionPage ? saved : { id: saved.id, word: saved.word }
    }
    case 'UPDATE_WORD': {
      if (!extensionPage) throw new Error('仅允许在扩展内编辑词汇')
      const word = await database({ type: 'UPDATE_WORD', payload: message.payload as UpdateWordRequest })
      notifyWordsChanged()
      return word
    }
    case 'DELETE_WORD': {
      if (!extensionPage) throw new Error('仅允许在扩展内删除词汇')
      const id = await database({ type: 'DELETE_WORD', payload: message.payload as DeleteWordRequest })
      notifyWordsChanged()
      return id
    }
    case 'SET_MASTERY': {
      if (!extensionPage) throw new Error('仅允许在扩展内修改掌握程度')
      const word = await database({ type: 'SET_MASTERY', payload: message.payload as SetMasteryRequest })
      notifyWordsChanged()
      return word
    }
    case 'RATE_REVIEW':
    case 'CHECK_PRACTICE': {
      if (!extensionPage) throw new Error('仅允许在扩展内提交答题记录')
      const { study: settings } = await loadAppConfig()
      const word = message.type === 'RATE_REVIEW'
        ? await database({ type: 'RATE_REVIEW', payload: message.payload as ReviewRequest, settings })
        : await database({ type: 'CHECK_PRACTICE', payload: message.payload as PracticeRequest, settings })
      notifyWordsChanged(message.type === 'RATE_REVIEW' || !(message.payload as PracticeRequest).correct)
      return word
    }
    case 'GET_MISTAKES':
      if (!extensionPage) throw new Error('仅允许在扩展内查看错题记录')
      return database({ type: 'GET_MISTAKES' })
    case 'FOCUS_ACTION': {
      if (!extensionPage) throw new Error('仅允许在扩展内操作错题本')
      const result = await database({ type: 'FOCUS_ACTION', payload: message.payload as FocusAction })
      notifyWordsChanged(false)
      return result
    }
    case 'GET_ACTIVITY':
      if (!extensionPage) throw new Error('仅允许在扩展内查看学习记录')
      return database({ type: 'GET_ACTIVITY' })
    case 'GET_HIGHLIGHTS':
    case 'GET_HIGHLIGHT_CARD':
    case 'CHANGE_HIGHLIGHT':
    case 'RECORD_ENCOUNTERS':
      return handleReading(message, sender)
    case 'GET_WORDS':
      if (!extensionPage) throw new Error('仅允许在扩展内查看词库')
      return database({ type: 'GET_WORDS' })
    case 'SET_AUTO_BACKUP':
    case 'BACKUP_INFO':
    case 'EXPORT_DB':
    case 'IMPORT_DB':
      if (!extensionPage) throw new Error('仅允许在扩展内管理备份')
      return handleBackup(message)
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!message || message.target || message.type === 'WORDS_CHANGED') return false
  void handleMessage(message, sender)
    .then(result => respond(result ?? null))
    .catch(error => respond({ error: error instanceof Error ? error.message : '操作失败' }))
  return true
})

chrome.commands?.onCommand.addListener(async (command, tab) => {
  if (command === 'open-panel' && tab?.windowId != null) {
    await chrome.sidePanel.open({ windowId: tab.windowId })
  }
  if (command === 'open-library') {
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/popup/index.html#library') })
  }
})
