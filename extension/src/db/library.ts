import type { Database } from '@sqlite.org/sqlite-wasm'
import { localDay } from '../learning'
import {
  cleanLabels,
  validateStory,
  type LibraryRequest,
  type LibraryResult,
  type Story,
  type StoryInfo,
} from '../reader/library'

export const MIGRATE_V6 = `
  CREATE TABLE library (
    id TEXT PRIMARY KEY, url TEXT UNIQUE NOT NULL, title TEXT NOT NULL, site TEXT NOT NULL,
    text TEXT NOT NULL, level TEXT NOT NULL, total INTEGER NOT NULL, unfamiliar INTEGER NOT NULL,
    truncated INTEGER NOT NULL, saved INTEGER NOT NULL, position INTEGER NOT NULL,
    progress INTEGER NOT NULL, days TEXT NOT NULL
  ) STRICT;
  CREATE TABLE labels (
    word_id TEXT PRIMARY KEY REFERENCES words(id) ON DELETE CASCADE,
    book TEXT NOT NULL, tags TEXT NOT NULL
  ) STRICT;
  PRAGMA user_version=6;
`
const fields = 'id,url,title,site,level,total,unfamiliar,truncated,saved,position,progress,days'

function decode(row: Record<string, unknown>) {
  return { ...row, truncated: !!row.truncated, days: JSON.parse(String(row.days)) } as StoryInfo
}

function insert(db: Database, story: Story) {
  const s = validateStory(story)
  db.exec(`INSERT INTO library (${fields},text) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`, {
    bind: [
      s.id,
      s.url,
      s.title,
      s.site,
      s.level,
      s.total,
      s.unfamiliar,
      Number(s.truncated),
      s.saved,
      s.position,
      s.progress,
      JSON.stringify(s.days),
      s.text,
    ],
  })
  return db.changes()
}

function label(db: Database, id: string, input: { book: string; tags: string[] }) {
  const { book, tags } = cleanLabels(input)
  if (!book && !tags.length) db.exec('DELETE FROM labels WHERE word_id=?', { bind: [id] })
  else db.exec('INSERT OR REPLACE INTO labels VALUES(?,?,?)', { bind: [id, book, JSON.stringify(tags)] })
}

export function importLibrary(db: Database, source: Database, added: Set<string>) {
  let articles = 0
  source.exec({
    sql: 'SELECT * FROM library',
    rowMode: 'object',
    callback(row) {
      articles += insert(db, { ...decode(row), text: String(row.text) })
    },
  })
  source.exec({
    sql: 'SELECT * FROM labels',
    rowMode: 'object',
    callback(row) {
      if (added.has(String(row.word_id)))
        label(db, String(row.word_id), { book: String(row.book), tags: JSON.parse(String(row.tags)) })
    },
  })
  return articles
}

export function manageLibrary(db: Database, request: LibraryRequest, change: string): LibraryResult {
  if (request.action === 'list') {
    return { list: db.selectObjects(`SELECT ${fields} FROM library ORDER BY saved DESC`).map(decode) }
  }
  if (request.action === 'open') {
    const row = db.selectObject('SELECT * FROM library WHERE id=?', [request.id])
    if (!row) throw new Error('文章已移除')
    return { story: { ...decode(row), text: String(row.text) } }
  }
  return db.transaction(() => {
    if (request.action === 'save') {
      const s = request.story
      const existing = db.selectValue('SELECT id FROM library WHERE url=?', [s.url])
      if (existing) return { id: String(existing) }
      const id = crypto.randomUUID()
      insert(db, { ...s, id, saved: Date.now(), position: 0, progress: 0, days: {} })
      db.exec(change)
      return { id }
    }
    const { id } = request
    if (request.action === 'remove') db.exec('DELETE FROM library WHERE id=?', { bind: [id] })
    else if (request.action === 'labels') label(db, id, request.labels)
    else if (request.action === 'progress') {
      const { progress, position, seconds } = request
      const raw = db.selectValue('SELECT days FROM library WHERE id=?', [id])
      if (
        !raw ||
        ![progress, position, seconds].every((n) => Number.isInteger(n) && n >= 0) ||
        progress > 100 ||
        position > 100000 ||
        seconds > 3600
      )
        throw new Error('文章不存在或进度无效')
      const days = JSON.parse(String(raw))
      const day = localDay()
      days[day] = (days[day] ?? 0) + seconds
      db.exec('UPDATE library SET position=?,progress=max(progress,?),days=? WHERE id=?', {
        bind: [position, progress, JSON.stringify(days), id],
      })
    } else throw new Error('无效的操作')
    db.exec(change)
    return { id }
  })
}
