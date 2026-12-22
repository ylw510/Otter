import { afterEach, expect, it, vi } from 'vitest'
import { encounterTracker } from './encounters'

afterEach(() => vi.unstubAllGlobals())

it('counts a card once across repaints and concurrent viewport checks, then again in a fresh document', async () => {
  const sendMessage = vi.fn().mockResolvedValue(1)
  vi.stubGlobal('chrome', { runtime: { sendMessage } })
  const tracker = encounterTracker()
  const ids = new Set(Array.from({ length: 205 }, (_, i) => String(i)))
  await Promise.all([tracker.record(ids), tracker.record(ids)])
  await tracker.record(ids)
  expect(sendMessage).toHaveBeenCalledTimes(2)
  expect(sendMessage.mock.calls[0][0].payload).toHaveLength(200)
  expect(sendMessage.mock.calls[1][0].payload).toHaveLength(5)
  await encounterTracker().record(new Set(['0']))
  expect(sendMessage).toHaveBeenLastCalledWith({ type: 'RECORD_ENCOUNTERS', payload: ['0'] })
})

it('allows a later viewport check to retry a failed batch', async () => {
  const sendMessage = vi.fn().mockResolvedValueOnce({ error: 'disabled' }).mockResolvedValueOnce(1)
  vi.stubGlobal('chrome', { runtime: { sendMessage } })
  const tracker = encounterTracker()
  await tracker.record(new Set(['a']))
  expect(tracker.seen.size).toBe(0)
  await tracker.record(new Set(['a']))
  expect(tracker.seen.has('a')).toBe(true)
})
