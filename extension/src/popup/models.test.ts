import { afterEach, expect, it, vi } from 'vitest'
import { providerDefaults, validateDirect } from '../config/direct'
import { fetchModels } from './models'

const signal = new AbortController().signal
const key = 'local-test-key'
const custom = { ...providerDefaults('custom'), base: 'https://example.org/api/v1', apiKey: key }

afterEach(() => vi.unstubAllGlobals())

it.each(['openai', 'deepseek'] as const)('offers a usable %s default and alternatives before fetching', provider => {
  const config = providerDefaults(provider)
  expect(config.model).toBeTruthy()
  expect(validateDirect({ ...config, apiKey: key })).toContain('/chat/completions')
})

it.each([
  ['openai', 'https://api.openai.com/v1/models'],
  ['deepseek', 'https://api.deepseek.com/models'],
  ['custom', 'https://example.org/api/v1/models'],
] as const)('requests %s model IDs without requiring a selected model', async (provider, url) => {
  const send = vi.fn().mockResolvedValue(Response.json({ data: [
    { id: 'gpt-5-mini' }, { id: 'gpt-4.1-mini' }, { id: 'gpt-5-mini' }, null, { id: ' ' }, { id: 5 },
    { id: 'gpt-example', output_modalities: ['image'] },
  ] }))
  vi.stubGlobal('fetch', send)
  const config = { ...custom, provider, base: custom.base + '/chat/completions/' }
  expect(await fetchModels(config, signal)).toEqual(['gpt-4.1-mini', 'gpt-5-mini'])
  expect(send).toHaveBeenCalledExactlyOnceWith(url, {
    method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
    headers: { Authorization: 'Bearer ' + key },
  })
})

it('filters non-chat OpenAI entries and keeps arbitrary compatible model IDs for custom endpoints', async () => {
  const ids = ['gpt-4o-mini', 'gpt-realtime', 'gpt-4o-mini-tts', 'text-embedding-3-small', 'gpt-image-1', 'vendor/my-model']
  vi.stubGlobal('fetch', async () => Response.json({ data: ids.map(id => ({ id })) }))
  expect(await fetchModels({ ...custom, provider: 'openai' }, signal)).toEqual(['gpt-4o-mini'])
  expect(await fetchModels(custom, signal)).toContain('vendor/my-model')
})

it('validates the API address and key before sending credentials', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  await expect(fetchModels({ ...custom, base: 'http://example.org' }, signal)).rejects.toThrow('HTTPS')
  await expect(fetchModels({ ...custom, apiKey: '' }, signal)).rejects.toThrow('API Key')
  expect(() => validateDirect(custom)).toThrow('请选择模型')
  expect(send).not.toHaveBeenCalled()
})

it('rejects missing lists and failed requests without exposing the response', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(new Response(key, { status: 403 }))
    .mockResolvedValueOnce(new Response(key, { status: 404 }))
    .mockResolvedValueOnce(new Response(key))
    .mockResolvedValueOnce(Response.json({ data: [] })))
  await expect(fetchModels(custom, signal)).rejects.toThrow(/^无法读取模型列表，请检查 API Key 和权限$/)
  await expect(fetchModels(custom, signal)).rejects.toThrow(/^无法获取模型列表（404）$/)
  await expect(fetchModels(custom, signal)).rejects.toThrow('兼容的模型列表')
  await expect(fetchModels(custom, signal)).rejects.toThrow('没有返回')
})
