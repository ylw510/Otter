import type { Database, Sqlite3Static, SqlValue } from '@sqlite.org/sqlite-wasm'
import { defaultStudy, dueAt, isMastery, localDay, validLimit } from '../learning'
import { MIGRATE_V6, importLibrary, manageLibrary } from './library'
import type { LibraryRequest } from '../reader/library'
import { rate, validSchedule } from '../schedule'
import { wordMeaning } from '../utils/wordMeaning'
import type {
  Activity, FocusAction, MistakeDay, HighlightAction, HighlightCard, HighlightTerm, PracticeRequest, ReviewRequest,
  SaveWordRequest, SetMasteryRequest, StudySettings, UpdateWordRequest, Word,
} from '../types'
import type { DatabaseInfo, ImportMode, ImportResult } from './protocol'

const APP_ID = 0x4f545452 // OTTR
const VERSION = 6
const ORIGINAL_COLUMNS = 'id, word, sentence, translation, explanation, source_url, source_site, source_title, created_at'
const V2_COLUMNS = `${ORIGINAL_COLUMNS}, mastery, reviewed_on`
const V3_COLUMNS = `${V2_COLUMNS}, encounters`
const COLUMNS = `${V3_COLUMNS}, schedule, practiced_on, priority`
const INSERT = `INSERT INTO words (${COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
const CHANGE = 'UPDATE meta SET revision = lower(hex(randomblob(16)))'

function checkVersion(db: Database) {
  const version = db.selectValue('PRAGMA user_version')
  if (db.selectValue('PRAGMA application_id') !== APP_ID || (version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== 5 && version !== VERSION)) {
    throw new Error('请选择当前版本的 Otter 数据库文件')
  }
  return version
}

function schema(db: Database) {
  return JSON.stringify(db.selectArrays('SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY name'))
}

function validDay(day: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && localDay(new Date(day + 'T12:00:00')) === day
}

function asWord(row: Record<string, SqlValue>): Word {
  // STRICT tables enforce column types. Omit nullable fields in extension messages.
  const { schedule, priority, ...fields } = row
  const word: Word = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)) as Omit<Word, 'schedule' | 'priority' | 'tags'>
  if (row.tags) word.tags = JSON.parse(String(row.tags))
  if (priority) word.priority = true
  if (schedule != null) {
    try {
      const parsed = JSON.parse(String(schedule))
      if (!validSchedule(parsed)) throw new Error()
      word.schedule = parsed
    } catch {
      throw new Error('复习排程数据无效')
    }
  }
  return word
}

function bindings(w: Word) {
  if (!w.id || !w.word?.trim() || !Number.isSafeInteger(w.created_at) || w.created_at < 0 ||
      w.created_at > 8640000000000000 || (w.source_url && !/^https?:\/\//i.test(w.source_url))) {
    throw new Error('词条内容、时间或来源地址无效')
  }
  if (!isMastery(w.mastery) || (w.reviewed_on !== undefined && !validDay(w.reviewed_on)) ||
      (w.practiced_on !== undefined && !validDay(w.practiced_on))) {
    throw new Error('掌握程度或复习日期无效')
  }
  if (!Number.isSafeInteger(w.encounters) || w.encounters < 0) throw new Error('遇见次数无效')
  return [w.id, w.word, w.sentence ?? null, w.translation ?? null, w.explanation ?? null,
    w.source_url ?? null, w.source_site ?? null, w.source_title ?? null, w.created_at, w.mastery, w.reviewed_on ?? null, w.encounters,
    w.schedule ? JSON.stringify(w.schedule) : null, w.practiced_on ?? null, w.priority ? 1 : 0]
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

const MIGRATE_V3 = `
  ALTER TABLE words ADD COLUMN encounters INTEGER NOT NULL DEFAULT 0 CHECK (encounters BETWEEN 0 AND 9007199254740991);
  PRAGMA user_version=3;
