import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as database from './database'
import { defaultCache } from '../config/cache'
import { providerDefaults } from '../config/direct'
import { EXPLANATION_CACHE, STORAGE_KEYS } from '../constants'
import { handleTranslation } from './translation'
import { cachedExplanation, trimExplanationCache } from './explanationCache'

const direct = { ...providerDefaults('deepseek'), apiKey: 'not-a-real-key' }
const config = { autoSaveOnExplain: true, cache: defaultCache, direct, translationMode: 'direct' as const, hoverTranslateEnabled: true }
const payload = { text: 'billows', sentence: 'Thick black smoke billows into the sky.' }
const message = { type: 'EXPLAIN_TEXT' as const, payload }
const answer = { explanation: '翻滚着涌出' }
let store: Record<string, unknown>
const send = vi.fn()
beforeEach(() => {
  store = {}
  vi.stubGlobal('chrome', { storage: { local: {
    get: async () => structuredClone(store),
    set: async data => { Object.assign(store, structuredClone(data)) },
  } } })
  vi.stubGlobal('fetch', send.mockReset().mockImplementation(async () =>
    Response.json({ choices: [{ message: { content: answer.explanation } }] })))
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('reuses an explanation across hover, click and a restarted worker without storing the key or input', async () => {
  expect(await handleTranslation(config, { ...message, hover: true })).toEqual(answer)
  vi.resetModules()
  const worker = await import('./translation')
  expect(await worker.handleTranslation(config, { ...message, payload: {
    ...payload, sentence: '  Thick black smoke  billows into the sky. ',
  } })).toEqual({ ...answer, cached: true })
  expect(await cachedExplanation(direct, payload)).toBe(answer.explanation)
  expect(send).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(store)).not.toContain(direct.apiKey)
  expect(JSON.stringify(store)).not.toContain('billows')
})

it('shares concurrent requests, and preserves independent writes', async () => {
  const other = { ...message, payload: { ...payload, text: 'smoke' } }
  await Promise.all([message, message, other, message].map(m => handleTranslation(config, m)))
  expect(send).toHaveBeenCalledTimes(2)
  expect(store[EXPLANATION_CACHE]).toHaveLength(2)
})

it('separates contexts, case, keys, models and endpoints', async () => {
  await handleTranslation(config, message)
  for (const patch of [{ text: 'Billows' }, { sentence: 'The billows broke on the rocks.' }]) {
    await handleTranslation(config, { ...message, payload: { ...payload, ...patch } })
  }
  for (const patch of [{ apiKey: 'key2' }, { model: 'other' },
    { provider: 'custom' as const, base: 'https://another.example/' }]) {
    await handleTranslation({ ...config, direct: { ...direct, ...patch } }, message)
  }
  expect(send).toHaveBeenCalledTimes(6)
})

it('never caches errors, respects disabled hover and skips persistent cache in private tabs', async () => {
  send.mockResolvedValueOnce(new Response('', { status: 402 }))
  await expect(handleTranslation(config, message)).rejects.toThrow('402')
  expect(store).toEqual({})
  expect(await handleTranslation(config, message)).toEqual(answer)
  await expect(handleTranslation({ ...config, hoverTranslateEnabled: false }, { ...message, hover: true })).rejects.toThrow('已关闭')
  expect(await handleTranslation(config, message, true)).toEqual(answer)
  expect(send).toHaveBeenCalledTimes(3)
})

it('expires old items, respects the size limit, and fetches again after clearing', async () => {
  store[EXPLANATION_CACHE] = Array.from({ length: 200 }, (_, i) => ({ id: String(i), expires: Date.now() + 1000, ...answer }))
  await handleTranslation(config, message)
  expect(store[EXPLANATION_CACHE]).toHaveLength(200)
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 7 * 86400000 + 1)
  await handleTranslation(config, message)
  expect(store[EXPLANATION_CACHE]).toHaveLength(1)
  store = {}
  await handleTranslation(config, message)
  expect(send).toHaveBeenCalledTimes(3)
})

it('uses the configured lifetime and keeps the newest explanations when reducing capacity', async () => {
  const start = Date.now()
  const now = vi.spyOn(Date, 'now').mockReturnValue(start)
  store[STORAGE_KEYS.cache] = { days: 2, limit: 3 }
  await handleTranslation(config, message)
  const other = { ...payload, text: 'sky' }
  await handleTranslation(config, { ...message, payload: other })
  store[STORAGE_KEYS.cache] = { days: 2, limit: 1 }
  await trimExplanationCache()
  expect(store[EXPLANATION_CACHE]).toHaveLength(1)
  expect(await cachedExplanation(direct, payload)).toBeUndefined()
  now.mockReturnValue(start + 2 * 86400000 - 1)
  expect(await cachedExplanation(direct, other)).toBe(answer.explanation)
  now.mockReturnValue(start + 2 * 86400000)
  expect(await cachedExplanation(direct, other)).toBeUndefined()
  await handleTranslation(config, message)
  expect(store[EXPLANATION_CACHE]).toHaveLength(1)
})

