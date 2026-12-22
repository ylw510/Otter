import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { deleteWord, getWords, saveWord, updateWord } from './storage'

const send = vi.fn()
const input = { word: 'otter', source_site: 'example.org', source_url: 'https://example.org/' }

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('chrome', { runtime: { id: 'test', sendMessage: send.mockReset() } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('saves, edits and lists words without leaving timeout timers running', async () => {
  const word = { ...input, id: 'one', created_at: 1 }
  const edited = { ...word, translation: '水獭' }
  send.mockResolvedValueOnce(word).mockResolvedValueOnce(edited).mockResolvedValueOnce([edited])
  expect(await saveWord(input)).toEqual(word)
  expect(await updateWord(word.id, edited.translation)).toEqual(edited)
  expect(await getWords()).toEqual([edited])
  expect(send.mock.calls.map(([command]) => command)).toEqual([
    { type: 'SAVE_WORD', payload: input },
    { type: 'UPDATE_WORD', payload: { id: word.id, translation: edited.translation } },
    { type: 'GET_WORDS' },
  ])
  expect(vi.getTimerCount()).toBe(0)
})

it('rejects invalid replies and keeps database errors visible', async () => {
  send.mockResolvedValueOnce(undefined).mockResolvedValueOnce({ error: '词条不存在' })
    .mockResolvedValueOnce(null)
  await expect(saveWord(input)).rejects.toThrow('保存词条失败')
  await expect(updateWord('missing', '')).rejects.toThrow('词条不存在')
  await expect(getWords()).rejects.toThrow('读取词库失败')
  expect(vi.getTimerCount()).toBe(0)
})

it('handles extension reloads and unanswered requests', async () => {
  send.mockImplementationOnce(() => { throw new Error('Extension context invalidated.') })
    .mockReturnValueOnce(new Promise(() => {}))
  await expect(saveWord(input)).rejects.toThrow('刷新本页面')
  const pending = expect(getWords()).rejects.toThrow('超时')
  await vi.advanceTimersByTimeAsync(18000)
  await pending
})

it('requires confirmation of the requested ID when deleting a word', async () => {
  send.mockResolvedValueOnce('one').mockResolvedValueOnce('other').mockResolvedValueOnce({ error: '词条不存在' })
  await deleteWord('one')
  expect(send).toHaveBeenCalledWith({ type: 'DELETE_WORD', payload: { id: 'one' } })
  await expect(deleteWord('two')).rejects.toThrow('删除词条失败')
  await expect(deleteWord('missing')).rejects.toThrow('词条不存在')
  expect(vi.getTimerCount()).toBe(0)
})
