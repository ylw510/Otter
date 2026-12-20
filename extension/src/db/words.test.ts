import sqlite3InitModule, { type Database, type Sqlite3Static } from '@sqlite.org/sqlite-wasm'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { localDay } from '../learning'
import { openWords } from './words'

let sqlite: Sqlite3Static
const connections: Database[] = []
beforeAll(async () => { sqlite = await sqlite3InitModule() })
afterEach(() => { for (const connection of connections.splice(0)) connection.close() })

function setup() {
  const db = new sqlite.oo1.DB(':memory:')
  connections.push(db)
  return { db, words: openWords(sqlite, db) }
}

const input = {
  word: "don't", sentence: "Please don't go.", source_url: 'https://example.org/read',
  source_site: 'example.org', source_title: 'A book',
}

it('stores, edits, clears and reopens words using real SQLite WASM', () => {
  const { db, words } = setup()
  expect(words.info()).toMatchObject({ count: 0, revision: '' })
  const saved = words.create(input)
  const before = words.info().revision
  const updated = words.update({ id: saved.id, translation: '  不要  ' })
  expect(updated).toEqual({ ...saved, translation: '不要' })
  expect(words.info().revision).not.toBe(before)
  expect(openWords(sqlite, db).list()).toEqual([updated])
  words.update({ id: saved.id, translation: '  ' })
  expect(words.list()).toEqual([saved])
  expect(() => words.update({ id: 'missing', translation: 'oops' })).toThrow('不存在')
})

it('exports standard SQLite bytes and merges only new IDs, leaving local edits intact', () => {
  const { words } = setup()
  const first = words.create(input)
  const second = words.create({ ...input, word: 'otter' })
  const backup = words.snapshot()
  expect(backup.bytes).toBe(backup.data.byteLength)
  expect(new TextDecoder().decode(backup.data.slice(0, 16))).toBe('SQLite format 3\0')
  const copy = setup().words
  expect(copy.restore(backup.data, 'merge')).toEqual({ imported: 2, skipped: 0 })
  expect(copy.list()).toEqual(words.list())
  copy.update({ id: first.id, translation: 'edited' })
  const editedRevision = copy.info().revision
  expect(copy.restore(backup.data, 'merge')).toEqual({ imported: 0, skipped: 2 })
  expect(copy.info().revision).toBe(editedRevision)
  const extra = copy.create({ ...input, word: 'another' })
  expect(copy.list()).toContainEqual(extra)
  expect(copy.list()).toContainEqual({ ...first, translation: 'edited' })
  expect(copy.restore(backup.data, 'replace')).toEqual({ imported: 2, skipped: 0 })
  expect(copy.list()).toEqual(words.list())
  expect(copy.list()).toContainEqual(second)
})

it('rejects unrelated databases, extra schema objects and broken files without touching the live database', () => {
  const { words } = setup()
  const saved = words.create(input)
  const snapshot = words.snapshot()
  const other = setup()
  other.db.exec('PRAGMA application_id=0')
  const foreign = other.words.snapshot().data
  const extra = setup()
  extra.db.exec('CREATE VIEW unrelated AS SELECT * FROM words')
  for (const bad of [new Uint8Array([1]), foreign, extra.words.snapshot().data, snapshot.data.slice(0, 512)]) {
    expect(() => words.restore(bad, 'replace')).toThrow()
    expect(words.list()).toEqual([saved])
    expect(words.info().revision).toBe(snapshot.revision)
  }
})

it('rolls back the entire replace if a later row has an unsafe link', () => {
  const { words } = setup()
  const saved = words.create(input)
  const source = setup()
  source.words.create(input)
  const invalid = source.words.create({ ...input, word: 'invalid' })
  source.db.exec("UPDATE words SET source_url='javascript:invalid' WHERE id=?", { bind: [invalid.id] })
  expect(() => words.restore(source.words.snapshot().data, 'replace')).toThrow('来源地址无效')
  expect(words.list()).toEqual([saved])
})

