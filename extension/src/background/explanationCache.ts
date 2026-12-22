import { modelInput } from '../explainContext'
import { validateDirect, type DirectConfig } from '../config/direct'
import type { ExplainRequest, ExplainResponse } from '../types'
import { EXPLANATION_CACHE, STORAGE_KEYS } from '../constants'
import { readCacheSettings } from '../config/cache'

const DAY = 86_400_000
type Entry = { id: string; createdAt: number; expires: number; explanation: string }
const pending = new Map<string, Promise<ExplainResponse>>()
let writes = Promise.resolve()

function normalize(text: string) {
  return text.trim().replace(/\s+/g, ' ')
}

async function cacheId(config: DirectConfig, input: ExplainRequest) {
  // Preserve case (US vs us) and sentence context. Never store the raw request or key.
  const identity = JSON.stringify([
    'explain-v3', input.context?.mode ?? 'lean', input.topic ?? 'summary', config.provider, validateDirect(config), config.model.trim(), config.apiKey.trim(),
    Object.entries(modelInput(input)).map(([key, value]) => [key, normalize(value)]),
  ])
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function readCache() {
  // Read settings alongside entries so even a model request already in flight uses the latest limits.
  const data = await chrome.storage.local.get([EXPLANATION_CACHE, STORAGE_KEYS.cache])
  const { days, limit } = readCacheSettings(data[STORAGE_KEYS.cache])
  const stored = data[EXPLANATION_CACHE]
  const entries: Entry[] = []
  const now = Date.now()
  if (Array.isArray(stored)) {
    for (const item of stored) {
      if (!(item?.expires > now) || typeof item.explanation !== 'string') continue
      // Entries written before the settings existed had a fixed seven-day lifetime.
      const createdAt = item.createdAt ?? item.expires - 7 * DAY
      const expires = createdAt + days * DAY
      if (expires > now) entries.push({ id: item.id, explanation: item.explanation, createdAt, expires })
      if (entries.length === limit) break
    }
  }
  return { entries, limit, lifetime: days * DAY }
}

async function lookup(id: string) {
  try {
    const { entries } = await readCache()
    return entries.find(entry => entry.id === id)?.explanation
  } catch {
    return undefined
  }
}

function updateCache(next?: Pick<Entry, 'id' | 'explanation'>) {
  // Serialize settings changes with writes from simultaneous model responses.
  writes = writes.then(async () => {
    const { entries, limit, lifetime } = await readCache()
    if (next) {
      const createdAt = Date.now()
      const previous = entries.filter(entry => entry.id !== next.id)
      const entry = { ...next, createdAt, expires: createdAt + lifetime }
      await chrome.storage.local.set({ [EXPLANATION_CACHE]: [entry, ...previous.slice(0, limit - 1)] })
    } else {
      await chrome.storage.local.set({ [EXPLANATION_CACHE]: entries })
    }
  }).catch(() => { /* A cache failure must not discard a successful model response. */ })
  return writes
}

export function trimExplanationCache() {
  return updateCache()
}

export async function cachedExplanation(config: DirectConfig, input: ExplainRequest) {
  return lookup(await cacheId(config, input))
}

export async function explainOnce(config: DirectConfig, input: ExplainRequest,
  run: () => Promise<ExplainResponse>): Promise<ExplainResponse> {
  const id = await cacheId(config, input)
  const existing = pending.get(id)
  if (existing && !input.refresh) return existing
  const request = Promise.resolve().then(async () => {
    const hit = input.refresh ? undefined : await lookup(id)
    if (hit) return { explanation: hit, cached: true }
    const result = await run()
    if (pending.get(id) === request && result.explanation.trim() && result.explanation.length <= 8000) {
      await updateCache({ id, explanation: result.explanation })
    }
    return result
  }).finally(() => { if (pending.get(id) === request) pending.delete(id) })
  pending.set(id, request)
  return request
}
