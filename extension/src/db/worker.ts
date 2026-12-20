import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { openWords } from './words'
import type { DbCommand } from './protocol'

async function open() {
  const sqlite = await sqlite3InitModule()
  const pool = await sqlite.installOpfsSAHPoolVfs({ preserveOnInitFailure: true })
  return openWords(sqlite, new pool.OpfsSAHPoolDb('/otter.db'))
}

type Request = { id: number; command: DbCommand; data?: Uint8Array }
let ready: ReturnType<typeof open> | undefined
// Each request runs synchronously on one connection once OPFS is ready.
self.onmessage = async ({ data: { id, command, data } }: MessageEvent<Request>) => {
  ready ??= open()
  const db = await ready.catch(() => null)
  if (!db) {
    self.postMessage({ fatal: true })
    return
  }
  try {
    const reply = (value: unknown) => self.postMessage({ id, value })
    switch (command.type) {
      case 'LIBRARY': return reply(db.library(command.payload))
      case 'GET_HIGHLIGHT_CARD': return reply(db.highlightCard(command.id))
      case 'CHANGE_HIGHLIGHT': return reply(db.changeHighlight(command.payload))
      case 'RECORD_ENCOUNTERS': return reply(db.recordEncounters(command.ids))
      case 'GET_HIGHLIGHTS': return reply(db.highlights())
      case 'SET_MASTERY': return reply(db.setMastery(command.payload))
      case 'RATE_REVIEW': return reply(db.review(command.payload, command.settings))
      case 'CHECK_PRACTICE': return reply(db.practice(command.payload, command.settings))
      case 'GET_MISTAKES': return reply(db.mistakes())
      case 'FOCUS_ACTION': return reply(db.focus(command.payload))
      case 'GET_ACTIVITY': return reply(db.activity())
      case 'GET_WORDS': return reply(db.list())
      case 'SAVE_WORD': return reply(db.create(command.payload))
      case 'UPDATE_WORD': return reply(db.update(command.payload))
      case 'DELETE_WORD': return reply(db.remove(command.payload.id))
      case 'INFO': return reply(db.info())
      case 'IMPORT': {
        if (command.mode === 'replace' && db.info().revision !== command.revision) {
          throw new Error('词库内容已变化，请刷新后重新确认替换')
        }
        return reply(db.restore(data!, command.mode))
      }
      case 'EXPORT': {
        const value = db.snapshot()
        self.postMessage({ id, value }, { transfer: [value.data.buffer] })
        return
      }
    }
  } catch (error) {
    const message = error instanceof Error && /[\u4e00-\u9fff]/.test(error.message)
      ? error.message : command.type === 'IMPORT' ? '导入失败，请检查文件是否完整' : '无法读写 SQLite，请检查浏览器存储空间并重试'
    self.postMessage({ id, error: message })
  }
}