it('keeps the displayed explanation when saving a word and restoring a snapshot', () => {
  const { words } = setup()
  const explanation = '  不要  '
  const saved = words.create({ ...input, explanation })
  const copy = setup().words
  copy.restore(words.snapshot().data, 'merge')
  expect(copy.list()).toEqual([{ ...saved, explanation: '不要' }])
  expect(copy.update({ id: saved.id, translation: '别' })).toMatchObject({ translation: '别', explanation: '不要' })
})

it('fills in a saved card once and preserves manual edits, date and backup revision on repeat', () => {
  const { words } = setup()
  const first = words.create(input)
  words.update({ id: first.id, translation: '我的笔记' })
  const explained = { ...input, explanation: '不要' }
  const updated = words.create(explained)
  expect(updated).toEqual({ ...first, translation: '我的笔记', explanation: '不要' })
  const revision = words.info().revision
  expect(words.create(explained)).toEqual(updated)
  expect(words.create(input)).toEqual(updated)
  expect(words.info().revision).toBe(revision)
  expect(words.list()).toEqual([updated])
  expect(words.create({ ...input, explanation: '别' })).toEqual({ ...updated, explanation: '别' })
  expect(words.info().revision).not.toBe(revision)
})

it('keeps distinct sentences and sources, including after reopening the database', () => {
  const { words, db } = setup()
  const saved = words.create(input)
  words.create({ ...input, sentence: "I don't know." })
  words.create({ ...input, source_url: 'https://example.org/other' })
  const reopened = openWords(sqlite, db)
  expect(reopened.create(input).id).toBe(saved.id)
  expect(reopened.info().count).toBe(3)
})

it('deletes only the selected card and updates the backup revision on success', () => {
  const { db, words } = setup()
  const first = words.create(input)
  const other = words.create({ ...input, sentence: "I don't know." })
  const before = words.info().revision
  expect(words.remove(first.id)).toBe(first.id)
  const after = words.info().revision
  expect(after).not.toBe(before)
  expect(openWords(sqlite, db).list()).toEqual([other])
  expect(() => words.remove(first.id)).toThrow('词条不存在')
  expect(words.info()).toMatchObject({ count: 1, revision: after })
  words.remove(other.id)
  expect(words.list()).toEqual([])
  expect(words.info().revision).not.toBe(after)
  expect(words.create(input).id).not.toBe(first.id)
})

it('upgrades the v1 database in place and accepts its original read-only backups', () => {
  const db = new sqlite.oo1.DB(':memory:')
  connections.push(db)
  db.exec(`
      PRAGMA application_id=0x4f545452;
      PRAGMA user_version=1;
      CREATE TABLE words (
        id TEXT PRIMARY KEY, word TEXT NOT NULL, sentence TEXT, translation TEXT,
        explanation TEXT, source_url TEXT, source_site TEXT, source_title TEXT, created_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX words_created ON words(created_at DESC, id DESC);
      CREATE TABLE meta(revision TEXT NOT NULL) STRICT;
      INSERT INTO meta VALUES ('v1');
      INSERT INTO words(id,word,translation,created_at) VALUES('old','paws','爪子',42);
  `)
  const backup = sqlite.capi.sqlite3_js_db_export(db)
  const upgraded = openWords(sqlite, db)
  expect(db.selectValue('PRAGMA user_version')).toBe(6)
  expect(upgraded.list()).toEqual([{ id: 'old', word: 'paws', translation: '爪子', created_at: 42, mastery: 'new', encounters: 0 }])
  const copy = setup().words
  expect(copy.restore(backup, 'replace')).toEqual({ imported: 1, skipped: 0 })
  expect(copy.list()).toEqual(upgraded.list())
  upgraded.setMastery({ id: 'old', mastery: 'learning' })
  expect(upgraded.restore(backup, 'merge').skipped).toBe(1)
  expect(upgraded.list()[0].mastery).toBe('learning')
})