it('recalculates existing lifetimes from creation without reviving expired entries', async () => {
  const start = Date.now()
  const day = 86400000
  vi.spyOn(Date, 'now').mockReturnValue(start)
  store[EXPLANATION_CACHE] = [
    { id: 'new', expires: start + 6 * day, ...answer },
    { id: 'old', expires: start + 3 * day, ...answer },
    { id: 'expired', expires: start - 1, ...answer },
  ]
  store[STORAGE_KEYS.cache] = { days: 30, limit: 200 }
  await trimExplanationCache()
  expect(store[EXPLANATION_CACHE]).toMatchObject([
    { id: 'new', expires: start + 29 * day },
    { id: 'old', expires: start + 26 * day },
  ])
  store[STORAGE_KEYS.cache] = { days: 2, limit: 200 }
  await trimExplanationCache()
  expect(store[EXPLANATION_CACHE]).toMatchObject([{ id: 'new', expires: start + day }])
})

it('applies new settings to model responses that are already in flight', async () => {
  await handleTranslation(config, message)
  send.mockImplementationOnce(async () => {
    store[STORAGE_KEYS.cache] = { days: 1, limit: 1 }
    return Response.json({ choices: [{ message: { content: '天空' } }] })
  })
  await handleTranslation(config, { ...message, payload: { ...payload, text: 'sky' } })
  expect(store[EXPLANATION_CACHE]).toMatchObject([{ explanation: '天空' }])
  expect(await cachedExplanation(direct, payload)).toBeUndefined()
})

const source = { source_site: 'X', source_url: 'https://x.com/example', source_title: 'Local title' }
const click = { ...message, source }

it('saves fresh and cached clicks, without leaking the source to the model', async () => {
  const save = vi.spyOn(database, 'saveVocabulary').mockResolvedValue({ id: '1', word: 'billows', created_at: 1 })
  expect(await handleTranslation(config, click)).toEqual({ ...answer, saved: true })
  expect(await handleTranslation(config, click)).toEqual({ ...answer, saved: true, cached: true })
  expect(save).toHaveBeenCalledTimes(2)
  expect(save).toHaveBeenCalledWith({ preserveExisting: true, ...source, word: payload.text, sentence: payload.sentence, ...answer })
  expect(send).toHaveBeenCalledTimes(1)
  expect(send.mock.calls[0][1].body).not.toContain(source.source_url)
  expect(send.mock.calls[0][1].body).not.toContain(source.source_title)
})

it('saves only the click when it shares a model request with a hover', async () => {
  const save = vi.spyOn(database, 'saveVocabulary').mockResolvedValue({ id: '1', word: 'billows', created_at: 1 })
  const [hover, manual] = await Promise.all([
    handleTranslation(config, { ...message, hover: true }), handleTranslation(config, click),
  ])
  expect(send).toHaveBeenCalledTimes(1)
  expect(save).toHaveBeenCalledTimes(1)
  expect(hover).not.toHaveProperty('saved')
  expect(manual).toMatchObject({ saved: true })
})

it('never auto-saves failed, private, opted-out or hover explanations', async () => {
  const save = vi.spyOn(database, 'saveVocabulary')
  send.mockResolvedValueOnce(new Response('', { status: 402 }))
  await expect(handleTranslation(config, click)).rejects.toThrow('402')
  await handleTranslation(config, click, true)
  await handleTranslation({ ...config, autoSaveOnExplain: false }, click)
  await handleTranslation(config, { ...click, hover: true })
  expect(save).not.toHaveBeenCalled()
})

it('keeps the explanation visible when the database fails and retries from cache', async () => {
  vi.spyOn(database, 'saveVocabulary').mockRejectedValueOnce(new Error('database unavailable'))
    .mockResolvedValueOnce({ id: '1', word: 'billows', created_at: 1 })
  expect(await handleTranslation(config, click)).toEqual({ ...answer, saved: false })
  expect(await handleTranslation(config, click)).toEqual({ ...answer, saved: true, cached: true })
  expect(send).toHaveBeenCalledTimes(1)
})

