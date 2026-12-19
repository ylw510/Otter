import sqlite3InitModule, { type Database, type Sqlite3Static } from '@sqlite.org/sqlite-wasm'
import { afterEach, beforeAll, expect, it } from 'vitest'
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
