import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { providerDefaults } from '../config/direct'
import { STORAGE_KEYS } from '../constants'
import { checkDeepSeekBalance } from './deepseekBalance'

const key = 'test-key'
const send = vi.fn()
function config(provider = 'deepseek', mode = 'direct') {
  const direct = { ...providerDefaults('deepseek'), provider, base: 'https://example.org', apiKey: key }
  vi.stubGlobal('chrome', { storage: { local: { get: async () => ({
    [STORAGE_KEYS.direct]: direct, [STORAGE_KEYS.translationMode]: mode,
  }) } } })
}

beforeEach(() => {
  config()
  vi.stubGlobal('fetch', send.mockReset())
})
afterEach(() => vi.unstubAllGlobals())

it.each([true, false])('uses the saved key and respects is_available=%s regardless of displayed balance', async available => {
  send.mockResolvedValue(Response.json({
    is_available: available,
    balance_infos: [
      { currency: 'CNY', total_balance: '10.20' },
      { currency: 'USD', total_balance: '0.001' },
      { currency: 'CNY', total_balance: 'untrusted text' },
    ],
  }))
  expect(await checkDeepSeekBalance(key)).toEqual({ available, amounts: ['10.20 CNY', '0.001 USD'] })
  expect(send).toHaveBeenCalledTimes(1)
  const [url, options] = send.mock.calls[0]
  expect(url).toBe('https://api.deepseek.com/user/balance')
  expect(options).toMatchObject({
    method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
    headers: { Authorization: 'Bearer test-key' },
  })
  expect(options).not.toHaveProperty('body')
})

it('does not send keys from unsaved settings, other providers or browser mode', async () => {
  await expect(checkDeepSeekBalance('another-key')).rejects.toThrow('保存设置')
  for (const [provider, mode] of [['openai', 'direct'], ['custom', 'direct'], ['deepseek', 'browser']]) {
    config(provider, mode)
    await expect(checkDeepSeekBalance(key)).rejects.toThrow('保存设置')
  }
  expect(send).not.toHaveBeenCalled()
})

it('does not leak errors or mistake a failed check for zero credit', async () => {
  send.mockResolvedValueOnce(new Response(key, { status: 401 }))
    .mockResolvedValueOnce(new Response(key, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ is_available: 'false', balance_infos: [] }))
    .mockRejectedValueOnce(new Error(key))
  await expect(checkDeepSeekBalance(key)).rejects.toThrow(/^DeepSeek 未授权查询，请核对已保存的 API Key 和权限$/)
  await expect(checkDeepSeekBalance(key)).rejects.toThrow(/^DeepSeek 余额查询失败（500），请在开放平台核对$/)
  await expect(checkDeepSeekBalance(key)).rejects.toThrow('响应格式异常')
  await expect(checkDeepSeekBalance(key)).rejects.toThrow('无法连接 DeepSeek')
})
