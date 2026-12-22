import { afterEach, expect, it, vi } from 'vitest'
import type { AppConfig } from '../config/appConfig'
import { defaultCache } from '../config/cache'
import { providerDefaults } from '../config/direct'
import { handleTranslation } from './translation'

const cfg: AppConfig = {
  cache: defaultCache, study: { limit: 10, reviewMastered: false }, highlightEnabled: true, excludedHosts: [],
  autoSaveOnExplain: true, speech: { lang: 'en-US', rate: 1, auto: false },
  translationMode: 'direct',
  direct: { ...providerDefaults('deepseek'), apiKey: 'model-key' },
  hoverTranslateEnabled: false,
}
const explain = { type: 'EXPLAIN_TEXT' as const, payload: { text: 'drop out', sentence: 'I might drop out.' } }
const rewrite = { type: 'REWRITE_TEXT' as const, payload: { text: '再见', styles: ['native'] } }

function mockChat(content: string) {
  const send = vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content } }] }))
  vi.stubGlobal('fetch', send)
  return send
}

afterEach(() => vi.unstubAllGlobals())

it('sends the context and only the provider key to the provider', async () => {
  const send = mockChat('退学')
  expect(await handleTranslation(cfg, explain)).toEqual({ explanation: '退学' })
  const [url, init] = send.mock.calls[0]
  expect(url).toBe('https://api.deepseek.com/chat/completions')
  expect(init.redirect).toBe('error')
  expect(init.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer model-key' })
  expect(JSON.parse(JSON.parse(init.body).messages[1].content)).toEqual(explain.payload)
})

it('supports custom Chat Completions URLs and validates rewrite output', async () => {
  const direct = { ...cfg.direct, provider: 'custom' as const, base: 'https://example.org/v1/chat/completions/' }
  const send = mockChat('```json\n{"native":"See you."}\n```')
  expect(await handleTranslation({ ...cfg, direct }, rewrite)).toEqual({
    results: [{ style: 'native', text: 'See you.' }],
  })
  expect(send.mock.calls[0][0]).toBe('https://example.org/v1/chat/completions')
  mockChat('{}')
  await expect(handleTranslation(cfg, rewrite)).rejects.toThrow('格式异常')
})

it('rejects insecure remote endpoints or missing keys before fetch', async () => {
  const send = mockChat('')
  for (const base of ['http://example.org', 'https://user:pass@example.org', 'https://example.org/?k=v']) {
    const direct = { ...cfg.direct, provider: 'custom' as const, base }
    await expect(handleTranslation({ ...cfg, direct }, explain)).rejects.toThrow('地址')
  }
  await expect(handleTranslation({ ...cfg, direct: { ...cfg.direct, apiKey: '' } }, explain)).rejects.toThrow('API Key')
  expect(send).not.toHaveBeenCalled()
})

it('never returns a raw provider error body', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ error: 'model-key' }, { status: 401 }))
  await expect(handleTranslation(cfg, explain)).rejects.toThrow(/^模型鉴权失败，请检查 API Key 和模型权限$/)
})

it('keeps browser rewrites offline', async () => {
  const send = vi.fn().mockResolvedValue(Response.json({ explanation: '退学' }))
  vi.stubGlobal('fetch', send)
  await expect(handleTranslation({ ...cfg, translationMode: 'browser' }, rewrite)).rejects.toThrow('模型直连')
  expect(send).not.toHaveBeenCalled()
})

it('rejects a stale hover request after automatic calls are disabled', async () => {
  const send = mockChat('')
  await expect(handleTranslation(cfg, { ...explain, hover: true })).rejects.toThrow('已关闭')
  expect(send).not.toHaveBeenCalled()
})

const openai = { ...cfg, direct: { ...providerDefaults('openai'), apiKey: 'model-key' } }

it.each([
  ['credit_balance_exhausted', '预付余额已用完'],
  ['organization_spend_limit_exceeded', '组织支出上限'],
  ['project_spend_limit_exceeded', '项目支出上限'],
  ['api_key_spend_limit_exceeded', '此密钥的支出上限'],
  ['organization_usage_limit_exceeded', '组织用量上限'],
  ['insufficient_quota', '可用额度不足'],
  [null, '可用额度不足'],
])('identifies OpenAI billing error %s without retrying or exposing the response', async (code, reason) => {
  const send = vi.fn(async () => Response.json({
    error: { code, type: 'insufficient_quota', message: 'secret model-key' },
  }, { status: 429, headers: { 'Retry-After': '30' } }))
  vi.stubGlobal('fetch', send)
  await expect(handleTranslation(openai, explain)).rejects.toThrow(
    new RegExp('^OpenAI API（429）(?!.*(?:model-key|重试)).*' + reason))
  expect(send).toHaveBeenCalledTimes(1)
})

