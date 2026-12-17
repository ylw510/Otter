import { notifyWordsChanged } from './wordsChanged'
import type { SaveWordRequest } from '../types'
import type { DbCommand, DbResults } from '../db/protocol'

let opening: Promise<void> | undefined

async function ensureOffscreen() {
  const url = chrome.runtime.getURL('src/db/offscreen.html')
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT], documentUrls: [url],
  })
  if (contexts.length) return
  await chrome.offscreen.createDocument({
    url, reasons: [chrome.offscreen.Reason.WORKERS, chrome.offscreen.Reason.BLOBS],
    justification: '在专用线程中读写本机 SQLite 词库，并生成数据库备份文件',
  })
}

export async function database<T extends DbCommand>(command: T): Promise<DbResults[T['type']]> {
  opening ??= ensureOffscreen().finally(() => { opening = undefined })
  await opening
  const response = await chrome.runtime.sendMessage({ target: 'database', command })
  if (!response || response.error) throw new Error(response?.error || '词库暂时不可用，请重试')
  return response.value
}

export async function saveVocabulary(payload: SaveWordRequest) {
  const word = await database({ type: 'SAVE_WORD', payload })
  if (!word?.id) throw new Error('保存词条失败')
  notifyWordsChanged()
  return word
}