`

const MIGRATE_V4 = `
  ALTER TABLE words ADD COLUMN schedule TEXT;
  ALTER TABLE words ADD COLUMN practiced_on TEXT;
  ALTER TABLE words ADD COLUMN priority INTEGER NOT NULL DEFAULT 0 CHECK (priority IN (0,1));
  CREATE TABLE study_days (
    word_id TEXT NOT NULL REFERENCES words(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    ratings INTEGER NOT NULL DEFAULT 0 CHECK (ratings BETWEEN 0 AND 100000),
    remembered INTEGER NOT NULL DEFAULT 0 CHECK (remembered BETWEEN 0 AND ratings),
    cloze INTEGER CHECK (cloze IN (0,1)),
    PRIMARY KEY (word_id, day)
  ) STRICT;
  PRAGMA user_version=4;
`

const MIGRATE_V5 = `
  CREATE TABLE focus_flags (
    word_id TEXT PRIMARY KEY REFERENCES words(id) ON DELETE CASCADE,
    state TEXT NOT NULL CHECK(state IN ('marked','dismissed'))
  ) STRICT;
  CREATE TABLE drills (
    word_id TEXT NOT NULL REFERENCES words(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    attempts INTEGER NOT NULL CHECK(attempts BETWEEN 1 AND 100000),
    missed INTEGER NOT NULL CHECK(missed BETWEEN 0 AND attempts),
    PRIMARY KEY (word_id, day)
  ) STRICT;
  PRAGMA user_version=5;
`

export function openWords(sqlite: Sqlite3Static, db: Database) {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON; PRAGMA synchronous=FULL;')
  if (db.selectValue('PRAGMA page_count') === 0) {
    db.transaction(() => db.exec(CREATE_V1))
  }
  const version = checkVersion(db)
  if (version < VERSION) {
    db.transaction(() => {
      if (version === 1) db.exec(MIGRATE_V2)
      if (version < 3) db.exec(MIGRATE_V3)
      if (version < 4) db.exec(MIGRATE_V4)
      if (version < 5) db.exec(MIGRATE_V5)
      db.exec(MIGRATE_V6)
    })
  }

  function originalSchema(version: number) {
    const reference = new sqlite.oo1.DB(':memory:')
    try {
      reference.exec(CREATE_V1)
      if (version >= 2) reference.exec(MIGRATE_V2)
      if (version >= 3) reference.exec(MIGRATE_V3)
      if (version >= 4) reference.exec(MIGRATE_V4)
      if (version >= 5) reference.exec(MIGRATE_V5)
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
        : version === 2 ? V2_COLUMNS + ', 0 AS encounters' : version === 3 ? V3_COLUMNS : COLUMNS
      if (schema(source) !== (version < VERSION ? originalSchema(version) : schema(db)) || source.selectValue('PRAGMA integrity_check') !== 'ok') {
        throw new Error('数据库结构不符或文件损坏')
      }
      return db.transaction(() => {
        if (mode === 'replace') db.exec('DELETE FROM words; DELETE FROM library')
        const insert = db.prepare(INSERT + ' ON CONFLICT(id) DO NOTHING')
        const added = new Set<string>()
        let imported = 0
        let skipped = 0
        try {
          source.exec({
            sql: `SELECT ${columns} FROM words`,
            rowMode: 'object',
            callback(row) {
              insert.bind(bindings(asWord(row))).step()
              if (db.changes()) {
                added.add(String(row.id))
                imported++
              } else skipped++
              insert.reset()
            },
          })
        } finally {
          insert.finalize()
        }
        if (version >= 4) {
          if (source.selectValue('PRAGMA foreign_key_check') !== undefined) throw new Error('学习记录缺少对应词卡')
          source.exec({
            sql: 'SELECT word_id, day, ratings, remembered, cloze FROM study_days',
            rowMode: 'array',
            callback(row) {
              if (!validDay(String(row[1]))) throw new Error('学习记录日期无效')
              // Merge preserves local cards and their entire learning history.
              if (added.has(String(row[0]))) db.exec('INSERT INTO study_days VALUES(?,?,?,?,?)', { bind: row })
            },
          })
        }
        if (version >= 5) {
          source.exec({
            sql: 'SELECT word_id, state FROM focus_flags', rowMode: 'array',
            callback(row) {
              if (added.has(String(row[0]))) db.exec('INSERT INTO focus_flags VALUES(?,?)', { bind: row })
            },
          })
          source.exec({
            sql: 'SELECT word_id, day, attempts, missed FROM drills', rowMode: 'array',
            callback(row) {
              if (!validDay(String(row[1]))) throw new Error('专项练习日期无效')
              if (added.has(String(row[0]))) db.exec('INSERT INTO drills VALUES(?,?,?,?)', { bind: row })
            },
          })
        }
        const articles = version >= 6 ? importLibrary(db, source, added) : 0
        if (articles || imported || mode === 'replace') db.exec(CHANGE)
        return { imported, skipped, ...(articles ? { articles } : {}) }
      })
    } finally {
      source.close()
      sqlite.wasm.dealloc(ptr)
    }
  }

  function studyWord(id: string, day: string, column: 'reviewed_on' | 'practiced_on', settings: StudySettings, now: number) {
    if (day !== localDay(new Date(now))) throw new Error('日期已变化，请重新开始')
    const row = db.selectObject(`SELECT ${COLUMNS} FROM words WHERE id=?`, [id])
    if (!row) throw new Error('词条不存在')
    const word = asWord(row)
    if (!validLimit(settings.limit) || (word[column] !== day &&
        Number(db.selectValue(`SELECT count(*) FROM words WHERE ${column}=?`, [day])) >= settings.limit)) {
      throw new Error('今日练习额度已用完')
    }
    return word
  }

  function reopen(id: string) {
    db.exec("DELETE FROM focus_flags WHERE word_id=? AND state='dismissed'", { bind: [id] })
  }

  return {
    info,
    library: (request: LibraryRequest) => manageLibrary(db, request, CHANGE),
    mistakes: () => db.selectObjects(`SELECT word_id AS id, day, sum(forgot) AS forgot,
      sum(spelling) AS spelling, sum(missed) AS missed, sum(drills) AS drills FROM (
        SELECT word_id, day, ratings-remembered AS forgot, coalesce(cloze=0,0) AS spelling, 0 AS missed, 0 AS drills
        FROM study_days WHERE ratings>remembered OR cloze=0
        UNION ALL SELECT word_id, day, 0, 0, missed, attempts FROM drills
      ) GROUP BY word_id, day ORDER BY day DESC`) as MistakeDay[],
    focus({ id, action }: FocusAction) {
      return db.transaction(() => {
        if (!db.selectValue('SELECT 1 FROM words WHERE id=?', [id])) throw new Error('词条不存在')
        if (action === 'dismiss' || action === 'mark') {
          db.exec(`INSERT INTO focus_flags VALUES(?,?) ON CONFLICT(word_id) DO UPDATE SET state=excluded.state`,
            { bind: [id, action === 'mark' ? 'marked' : 'dismissed'] })
        } else if (action === 'reset') {
          db.exec('DELETE FROM focus_flags WHERE word_id=?', { bind: [id] })
        } else if (action === 'miss' || action === 'pass') {
          db.exec(`INSERT INTO drills VALUES(?,?,1,?) ON CONFLICT(word_id,day)
            DO UPDATE SET attempts=attempts+1, missed=missed+excluded.missed`,
            { bind: [id, localDay(), Number(action === 'miss')] })
          if (action === 'miss') reopen(id)
        } else throw new Error('未知的错题本操作')
        db.exec(CHANGE)
        return true
      })
    },
    restore,
    list: () => db.selectObjects(`SELECT ${COLUMNS}, state AS focus, book, tags FROM words LEFT JOIN labels ON words.id=labels.word_id LEFT JOIN focus_flags ON words.id=focus_flags.word_id ORDER BY created_at DESC, id DESC`).map(asWord),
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
          db.exec("UPDATE words SET mastery=?, priority=CASE WHEN ?='mastered' THEN 0 ELSE priority END WHERE id=? AND mastery!='mastered'", { bind: [action, action, id] })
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
    setMastery({ id, mastery }: SetMasteryRequest) {
      if (!isMastery(mastery)) throw new Error('无效的掌握程度')
      return db.transaction(() => {
        const row = db.selectObject(`UPDATE words SET mastery=?, priority=CASE WHEN ?='mastered' THEN 0 ELSE priority END
          WHERE id=? RETURNING ${COLUMNS}`, [mastery, mastery, id])
        if (!row) throw new Error('词条不存在')
        db.exec(CHANGE)
        return asWord(row)
      })
    },
    review({ id, day, grade, reps }: ReviewRequest, settings = defaultStudy) {
      return db.transaction(() => {
        const now = Date.now()
        const word = studyWord(id, day, 'reviewed_on', settings, now)
        if ((word.schedule?.reps ?? 0) !== reps || dueAt(word, settings) > now) {
          throw new Error('这张词卡已复习或尚未到期')
        }
        if (grade === 1) reopen(id)
        const { mastery, schedule } = rate(word, grade, now)
        const row = db.selectObject(`UPDATE words SET mastery=?, reviewed_on=?, schedule=?, priority=0
          WHERE id=? RETURNING ${COLUMNS}`, [mastery, day, JSON.stringify(schedule), id])
        db.exec(`INSERT INTO study_days (word_id,day,ratings,remembered) VALUES(?,?,1,?)
          ON CONFLICT(word_id,day) DO UPDATE SET ratings=ratings+1, remembered=remembered+excluded.remembered`,
          { bind: [id, day, grade === 1 ? 0 : 1] })
        db.exec(CHANGE)
        return asWord(row!)
      })
    },
    practice({ id, day, correct }: PracticeRequest, settings = defaultStudy) {
      return db.transaction(() => {
        const word = studyWord(id, day, 'practiced_on', settings, Date.now())
        if (word.practiced_on === day) throw new Error('今天已完成这道填空')
        if (word.mastery === 'mastered') throw new Error('该词已掌握，请返回词库重新开始')
        if (!word.sentence?.trim() || typeof correct !== 'boolean') throw new Error('无效的填空记录')
        if (!correct) reopen(id)
        const row = db.selectObject(`UPDATE words SET practiced_on=?,
          priority=CASE WHEN ? THEN priority ELSE 1 END, mastery=CASE WHEN ? THEN mastery ELSE 'new' END
          WHERE id=? RETURNING ${COLUMNS}`, [day, Number(correct), Number(correct), id])
        db.exec(`INSERT INTO study_days (word_id,day,cloze) VALUES(?,?,?)
          ON CONFLICT(word_id,day) DO UPDATE SET cloze=excluded.cloze`, { bind: [id, day, Number(correct)] })
        db.exec(CHANGE)
        return asWord(row!)
      })
    },
    activity: () => db.selectObjects(`SELECT day, sum(ratings) AS ratings, sum(remembered) AS remembered,
      count(cloze) AS attempts, coalesce(sum(cloze),0) AS correct FROM study_days GROUP BY day ORDER BY day DESC`) as Activity[],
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
          if (!word.explanation || (input.preserveExisting && saved.explanation) || word.explanation === saved.explanation) return saved
          db.exec('UPDATE words SET explanation=? WHERE id=?', { bind: [word.explanation, saved.id] })
          db.exec(CHANGE)
          return { ...saved, explanation: word.explanation }
        }
        db.exec(INSERT, { bind: bindings(word) })
        db.exec(CHANGE)
        return word
      })
    },
    update(input: UpdateWordRequest) {
      const field = 'translation' in input ? 'translation' : 'explanation'
      const value = ('translation' in input ? input.translation : input.explanation).trim()
      return db.transaction(() => {
        const row = db.selectObject(`UPDATE words SET ${field}=? WHERE id=? RETURNING ${COLUMNS}`,
          [value || null, input.id])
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
