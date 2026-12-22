import { execute } from './execute'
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
    if (command.type === 'EXPORT') {
      const value = db.snapshot()
      self.postMessage({ id, value }, { transfer: [value.data.buffer] })
    } else {
      self.postMessage({ id, value: execute(db, command, data) })
    }
  } catch (error) {
    const message = error instanceof Error && /[\u4e00-\u9fff]/.test(error.message)
      ? error.message : command.type === 'IMPORT' ? '导入失败，请检查文件是否完整' : '无法读写 SQLite，请检查浏览器存储空间并重试'
    self.postMessage({ id, error: message })
  }
}
