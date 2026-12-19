import { isMastery } from '../learning'
import type { HighlightAction, Message } from '../types'
import { loadAppConfig } from '../config/appConfig'
import { database } from './database'
import { withForms } from './inflections'
import { notifyWordsChanged } from './wordsChanged'

function validId(value: unknown): value is string {
  return typeof value === 'string' && !!value
}

export async function handleReading(message: Message, sender: chrome.runtime.MessageSender) {
  const tab = sender.tab
  const url = sender.url
  const cfg = await loadAppConfig()
  if (!tab || tab.incognito || !url || !/^https?:\/\//i.test(url) ||
      !cfg.highlightEnabled || cfg.excludedHosts.includes(new URL(url).hostname)) {
    if (message.type === 'GET_HIGHLIGHTS') return []
    throw new Error('当前网页未启用词库高亮')
  }

  const payload = message.payload
  switch (message.type) {
    case 'GET_HIGHLIGHTS':
      return withForms(await database({ type: 'GET_HIGHLIGHTS' }))
    case 'GET_HIGHLIGHT_CARD':
      if (!validId(payload)) throw new Error('无效的词卡')
      return database({ type: 'GET_HIGHLIGHT_CARD', id: payload })
    case 'CHANGE_HIGHLIGHT': {
      const { id, action } = (payload ?? {}) as HighlightAction
      if (!validId(id) || (action !== 'remove' && !isMastery(action))) throw new Error('无效的词卡操作')
      await database({ type: 'CHANGE_HIGHLIGHT', payload: { id, action } })
      notifyWordsChanged()
      return true
    }
    case 'RECORD_ENCOUNTERS': {
      if (!Array.isArray(payload) || !payload.length || payload.length > 200 ||
          !payload.every(validId)) throw new Error('无效的遇见记录')
      const count = await database({ type: 'RECORD_ENCOUNTERS', ids: payload })
      if (count) notifyWordsChanged(false)
      return count
    }
  }
}
