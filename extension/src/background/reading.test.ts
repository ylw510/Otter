import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { database } from './database'
import { handleReading } from './reading'
import { notifyWordsChanged } from './wordsChanged'
import { STORAGE_KEYS } from '../constants'

vi.mock('./database', () => ({ database: vi.fn() }))
vi.mock('./wordsChanged', () => ({ notifyWordsChanged: vi.fn() }))

const sender = { tab: { id: 1, incognito: false }, url: 'https://example.org/read' } as chrome.runtime.MessageSender
const config = vi.fn()
const action = { type: 'CHANGE_HIGHLIGHT' as const, payload: { id: 'card', action: 'learning', review: true } }
const count = { type: 'RECORD_ENCOUNTERS' as const, payload: ['a'] }
beforeEach(() => {
  config.mockResolvedValue({})
  vi.stubGlobal('chrome', { storage: { local: { get: config } } })
})
afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('rejects page reads, writes and counts outside eligible tabs', async () => {
  for (const [origin, settings] of [
    [{ ...sender, tab: { incognito: true } }, {}],
    [{ ...sender, tab: undefined }, {}],
    [{ ...sender, url: 'file:///test' }, {}],
    [sender, { [STORAGE_KEYS.highlightEnabled]: false }],
    [sender, { [STORAGE_KEYS.excludedHosts]: ['example.org'] }],
  ] as const) {
    config.mockResolvedValue(settings)
    const source = origin as chrome.runtime.MessageSender
    expect(await handleReading({ type: 'GET_HIGHLIGHTS', payload: null }, source)).toEqual([])
    await expect(handleReading({ type: 'GET_HIGHLIGHT_CARD', payload: 'card' }, source)).rejects.toThrow('未启用')
    await expect(handleReading(action, source)).rejects.toThrow('未启用')
    await expect(handleReading(count, source)).rejects.toThrow('未启用')
  }
  expect(database).not.toHaveBeenCalled()
})

it('discards review flags and refreshes highlights only on card changes', async () => {
  await handleReading(action, sender)
  expect(database).toHaveBeenCalledWith({ type: 'CHANGE_HIGHLIGHT', payload: { id: 'card', action: 'learning' } })
  expect(notifyWordsChanged).toHaveBeenCalledWith()
  vi.mocked(database).mockResolvedValueOnce(1)
  expect(await handleReading(count, sender)).toBe(1)
  expect(notifyWordsChanged).toHaveBeenLastCalledWith(false)
})

it('rejects invalid batches and invalid actions before accessing the database', async () => {
  for (const payload of [[], [null], ['a', ''], Array(201).fill('a')]) {
    await expect(handleReading({ ...count, payload }, sender)).rejects.toThrow('无效')
  }
  await expect(handleReading({ ...action, payload: { id: 'a', action: 'review' } }, sender)).rejects.toThrow('无效')
  expect(database).not.toHaveBeenCalled()
})