it('separates each on-demand analysis from the saved definition and never saves a topic', async () => {
  const save = vi.spyOn(database, 'saveVocabulary')
  const detail = { ...click, payload: { ...payload, topic: 'lemma' as const } }
  send.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'billows → billow' } }] }))
  expect(await handleTranslation(config, detail)).toEqual({ explanation: 'billows → billow' })
  expect(await cachedExplanation(direct, payload)).toBeUndefined()
  expect(await handleTranslation(config, detail)).toMatchObject({ cached: true })
  expect(save).not.toHaveBeenCalled()
  expect(send).toHaveBeenCalledTimes(1)
  const request = JSON.parse(send.mock.calls[0][1].body)
  expect(JSON.parse(request.messages[1].content)).toEqual(payload)
  expect(request.messages[0].content).toContain('原形')
  await handleTranslation(config, { ...detail, payload: { ...payload, topic: 'family' } })
  await handleTranslation(config, message)
  expect(send).toHaveBeenCalledTimes(3)
  expect(await cachedExplanation(direct, payload)).toBe(answer.explanation)
  expect(save).not.toHaveBeenCalled()
})

it('rejects unknown or hover-triggered analysis and keeps private lookups out of the cache', async () => {
  const topic = { ...message, payload: { ...payload, topic: 'phrase' } }
  await expect(handleTranslation(config, { ...topic, hover: true })).rejects.toThrow('无效')
  await expect(handleTranslation(config, { ...message, payload: { ...payload, topic: 'constructor' } })).rejects.toThrow('无效')
  expect(send).not.toHaveBeenCalled()
  await handleTranslation(config, topic, true)
  expect(store).toEqual({})
})

it('isolates titles, adjacent sentences, domains and strength without saving raw evidence', async () => {
  const smart = { mode: 'smart' as const, title: 'Private title', previous: 'Confidential', site: 'example.org' }
  for (const [context, domain] of [[smart, ''], [{ ...smart, title: 'Another' }, ''],
    [{ ...smart, previous: 'Other previous sentence' }, ''], [smart, '金融'], [smart, '软件开发'],
    [{ ...smart, mode: 'deep' }, '']] as const) {
    const request = { ...message, payload: { ...payload, context, domain } }
    const settings = { ...config, contextMode: context.mode, contextAccepted: true }
    await handleTranslation(settings, request)
    expect(await handleTranslation(settings, request)).toMatchObject({ cached: true })
  }
  expect(send).toHaveBeenCalledTimes(6)
  expect(JSON.stringify(store)).not.toMatch(/Private title|Confidential|example.org/)
})

it('refreshes just one key, previews without saving, and retains a good cache on failure', async () => {
  const save = vi.spyOn(database, 'saveVocabulary')
  await handleTranslation(config, message)
  const refresh = { ...click, payload: { ...payload, refresh: true } }
  send.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: '新版' } }] }))
  expect(await handleTranslation(config, refresh)).toEqual({ explanation: '新版' })
  send.mockResolvedValueOnce(new Response('', { status: 402 }))
  await expect(handleTranslation(config, refresh)).rejects.toThrow('402')
  expect(await handleTranslation(config, message)).toEqual({ explanation: '新版', cached: true })
  expect(save).not.toHaveBeenCalled()
  expect(send).toHaveBeenCalledTimes(3)
})

it('ignores excess context on obsolete requests, unapproved hover and private tabs', async () => {
  const req = { ...message, payload: { ...payload, context: { mode: 'smart', title: 'Private' } } }
  await handleTranslation(config, { ...req, hover: true })
  await handleTranslation({ ...config, contextMode: 'lean' }, req)
  await handleTranslation(config, req, true)
  for (const [, init] of send.mock.calls) expect(init.body).not.toContain('Private')
  await handleTranslation({ ...config, contextAccepted: true }, { ...req, hover: true })
  expect(send.mock.calls.at(-1)?.[1].body).toContain('Private')
})

it('does not let a late initial response overwrite a newer refresh', async () => {
  let release!: (res: Response) => void
  const slow = new Promise<Response>(resolve => { release = resolve })
  send.mockImplementationOnce(() => slow)
  const initial = handleTranslation(config, message)
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))
  expect(await handleTranslation(config, { ...message, payload: { ...payload, refresh: true } })).toEqual(answer)
  release(Response.json({ choices: [{ message: { content: '迟到的旧解释' } }] }))
  expect(await initial).toEqual({ explanation: '迟到的旧解释' })
  expect(await cachedExplanation(direct, payload)).toBe(answer.explanation)
})

it('offers a preview instead of silently replacing an existing explanation', async () => {
  vi.spyOn(database, 'saveVocabulary').mockResolvedValue({ id: '1', word: payload.text,
    created_at: 1, encounters: 0, mastery: 'new', explanation: '已有释义' })
  expect(await handleTranslation(config, click)).toMatchObject({ ...answer, saved: true, needsUpdate: true })
})
