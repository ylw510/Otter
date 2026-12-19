import type { Database, Sqlite3Static, SqlValue } from '@sqlite.org/sqlite-wasm'
import { dailyLimit, isMastery, localDay } from '../learning'
import { wordMeaning } from '../utils/wordMeaning'
import type { HighlightAction, HighlightCard, HighlightTerm, SetMasteryRequest, Word, SaveWordRequest, UpdateWordRequest } from '../types'
import type { DatabaseInfo, ImportMode, ImportResult } from './protocol'

const APP_ID = 0x4f545452 // OTTR
const VERSION = 3
const ORIGINAL_COLUMNS = 'id, word, sentence, translation, explanation, source_url, source_site, source_title, created_at'
const V2_COLUMNS = `${ORIGINAL_COLUMNS}, mastery, reviewed_on`
const COLUMNS = `${V2_COLUMNS}, encounters`
const INSERT = `INSERT INTO words (${COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
const CHANGE = 'UPDATE meta SET revision = lower(hex(randomblob(16)))'

function checkVersion(db: Database) {
  const version = db.selectValue('PRAGMA user_version')
  if (db.selectValue('PRAGMA application_id') !== APP_ID || (version !== 1 && version !== 2 && version !== VERSION)) {
    throw new Error('请选择当前版本的 Otter 数据库文件')
  }
  return version
}

function schema(db: Database) {
  return JSON.stringify(db.selectArrays('SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY name'))
}

function asWord(row: Record<string, SqlValue>): Word {
  // STRICT tables enforce column types. Omit nullable fields in extension messages.
  return Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null)) as Word
}

function bindings(w: Word) {
  if (!w.id || !w.word?.trim() || !Number.isSafeInteger(w.created_at) || w.created_at < 0 ||
      w.created_at > 8640000000000000 || (w.source_url && !/^https?:\/\//i.test(w.source_url))) {
    throw new Error('词条内容、时间或来源地址无效')
  }
  if (!isMastery(w.mastery) || (w.reviewed_on !== undefined &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(w.reviewed_on) || localDay(new Date(w.reviewed_on + 'T12:00:00')) !== w.reviewed_on))) {
    throw new Error('掌握程度或复习日期无效')
  }
  if (!Number.isSafeInteger(w.encounters) || w.encounters < 0) throw new Error('遇见次数无效')
  return [w.id, w.word, w.sentence ?? null, w.translation ?? null, w.explanation ?? null,
    w.source_url ?? null, w.source_site ?? null, w.source_title ?? null, w.created_at, w.mastery, w.reviewed_on ?? null, w.encounters]
}

// Keep the original DDL intact: restore compares sqlite_schema, including SQL text.
const CREATE_V1 = `
      PRAGMA application_id=${APP_ID};
      PRAGMA user_version=1;
      CREATE TABLE words (
        id TEXT PRIMARY KEY, word TEXT NOT NULL, sentence TEXT, translation TEXT,
        explanation TEXT, source_url TEXT, source_site TEXT, source_title TEXT, created_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX words_created ON words(created_at DESC, id DESC);
      CREATE TABLE meta(revision TEXT NOT NULL) STRICT;
      INSERT INTO meta VALUES ('');
    `

const MIGRATE_V2 = `
  ALTER TABLE words ADD COLUMN mastery TEXT NOT NULL DEFAULT 'new' CHECK (mastery IN ('new','learning','mastered'));
  ALTER TABLE words ADD COLUMN reviewed_on TEXT;
  PRAGMA user_version=2;
`

export function openWords(sqlite: Sqlite3Static, db: Database) {
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON; PRAGMA synchronous=FULL;')
  if (db.selectValue('PRAGMA page_count') === 0) {
    db.transaction(() => db.exec(CREATE_V1))
  }
  const version = checkVersion(db)
  if (version < VERSION) {
    db.transaction(() => {
      if (version === 1) db.exec(MIGRATE_V2)
      db.exec(`
        ALTER TABLE words ADD COLUMN encounters INTEGER NOT NULL DEFAULT 0 CHECK (encounters BETWEEN 0 AND 9007199254740991);
        PRAGMA user_version=${VERSION};
      `)
    })
  }

  function originalSchema(version: number) {
    const reference = new sqlite.oo1.DB(':memory:')
    try {
      reference.exec(CREATE_V1)
      if (version === 2) reference.exec(MIGRATE_V2)
      return schema(reference)
    } finally {
      reference.close()
    }
  }

  function info(): DatabaseInfo {
    return {
      count: Number(db.selectValue('SELECT count(*) FROM words')),
      bytes: Number(db.selectValue('PRAGMA page_count')) * Number(db.selectValue('PRAGMA page_size')),
      revision: String(db.selectValue('SELECT revision FROM meta')),
    }
  }

  function restore(data: Uint8Array, mode: ImportMode): ImportResult {
    if (new TextDecoder().decode(data.subarray(0, 16)) !== 'SQLite format 3\0') {
      throw new Error('文件不是 SQLite 数据库')
    }
    // Never open an imported file over the active OPFS database or run its DDL.
    const source = new sqlite.oo1.DB(':memory:')
    const ptr = sqlite.wasm.allocFromTypedArray(data)
    try {
      const { capi } = sqlite
      const rc = capi.sqlite3_deserialize(source, 'main', ptr, data.length, data.length, capi.SQLITE_DESERIALIZE_READONLY)
      if (rc !== capi.SQLITE_OK) throw new Error('无法读取数据库')
      source.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;')
      const version = checkVersion(source)
      const columns = version === 1 ? ORIGINAL_COLUMNS + ", 'new' AS mastery, NULL AS reviewed_on, 0 AS encounters"
        : version === 2 ? V2_COLUMNS + ', 0 AS encounters' : COLUMNS
      if (schema(source) !== (version < VERSION ? originalSchema(version) : schema(db)) || source.selectValue('PRAGMA integrity_check') !== 'ok') {
        throw new Error('数据库结构不符或文件损坏')
      }
      return db.transaction(() => {
        if (mode === 'replace') db.exec('DELETE FROM words')
        const insert = db.prepare(INSERT + ' ON CONFLICT(id) DO NOTHING')
        let imported = 0
        let skipped = 0
        try {
          source.exec({
            sql: `SELECT ${columns} FROM words`,
            rowMode: 'object',
            callback(row) {
              insert.bind(bindings(asWord(row))).step()
              if (db.changes()) imported++
              else skipped++
              insert.reset()
            },
          })
        } finally {
          insert.finalize()
        }
        if (imported || mode === 'replace') db.exec(CHANGE)
        return { imported, skipped }
      })
    } finally {
      source.close()
      sqlite.wasm.dealloc(ptr)
    }
  }

  return {
    info,
    restore,
    list: () => db.selectObjects(`SELECT ${COLUMNS} FROM words ORDER BY created_at DESC, id DESC`).map(asWord),
    highlights: () => db.selectObjects(
      "SELECT id, word, mastery FROM words WHERE mastery != 'mastered' ORDER BY mastery='new' DESC, created_at DESC, id DESC",
    ) as Omit<HighlightTerm, 'forms'>[],
    highlightCard(id: string): HighlightCard {
      const row = db.selectObject(`SELECT ${COLUMNS} FROM words WHERE id=? AND mastery!='mastered'`, [id])
      if (!row) throw new Error('这条收藏已删除或已掌握')
      const card = asWord(row)
      const { word, sentence, source_site, created_at, mastery, encounters } = card
      return { id, word, sentence, source_site, created_at, mastery, encounters, meaning: wordMeaning(card) }
    },
    changeHighlight({ id, action }: HighlightAction) {
      if (action !== 'remove' && !isMastery(action)) throw new Error('无效的词卡操作')
      return db.transaction(() => {
        if (action === 'remove') {
          db.exec("DELETE FROM words WHERE id=? AND mastery!='mastered'", { bind: [id] })
        } else {
          db.exec("UPDATE words SET mastery=? WHERE id=? AND mastery!='mastered'", { bind: [action, id] })
        }
        if (!db.changes()) throw new Error('这条收藏已删除或已掌握')
        db.exec(CHANGE)
        return true
      })
    },
    recordEncounters(ids: string[]) {
      if (!ids.length) return 0
      return db.transaction(() => {
        const params = ids.map(() => '?').join(',')
        db.exec(`UPDATE words SET encounters=encounters+1 WHERE id IN (${params})
          AND mastery!='mastered' AND encounters<9007199254740991`, { bind: ids })
        const count = db.changes()
        if (count) db.exec(CHANGE)
        return count
      })
    },
    setMastery({ id, mastery, review }: SetMasteryRequest) {
      if (!isMastery(mastery)) throw new Error('无效的掌握程度')
      return db.transaction(() => {
        const day = localDay()
        if (review && Number(db.selectValue('SELECT count(*) FROM words WHERE reviewed_on=?', [day])) >= dailyLimit) {
          throw new Error('今日复习已完成')
        }
        const row = review
          ? db.selectObject(`UPDATE words SET mastery=?, reviewed_on=?
              WHERE id=? AND reviewed_on IS NOT ? AND mastery!='mastered' RETURNING ${COLUMNS}`,
            [mastery, day, id, day])
          : db.selectObject(`UPDATE words SET mastery=? WHERE id=? RETURNING ${COLUMNS}`, [mastery, id])
        if (!row) throw new Error(review ? '这张词卡已复习或不再待复习' : '词条不存在')
        db.exec(CHANGE)
        return asWord(row)
      })
    },
    create(input: SaveWordRequest) {
      const word: Word = {
        id: crypto.randomUUID(), mastery: 'new', encounters: 0, created_at: Date.now(), word: input.word.trim(),
        sentence: input.sentence, explanation: input.explanation?.trim() || undefined,
        source_url: /^https?:\/\//i.test(input.source_url) ? input.source_url : undefined,
        source_site: input.source_site, source_title: input.source_title,
      }
      return db.transaction(() => {
        // Manual saves and repeated explanations of the same occurrence share one card.
        const existing = db.selectObject(
          `SELECT ${COLUMNS} FROM words WHERE word=? AND sentence IS ? AND source_url IS ?
           ORDER BY created_at DESC, id DESC LIMIT 1`,
          [word.word, word.sentence ?? null, word.source_url ?? null],
        )
        if (existing) {
          const saved = asWord(existing)
          if (!word.explanation || word.explanation === saved.explanation) return saved
          db.exec('UPDATE words SET explanation=? WHERE id=?', { bind: [word.explanation, saved.id] })
          db.exec(CHANGE)
          return { ...saved, explanation: word.explanation }
        }
        db.exec(INSERT, { bind: bindings(word) })
        db.exec(CHANGE)
        return word
      })
    },
    update({ id, translation }: UpdateWordRequest) {
      return db.transaction(() => {
        const row = db.selectObject(`UPDATE words SET translation=? WHERE id=? RETURNING ${COLUMNS}`,
          [translation.trim() || null, id])
        if (!row) throw new Error('词条不存在')
        db.exec(CHANGE)
        return asWord(row)
      })
    },
    remove(id: string) {
      return db.transaction(() => {
        db.exec('DELETE FROM words WHERE id=?', { bind: [id] })
        if (!db.changes()) throw new Error('词条不存在')
        db.exec(CHANGE)
        return id
      })
    },
    snapshot() {
      return { ...info(), data: sqlite.capi.sqlite3_js_db_export(db) }
    },
  }
}
