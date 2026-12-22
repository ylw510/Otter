import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { openWords } from '../src/db/words'
import { execute } from '../src/db/execute'
import type { DbCommand, ImportMode } from '../src/db/protocol'
import type { SaveWordRequest } from '../src/types'
import { host, decode, encode } from './host'

// A single owner of the live SQLite connection. Never acknowledge a native
// capture or publish a successful mutation until its snapshot is durable.
export async function openLibrary(notify: () => void) {
  const sqlite = await sqlite3InitModule()
  function connect() {
    const sql = new sqlite.oo1.DB(':memory:')
    try {
      const db = openWords(sqlite, sql)
      const initial = host.load()
      if (initial === null) throw new Error('无法读取本机词库')
      if (initial) db.restore(decode(initial), 'replace')
      return { sql, db }
    } catch (error) {
      sql.close()
      throw error
    }
  }

  let live = connect()
  let failed = false
  function transaction<T>(run: (db: typeof live.db) => T, refresh = true) {
    if (failed) throw new Error('请退出学习中心后重试')
    const revision = live.db.info().revision
    let result: T
    try {
      result = run(live.db)
      if (live.db.info().revision === revision) return result
      const bytes = live.db.snapshot().data
      if (bytes.length > 16 * 1024 * 1024) throw new Error('词库超过 16 MB，请先导出备份并清理不再需要的文章')
      if (!host.commit(encode(bytes))) throw new Error('保存失败，请检查剩余空间或重新打开学习中心')
    } catch (error) {
      // A batch may have already inserted some rows when the next row fails.
      if (live.db.info().revision !== revision) {
        live.sql.close()
        failed = true
        live = connect()
        failed = false
        notify()
      }
      throw error
    }
    if (refresh) notify()
    return result
  }

  function drain() {
    for (;;) {
      const rows: (SaveWordRequest & { token: number })[] = JSON.parse(host.inbox())
      if (!rows.length) return
      transaction((db) => {
        for (const row of rows) db.create(row)
      })
      if (!host.acknowledge(JSON.stringify(rows.map((row) => row.token))))
        throw new Error('未能确认收藏，请重试')
    }
  }
  try {
    drain()
  } catch (error) {
    if (failed) throw error
    alert((error as Error).message + '。未导入的收藏会保留，重新进入学习中心可重试。')
  }
  return {
    drain,
    run: (command: DbCommand) =>
      transaction(
        (db) => execute(db, command),
        command.type !== 'LIBRARY' || command.payload.action === 'labels',
      ),
    snapshot: () => live.db.snapshot(),
    restore: (bytes: Uint8Array, mode: ImportMode) => transaction((db) => db.restore(bytes, mode)),
  }
}

export type Library = Awaited<ReturnType<typeof openLibrary>>
