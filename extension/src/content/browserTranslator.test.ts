import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
  vi.useRealTimers()
})

it('prompts for a click on first hover, downloads on click and reuses the session', async () => {
  const translate = vi.fn().mockResolvedValue('  退出  ')
  const api = {
    availability: vi.fn().mockResolvedValue('downloadable'),
    create: vi.fn(async ({ monitor }) => {
      const target = new EventTarget()
      monitor(target)
      target.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded: 0.5 }))
      return { translate }
    }),
  }
  vi.stubGlobal('Translator', api)
  const { translateInBrowser } = await import('./browserTranslator')
  await expect(translateInBrowser('drop')).rejects.toThrow('点击')
  expect(api.create).not.toHaveBeenCalled()
  const progress = vi.fn()
  expect(await translateInBrowser('drop out', progress)).toBe('退出')
  expect(progress).toHaveBeenCalledWith('正在下载语言包 50%')
  expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ sourceLanguage: 'en', targetLanguage: 'zh' }))
  await translateInBrowser('quit')
  expect(api.create).toHaveBeenCalledTimes(1)
  expect(translate).toHaveBeenCalledWith('drop out', expect.objectContaining({ signal: expect.any(AbortSignal) }))
})

it('never sends a browser translation to the worker or a remote fallback', async () => {
  const sendMessage = vi.fn()
  vi.stubGlobal('chrome', { runtime: { sendMessage } })
  vi.stubGlobal('fetch', vi.fn())
  const { explain } = await import('./translation')
  await expect(explain({ text: 'otter' }, 'hover')).rejects.toThrow('不支持')
  vi.stubGlobal('Translator', {
    availability: async () => 'available',
    create: async () => ({ translate: async () => '水獭' }),
  })
  expect(await explain({ text: 'otter' }, 'hover')).toEqual({ explanation: '水獭' })
  expect(sendMessage).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

it('retries after a failed language pack download', async () => {
  const { translateInBrowser } = await import('./browserTranslator')
  const create = vi.fn().mockRejectedValueOnce(new Error('download failed'))
    .mockResolvedValue({ translate: async () => '你好' })
  vi.stubGlobal('Translator', { availability: async () => 'downloadable', create })
  await expect(translateInBrowser('hello', vi.fn())).rejects.toThrow('语言包准备失败')
  expect(await translateInBrowser('hello', vi.fn())).toBe('你好')
})

it('releases the selection controls if the browser never reports availability', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('Translator', { availability: () => new Promise(() => {}), create: vi.fn() })
  const { translateInBrowser } = await import('./browserTranslator')
  const rejected = expect(translateInBrowser('hello', vi.fn())).rejects.toThrow('未响应')
  await vi.advanceTimersByTimeAsync(4000)
  await rejected
})

it('stops the download timeout without destroying the cached translator', async () => {
  vi.useFakeTimers()
  const create = vi.fn(async ({ signal }) => ({
    translate: async () => { signal.throwIfAborted(); return '水獭' },
  }))
  vi.stubGlobal('Translator', { availability: async () => 'available', create })
  const { translateInBrowser } = await import('./browserTranslator')
  await translateInBrowser('otter')
  await vi.advanceTimersByTimeAsync(125000)
  expect(await translateInBrowser('otter')).toBe('水獭')
  expect(create).toHaveBeenCalledTimes(1)
})
