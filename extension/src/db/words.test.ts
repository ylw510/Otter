import sqlite3InitModule, { type Database, type Sqlite3Static } from '@sqlite.org/sqlite-wasm'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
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
  expect(db.selectValue('PRAGMA user_version')).toBe(3)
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
  const rated = words.setMastery({ id: b.id, mastery: 'learning', review: true })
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
  words.setMastery({ id, mastery: 'new', review: true })
  const revision = words.info().revision
  expect(() => words.setMastery({ id, mastery: 'mastered', review: true })).toThrow('已复习')
  expect(() => words.setMastery({ id, mastery: 'invalid' as never })).toThrow('无效')
  expect(() => words.setMastery({ id: 'missing', mastery: 'learning' })).toThrow('不存在')
  expect(words.info().revision).toBe(revision)
  expect(words.list()[0].mastery).toBe('new')
})

it('enforces the daily limit inside SQLite even across separately opened sessions', () => {
  const { words, db } = setup()
  for (let i = 0; i < 10; i++) {
    const { id } = words.create({ ...input, word: 'word' + i })
    words.setMastery({ id, mastery: 'mastered', review: true })
  }
  const { id } = words.create(input)
  expect(() => openWords(sqlite, db).setMastery({ id, mastery: 'learning', review: true })).toThrow('已完成')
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

it('makes an unmastered card eligible again at local midnight after reopening', () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
    const { words, db } = setup()
    const { id } = words.create(input)
    const rating = { id, mastery: 'learning', review: true } as const
    expect(words.setMastery(rating).reviewed_on).toBe('2026-12-31')
    vi.setSystemTime(new Date(2027, 0, 1, 0, 0, 0))
    expect(openWords(sqlite, db).setMastery(rating).reviewed_on).toBe('2027-01-01')
  } finally {
    vi.useRealTimers()
  }
})

it('upgrades v2 in place and imports v2 snapshots without losing review data', () => {
  const { db, words } = setup()
  const card = words.create(input)
  const rated = words.setMastery({ id: card.id, mastery: 'learning', review: true })
  db.exec('ALTER TABLE words DROP COLUMN encounters; PRAGMA user_version=2;')
  const backup = sqlite.capi.sqlite3_js_db_export(db)
  const upgraded = openWords(sqlite, db)
  expect(upgraded.list()).toEqual([rated])
  const copy = setup().words
  copy.restore(backup, 'replace')
  expect(copy.list()).toEqual([rated])
  expect(copy.highlightCard(card.id).encounters).toBe(0)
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
