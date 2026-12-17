import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BACKUP_KEY, DAY, type BackupState } from '../db/backup'
import type { DbCommand } from '../db/protocol'
import { handleBackup, registerBackups } from './backup'

const db = vi.hoisted(() => vi.fn())
vi.mock('./database', () => ({ database: db }))
let stored: BackupState
let revision: string
const download = vi.fn()
const search = vi.fn()
const startup = vi.fn()
const onChange = vi.fn()
const clear = vi.fn()
const create = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  stored = {}
  revision = 'one'
  db.mockImplementation(async (command: DbCommand) => {
    if (command.type === 'EXPORT') return { url: 'blob:test', revision }
    return { revision }
  })
  download.mockResolvedValue(42)
  search.mockResolvedValue([{ state: 'complete' }])
  vi.stubGlobal('chrome', {
    storage: { local: {
      get: async () => ({ [BACKUP_KEY]: structuredClone(stored) }),
      set: async data => { stored = structuredClone(data[BACKUP_KEY]) },
    } },
    downloads: { download, search, onChanged: { addListener: onChange } },
    runtime: { onStartup: { addListener: startup }, onInstalled: { addListener: vi.fn() } },
    alarms: { get: vi.fn(), clear, create, onAlarm: { addListener: vi.fn() } },
  })
  registerBackups()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const enable = () => handleBackup({ type: 'SET_AUTO_BACKUP', enabled: true })
const resume = () => startup.mock.calls[0][0]()

it('only exports changed data at most daily and reuses the seven slots in order', async () => {
  await resume()
  expect(download).not.toHaveBeenCalled()
  revision = ''
  await enable()
  expect(download).not.toHaveBeenCalled()
  expect(create).toHaveBeenCalledWith(expect.any(String), { periodInMinutes: 60 })
  revision = '1'
  await resume()
  revision = '2'
  await resume()
  expect(download).toHaveBeenCalledTimes(1)
  for (let i = 2; i <= 8; i++) {
    revision = String(i)
    vi.setSystemTime(Date.now() + DAY)
    await resume()
  }
  vi.setSystemTime(Date.now() + DAY)
  await resume()
  expect(download.mock.calls.map(([options]) => options.filename.split('/').pop())).toEqual(
    [1, 2, 3, 4, 5, 6, 7, 1].map(i => `otter-${i}.db`))
  expect(download.mock.calls[0][0].filename).toEqual(download.mock.calls[7][0].filename)
  expect(download.mock.calls[0][0].conflictAction).toBe('overwrite')
  await handleBackup({ type: 'SET_AUTO_BACKUP', enabled: false })
  expect(clear).toHaveBeenCalled()
  revision = '9'
  await resume()
  expect(download).toHaveBeenCalledTimes(8)
})

it('reconciles in-progress downloads on restart and keeps the exported revision', async () => {
  search.mockResolvedValue([{ state: 'in_progress' }])
  await enable()
  expect(stored.pending?.id).toBe(42)
  expect(stored.lastAuto).toBeUndefined()
  await resume()
  expect(download).toHaveBeenCalledTimes(1)
  revision = 'two'
  search.mockResolvedValue([{ state: 'complete' }])
  await resume()
  expect(stored.revision).toBe('one')
  expect(stored.pending).toBeUndefined()
  expect(stored.lastAuto).toBe(Date.now())
  expect(db).toHaveBeenCalledWith({ type: 'RELEASE', url: 'blob:test' })
})

it('tracks interruptions, releases the URL and retries without advancing the slot', async () => {
  search.mockResolvedValueOnce([{ state: 'in_progress' }])
  await enable()
  search.mockResolvedValueOnce([{ state: 'interrupted' }])
  onChange.mock.calls[0][0]({ id: 42, state: { current: 'interrupted' } })
  await handleBackup({ type: 'BACKUP_INFO' })
  expect(stored.error).toContain('中断')
  expect(stored.slot).toBeUndefined()
  expect(stored.lastAuto).toBeUndefined()
  expect(db).toHaveBeenCalledWith({ type: 'RELEASE', url: 'blob:test' })
  await resume()
  expect(stored.slot).toBe(1)
  expect(stored.error).toBeUndefined()
})

it('keeps manual downloads separate and reports download failures', async () => {
  download.mockRejectedValueOnce(new Error('blocked'))
  await expect(handleBackup({ type: 'EXPORT_DB' })).rejects.toThrow('无法下载')
  expect(stored.lastExport).toBeUndefined()
  await handleBackup({ type: 'EXPORT_DB' })
  expect(download.mock.calls[1][0]).toMatchObject({
    conflictAction: 'uniquify', filename: expect.stringMatching(/^Otter\/otter-.*\.db$/),
  })
  expect(stored.lastExport).toBe(Date.now())
  expect(stored.lastAuto).toBeUndefined()
})
