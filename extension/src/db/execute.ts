import type { openWords } from './words'
import type { DbCommand } from './protocol'

// Both the Chrome worker and the Android study center use the same command handlers.
export function execute(db: ReturnType<typeof openWords>, command: DbCommand, data?: Uint8Array) {
  switch (command.type) {
    case 'LIBRARY':
      return db.library(command.payload)
    case 'GET_HIGHLIGHT_CARD':
      return db.highlightCard(command.id)
    case 'CHANGE_HIGHLIGHT':
      return db.changeHighlight(command.payload)
    case 'RECORD_ENCOUNTERS':
      return db.recordEncounters(command.ids)
    case 'GET_HIGHLIGHTS':
      return db.highlights()
    case 'SET_MASTERY':
      return db.setMastery(command.payload)
    case 'RATE_REVIEW':
      return db.review(command.payload, command.settings)
    case 'CHECK_PRACTICE':
      return db.practice(command.payload, command.settings)
    case 'GET_MISTAKES':
      return db.mistakes()
    case 'FOCUS_ACTION':
      return db.focus(command.payload)
    case 'GET_ACTIVITY':
      return db.activity()
    case 'GET_WORDS':
      return db.list()
    case 'SAVE_WORD':
      return db.create(command.payload)
    case 'UPDATE_WORD':
      return db.update(command.payload)
    case 'DELETE_WORD':
      return db.remove(command.payload.id)
    case 'INFO':
      return db.info()
    case 'IMPORT': {
      if (command.mode === 'replace' && db.info().revision !== command.revision) {
        throw new Error('词库内容已变化，请刷新后重新确认替换')
      }
      if (!data) throw new Error('未收到词库数据')
      return db.restore(data, command.mode)
    }
    default:
      throw new Error('不支持的词库操作')
  }
}