it('keeps private fields out of highlights and tracks each context separately', () => {
  const { words, db } = setup()
  const a = words.create(input)
  const b = words.create({ ...input, sentence: 'Another example' })
  const revision = words.info().revision
  expect(words.highlights()).toEqual(expect.arrayContaining([a, b].map(({ id }) => ({ id, word: input.word, mastery: 'new' }))))
  expect(words.highlights()).toHaveLength(2)
  words.setMastery({ id: a.id, mastery: 'mastered' })
  expect(words.info().revision).not.toBe(revision)
  expect(words.create(input).mastery).toBe('mastered')
  expect(words.highlights()).toEqual([{ id: b.id, word: input.word, mastery: 'new' }])
  const rated = words.review({ id: b.id, day: localDay(), grade: 3, reps: 0 })
  expect(rated.reviewed_on).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  expect(openWords(sqlite, db).list()).toContainEqual(rated)
  expect(words.highlights()).toEqual([{ id: b.id, word: input.word, mastery: 'learning' }])
  const copy = setup().words
  copy.restore(words.snapshot().data, 'replace')
  expect(copy.list()).toEqual(words.list())
  expect(copy.setMastery({ id: b.id, mastery: 'mastered' }).reviewed_on).toBe(rated.reviewed_on)
  expect(copy.highlights()).toEqual([])
})

it('rejects duplicate ratings and invalid changes without updating the revision', () => {
  const { words } = setup()
  const { id } = words.create(input)
  words.review({ id, day: localDay(), grade: 1, reps: 0 })
  const revision = words.info().revision
  expect(() => words.review({ id, day: localDay(), grade: 4, reps: 0 })).toThrow('已复习')
  expect(() => words.setMastery({ id, mastery: 'invalid' as never })).toThrow('无效')
  expect(() => words.setMastery({ id: 'missing', mastery: 'learning' })).toThrow('不存在')
  expect(words.info().revision).toBe(revision)
  expect(words.list()[0].mastery).toBe('new')
})

it('enforces the daily limit inside SQLite even across separately opened sessions', () => {
  const { words, db } = setup()
  for (let i = 0; i < 10; i++) {
    const { id } = words.create({ ...input, word: 'word' + i })
    words.review({ id, day: localDay(), grade: 4, reps: 0 })
  }
  const { id } = words.create(input)
  expect(() => openWords(sqlite, db).review({ id, day: localDay(), grade: 3, reps: 0 })).toThrow('额度')
  expect(words.setMastery({ id, mastery: 'learning' }).reviewed_on).toBeUndefined()
})

it('rejects a malformed review date without replacing local cards', () => {
  const { words, db } = setup()
  words.create(input)
  db.exec("UPDATE words SET reviewed_on='2026-02-31'")
  const copy = setup().words
  const saved = copy.create(input)
  expect(() => copy.restore(words.snapshot().data, 'replace')).toThrow('复习日期')
  expect(copy.list()).toEqual([saved])
})

it('keeps the due time across local midnight and rejects stale dates after reopening', () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
    const { words, db } = setup()
    const { id } = words.create(input)
    const rating = { id, day: localDay(), grade: 1, reps: 0 } as const
    expect(words.review(rating).reviewed_on).toBe('2026-12-31')
    vi.setSystemTime(new Date(2027, 0, 1))
    const reopened = openWords(sqlite, db)
    expect(() => reopened.review(rating)).toThrow('日期')
    const repeat = { ...rating, reps: 1, day: localDay() }
    expect(() => reopened.review(repeat)).toThrow('尚未到期')
    vi.setSystemTime(new Date(2027, 0, 1, 0, 10))
    expect(reopened.review(repeat).reviewed_on).toBe('2027-01-01')
    expect(reopened.activity()).toHaveLength(2)
  } finally {
    vi.useRealTimers()
  }
})

