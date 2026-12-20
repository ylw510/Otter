import { afterEach, expect, it, vi } from 'vitest'
import { STORAGE_KEYS } from '../constants'
import { contentPreferences, loadAppConfig, saveAppConfig } from './appConfig'

function storage(initial: Record<string, unknown> = {}) {
  const local = {
    get: async () => initial,
    setAccessLevel: vi.fn(),
    set: vi.fn(async (items) => Object.assign(initial, items)),
  }
  vi.stubGlobal('chrome', { storage: { local } })
  return local
}

afterEach(() => vi.unstubAllGlobals())

it('defaults to on-device translation with hover enabled', async () => {
  storage()
  expect(contentPreferences(await loadAppConfig())).toEqual({
    contextMode: 'smart', contextAccepted: false, translationMode: 'browser', hoverTranslateEnabled: true, speech: { lang: 'en-US', rate: 1, auto: false },
  })
})

it('restricts local storage before saving keys and exposes only reading preferences to tabs', async () => {
  const local = storage()
  const cfg = await loadAppConfig()
  cfg.direct.apiKey = 'model-secret'
  cfg.translationMode = 'direct'
  cfg.speech = { lang: 'en-GB', rate: 1.2, auto: true }
  cfg.hoverTranslateEnabled = false
  await saveAppConfig(cfg)
  expect(local.setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' })
  expect(local.setAccessLevel).toHaveBeenCalledBefore(local.set)
  expect(await loadAppConfig()).toEqual(cfg)
  expect(contentPreferences(cfg)).toEqual({ contextMode: 'smart', contextAccepted: false, speech: cfg.speech, translationMode: 'direct', hoverTranslateEnabled: false })
})

it('persists cache settings locally without exposing them to tabs', async () => {
  storage()
  const cfg = await loadAppConfig()
  expect(cfg.cache).toEqual({ days: 7, limit: 200 })
  cfg.cache = { days: 365, limit: 2000 }
  await saveAppConfig(cfg)
  expect((await loadAppConfig()).cache).toEqual(cfg.cache)
  expect(contentPreferences(cfg)).not.toHaveProperty('cache')
})

it('rejects invalid settings before writing and falls back per field when reading', async () => {
  const local = storage({ [STORAGE_KEYS.cache]: { days: -2, limit: 25 } })
  const cfg = await loadAppConfig()
  expect(cfg.cache).toEqual({ days: 7, limit: 25 })
  for (const days of [NaN, 0, 1.5, 366]) {
    await expect(saveAppConfig({ ...cfg, cache: { days, limit: 1 } })).rejects.toThrow('有效期')
  }
  for (const limit of [NaN, 0, 2.5, 2001]) {
    await expect(saveAppConfig({ ...cfg, cache: { days: 1, limit } })).rejects.toThrow('条数')
  }
  expect(local.set).not.toHaveBeenCalled()
})

it('enables automatic saves for existing settings and remembers an opt-out', async () => {
  storage({ [STORAGE_KEYS.translationMode]: 'direct' })
  const cfg = await loadAppConfig()
  expect(cfg.autoSaveOnExplain).toBe(true)
  await saveAppConfig({ ...cfg, autoSaveOnExplain: false })
  expect((await loadAppConfig()).autoSaveOnExplain).toBe(false)
})

it('defaults to local highlights and stores exceptions without sending them to tabs', async () => {
  storage()
  const cfg = await loadAppConfig()
  expect(cfg.highlightEnabled).toBe(true)
  expect(cfg.excludedHosts).toEqual([])
  await saveAppConfig({ ...cfg, highlightEnabled: false, excludedHosts: ['example.org'] })
  const loaded = await loadAppConfig()
  expect(loaded).toMatchObject({ highlightEnabled: false, excludedHosts: ['example.org'] })
  expect(contentPreferences(loaded)).not.toHaveProperty('excludedHosts')
})

it('validates the daily quota and keeps study preferences private', async () => {
  storage({ [STORAGE_KEYS.study]: { limit: -1, reviewMastered: 'yes' } })
  const cfg = await loadAppConfig()
  expect(cfg.study).toEqual({ limit: 10, reviewMastered: false })
  for (const limit of [NaN, 0, 1.5, 101]) {
    await expect(saveAppConfig({ ...cfg, study: { limit, reviewMastered: true } })).rejects.toThrow('每日数量')
  }
  for (const limit of [1, 100]) {
    cfg.study = { limit, reviewMastered: true }
    await saveAppConfig(cfg)
    expect((await loadAppConfig()).study).toEqual(cfg.study)
    expect(contentPreferences(cfg)).not.toHaveProperty('study')
  }
})

it('lets the user remap or disable the bilingual shortcut', async()=>{
  storage()
  const cfg=await loadAppConfig()
  cfg.bilingualKey='K'
  await saveAppConfig(cfg)
  expect(contentPreferences(await loadAppConfig()).bilingualKey).toBe('K')
  cfg.bilingualKey='off'
  await saveAppConfig(cfg)
  expect(contentPreferences(await loadAppConfig()).bilingualKey).toBe('off')
})

it('migrates existing model settings to smart, with no implicit permission for expanded hover', async () => {
  storage({ [STORAGE_KEYS.translationMode]: 'direct' })
  const cfg = await loadAppConfig()
  expect(cfg).toMatchObject({ contextMode: 'smart', contextAccepted: false })
  for (const contextMode of ['lean', 'smart', 'deep'] as const) {
    await saveAppConfig({ ...cfg, contextMode, contextAccepted: true })
    expect(contentPreferences(await loadAppConfig())).toMatchObject({ contextMode, contextAccepted: true })
  }
})