it.each([
  ['rate_limit_exceeded', 'requests', '12', '在 12 秒后重试'],
  ['slow_down', 'rate_limit_error', 'Wed, 01 Jan 2031 00:00:08 GMT', '在 8 秒后重试'],
  [null, 'rate_limit_error', 'invalid', '稍后重试'],
])('handles transient 429 with Retry-After %s %s %s', async (code, type, header, expected) => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2031-01-01T00:00:00Z'))
  try {
    vi.stubGlobal('fetch', async () => Response.json({ error: { code, type } },
      { status: 429, headers: { 'Retry-After': header } }))
    await expect(handleTranslation(openai, rewrite)).rejects.toThrow('请求频率受限，请' + expected)
  } finally {
    vi.restoreAllMocks()
  }
})

it.each(['model-key', '{"error":{"code":"model-key","message":"private text"}}'])(
  'keeps unrecognized 429 responses private and does not claim a specific cause', async body => {
    vi.stubGlobal('fetch', async () => new Response(body, { status: 429 }))
    await expect(handleTranslation(cfg, explain)).rejects.toThrow(
      /^模型服务（429）未说明限制原因，请检查 API 额度或稍后重试$/)
  })

it.each([explain, rewrite])('identifies DeepSeek 402 for $type without fetching the balance or retrying', async message => {
  const send = vi.fn(async () => Response.json({ error: { message: 'secret model-key' } }, { status: 402 }))
  vi.stubGlobal('fetch', send)
  await expect(handleTranslation(cfg, message)).rejects.toThrow(
    /^DeepSeek 报告可用余额不足（402），请在 Otter 设置中查询 API 余额$/)
  expect(send).toHaveBeenCalledTimes(1)
})

it('keeps third-party 402 responses distinct from DeepSeek billing', async () => {
  vi.stubGlobal('fetch', async () => new Response('private message', { status: 402 }))
  const direct = { ...cfg.direct, provider: 'custom' as const, base: 'https://example.org' }
  await expect(handleTranslation({ ...cfg, direct }, explain)).rejects.toThrow(/^模型服务拒绝计费（402）/)
})

it('uses an isolated paragraph request without saving or caching it', async () => {
  const message = { type: 'TRANSLATE_PARAGRAPH' as const, payload: 'They swim together.' }
  const send = mockChat('它们一起游泳。')
  await expect(handleTranslation(cfg, message, true)).rejects.toThrow('无痕')
  await expect(handleTranslation({ ...cfg, translationMode: 'browser' }, message)).rejects.toThrow('翻译方式')
  expect(await handleTranslation(cfg, message)).toEqual({ translation: '它们一起游泳。' })
  expect(send).toHaveBeenCalledTimes(1)
  expect(JSON.parse(JSON.parse(send.mock.calls[0][1].body).messages[1].content)).toEqual({ text: message.payload })
})

it('checks sentence feedback fields, limits and disclosure to the model', async () => {
  const data = { grammar: '时态', usage: '自然', improved: 'We drifted apart.', reason: '过去时', example: 'They drifted apart.', translation: '他们疏远了。' }
  const message = { type: 'COACH_SENTENCE' as const, payload: { text: 'drift apart', sentence: 'We drift apart yesterday.', extra: 'private' } }
  const send = mockChat(JSON.stringify(data))
  await expect(handleTranslation({ ...cfg, translationMode: 'browser' }, message)).rejects.toThrow('模型直连')
  await expect(handleTranslation(cfg, { ...message, payload: { text: 'one', sentence: 'X'.repeat(1001) } })).rejects.toThrow('1000')
  expect(await handleTranslation(cfg, message)).toEqual(data)
  expect(send).toHaveBeenCalledTimes(1)
  expect(JSON.parse(JSON.parse(send.mock.calls[0][1].body).messages[1].content)).toEqual({ text: message.payload.text, sentence: message.payload.sentence })
  mockChat('{"grammar":"OK"}')
  await expect(handleTranslation(cfg, message)).rejects.toThrow('格式')
})