it.each([2, 3])('upgrades v%i in place and imports old snapshots without losing review data', version => {
  const { db, words } = setup()
  const card = words.create(input)
  words.setMastery({ id: card.id, mastery: 'learning' })
  if (version === 3) words.recordEncounters([card.id])
  db.exec("UPDATE words SET reviewed_on='2026-01-01'")
  const rated = words.list()[0]
  db.exec('DROP TABLE library; DROP TABLE labels; DROP TABLE drills; DROP TABLE focus_flags; DROP TABLE study_days; ALTER TABLE words DROP COLUMN priority; ALTER TABLE words DROP COLUMN practiced_on; ALTER TABLE words DROP COLUMN schedule;')
  if (version === 2) db.exec('ALTER TABLE words DROP COLUMN encounters')
  db.exec('PRAGMA user_version=' + version)
  const backup = sqlite.capi.sqlite3_js_db_export(db)
  const upgraded = openWords(sqlite, db)
  expect(upgraded.list()).toEqual([rated])
  const copy = setup().words
  copy.restore(backup, 'replace')
  expect(copy.list()).toEqual([rated])
  expect(copy.highlightCard(card.id).encounters).toBe(version === 3 ? 1 : 0)
  expect(copy.activity()).toEqual([])
})

it('counts active cards atomically, ignores duplicates and persists counts in backups', () => {
  const { db, words } = setup()
  const a = words.create(input)
  const b = words.create({ ...input, sentence: 'Another example' })
  const revision = words.info().revision
  expect(words.recordEncounters([a.id, b.id, b.id, 'missing'])).toBe(2)
  expect(words.info().revision).not.toBe(revision)
  words.changeHighlight({ id: b.id, action: 'mastered' })
  expect(words.recordEncounters([a.id, b.id])).toBe(1)
  const latest = words.info().revision
  expect(words.recordEncounters([b.id])).toBe(0)
  expect(words.info().revision).toBe(latest)
  expect(openWords(sqlite, db).highlightCard(a.id).encounters).toBe(2)
  const copy = setup().words
  copy.restore(words.snapshot().data, 'replace')
  expect(copy.list()).toContainEqual({ ...b, mastery: 'mastered', encounters: 1 })
  expect(copy.highlightCard(a.id).encounters).toBe(2)
  copy.recordEncounters([a.id])
  copy.restore(words.snapshot().data, 'merge')
  expect(copy.highlightCard(a.id).encounters).toBe(3)
})

it('limits hover actions and returned data to a single active card, without rating a review', () => {
  const { words } = setup()
  const a = words.create({ ...input, explanation: '不要' })
  const b = words.create({ ...input, sentence: 'Second context' })
  words.update({ id: a.id, translation: '别' })
  words.changeHighlight({ id: a.id, action: 'learning' })
  const card = words.highlightCard(a.id)
  expect(card).toMatchObject({ meaning: '别', sentence: input.sentence, mastery: 'learning' })
  expect(card).not.toHaveProperty('source_url')
  expect(card).not.toHaveProperty('source_title')
  expect(() => words.changeHighlight({ id: a.id, action: 'other' as never })).toThrow('无效')
  words.changeHighlight({ id: a.id, action: 'remove' })
  expect(words.list()).toEqual([b])
  words.changeHighlight({ id: b.id, action: 'mastered' })
  expect(() => words.highlightCard(b.id)).toThrow('已掌握')
  expect(() => words.changeHighlight({ id: b.id, action: 'remove' })).toThrow('已掌握')
  expect(words.list()).toEqual([{ ...b, mastery: 'mastered' }])
})

it('counts distinct cards independently and accepts same-day learning steps at the limit', () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(new Date(2026, 3, 5, 12))
    const { words, db } = setup()
    const { id } = words.create(input)
    const other = words.create({ ...input, word: 'go' })
    const day = localDay()
    const settings = { limit: 1, reviewMastered: false }
    const rated = words.review({ id, day, grade: 1, reps: 0 }, settings)
    vi.setSystemTime(rated.schedule!.due)
    const reopened = openWords(sqlite, db)
    expect(reopened.review({ id, day, grade: 3, reps: 1 }, settings).schedule?.reps).toBe(2)
    expect(() => reopened.review({ id: other.id, day, grade: 3, reps: 0 }, settings)).toThrow('额度')
    const response = { id, day, correct: false }
    expect(reopened.practice(response, settings)).toMatchObject({ priority: true, mastery: 'new' })
    expect(() => reopened.practice(response, settings)).toThrow('已完成')
    expect(() => reopened.practice({ ...response, id: other.id }, settings)).toThrow('额度')
    const retry = reopened.review({ id, day, grade: 2, reps: 2 }, settings)
    expect(retry.priority).toBeUndefined()
    expect(retry.schedule?.reps).toBe(3)
    expect(reopened.activity()).toEqual([{ day, ratings: 3, remembered: 2, attempts: 1, correct: 0 }])
  } finally {
    vi.useRealTimers()
  }
})

it('restores activity with its cards, keeps local progress on merge and cascades deletion', () => {
  const { words } = setup()
  const { id } = words.create(input)
  const day = localDay()
  words.practice({ id, day, correct: true })
  const copy = setup().words
  copy.restore(words.snapshot().data, 'merge')
  words.review({ id, day, grade: 4, reps: 0 })
  copy.restore(words.snapshot().data, 'merge')
  expect(copy.activity()).toEqual([{ day, ratings: 0, remembered: 0, attempts: 1, correct: 1 }])
  copy.restore(words.snapshot().data, 'replace')
  expect(copy.activity()).toEqual(words.activity())
  expect(copy.list()).toEqual(words.list())
  copy.remove(id)
  expect(copy.activity()).toEqual([])
})

it('rolls back malformed scheduling and activity data during replace', () => {
  const { words, db } = setup()
  const { id } = words.create(input)
  words.practice({ id, day: localDay(), correct: true })
  const copy = setup().words
  const local = copy.create(input)
  db.exec("UPDATE study_days SET day='2026-02-31'")
  expect(() => copy.restore(words.snapshot().data, 'replace')).toThrow('日期')
  db.exec("UPDATE words SET schedule='{}'")
  expect(() => copy.restore(words.snapshot().data, 'replace')).toThrow('排程')
  expect(copy.list()).toEqual([local])
})

it('rejects stale cloze questions and keeps private scheduling data out of hover replies', () => {
  const { words } = setup()
  const { id } = words.create(input)
  const day = localDay()
  const response = { id, day, correct: true }
  words.review({ id, day, grade: 4, reps: 0 })
  expect(words.highlightCard(id)).not.toHaveProperty('schedule')
  expect(() => words.practice({ ...response, day: '1900-01-01' })).toThrow('日期')
  words.setMastery({ id, mastery: 'mastered' })
  expect(() => words.practice(response)).toThrow('已掌握')
  expect(words.activity()).toEqual([{ day, ratings: 1, remembered: 1, attempts: 0, correct: 0 }])
})

it('preserves v4 mistakes on upgrade and restore, including same-day ratings and cloze', () => {
  const { db, words } = setup()
  const { id } = words.create(input)
  db.exec('DROP TABLE library; DROP TABLE labels; DROP TABLE drills; DROP TABLE focus_flags; PRAGMA user_version=4')
  db.exec('INSERT INTO study_days VALUES(?,?,3,1,0)', { bind: [id, localDay()] })
  const old = sqlite.capi.sqlite3_js_db_export(db)
  const upgraded = openWords(sqlite, db)
  const copy = setup().words
  copy.restore(old, 'replace')
  expect(upgraded.mistakes()).toEqual([{ id, day: localDay(), forgot: 2, spelling: 1, missed: 0, drills: 0 }])
  expect(copy.mistakes()).toEqual(upgraded.mistakes())
  expect(copy.activity()).toEqual(upgraded.activity())
})

it('keeps drills independent, backs up flags, reopens on mistakes and cascades deletion', () => {
  const { words } = setup()
  const { id } = words.create(input)
  const original = words.list()
  words.focus({ id, action: 'dismiss' })
  words.focus({ id, action: 'pass' })
  expect(words.list()[0].focus).toBe('dismissed')
  words.focus({ id, action: 'miss' })
  expect(words.list()).toEqual(original)
  expect(words.activity()).toEqual([])
  words.focus({ id, action: 'dismiss' })
  words.practice({ id, day: localDay(), correct: false })
  expect(words.list()[0].focus).toBeUndefined()
  words.focus({ id, action: 'mark' })
  const copy = setup().words
  copy.restore(words.snapshot().data, 'merge')
  expect(copy.list()[0].focus).toBe('marked')
  expect(copy.mistakes()).toEqual([{ id, day: localDay(), forgot: 0, spelling: 1, missed: 1, drills: 2 }])
  copy.focus({ id, action: 'dismiss' })
  copy.restore(words.snapshot().data, 'merge')
  expect(copy.list()[0].focus).toBe('dismissed')
  copy.review({ id, day: localDay(), grade: 1, reps: 0 })
  expect(copy.list()[0].focus).toBeUndefined()
  copy.remove(id)
  expect(copy.mistakes()).toEqual([])
})

it('migrates v5 and round-trips books, articles and daily progress without losing cards', () => {
  const { db, words } = setup()
  const card = words.create(input)
  db.exec('DROP TABLE labels; DROP TABLE library; PRAGMA user_version=5')
  const old = sqlite.capi.sqlite3_js_db_export(db)
  const data = openWords(sqlite, db)
  data.library({ action: 'labels', id: card.id, labels: { book: 'Speak', tags: ['x','x'] } })
  const story = { url: input.source_url, title: 'Sea', site: 'example.org', text: 'Otters swim.', level: 'A1', total: 2, unfamiliar: 1, truncated: false }
  const id = data.library({ action: 'save', story }).id!
  expect(data.library({ action: 'save', story }).id).toBe(id)
  data.library({ action: 'progress', id, position: 1, progress: 80, seconds: 16 })
  data.library({ action: 'progress', id, position: 0, progress: 5, seconds: 1 })
  const copy = setup().words
  expect(copy.restore(data.snapshot().data, 'merge').articles).toBe(1)
  expect(copy.list()[0]).toMatchObject({ book: 'Speak', tags: ['x'] })
  expect(copy.library({ action: 'open', id }).story).toMatchObject({ text: story.text, progress: 80, position: 0, days: { [localDay()]: 17 } })
  expect(copy.library({ action: 'list' }).list![0]).not.toHaveProperty('text')
  expect(() => copy.library({ action: 'progress', id, position: 0, progress: 101, seconds: 1 })).toThrow()
  copy.restore(old, 'replace')
  expect(copy.library({ action: 'list' }).list).toEqual([])
  expect(copy.list()[0].book).toBeUndefined()
})

it('keeps the original on automatic lookup and updates only the model field after confirmation', () => {
  const { words } = setup()
  const { id } = words.create({ ...input, explanation: '旧解释' })
  words.update({ id, translation: '我的笔记' })
  const rev = words.info().revision
  words.create({ ...input, explanation: '新解释', preserveExisting: true })
  expect(words.info().revision).toBe(rev)
  expect(words.list()[0].explanation).toBe('旧解释')
  words.update({ id, explanation: '新解释' })
  expect(words.list()).toHaveLength(1)
  expect(words.list()[0]).toMatchObject({ id, translation: '我的笔记', explanation: '新解释' })
  expect(words.info().revision).not.toBe(rev)
  expect(() => words.update({ id: 'no-such-card', explanation: 'X' })).toThrow('不存在')
})
