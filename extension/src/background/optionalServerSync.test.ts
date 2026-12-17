import { afterEach, describe, expect, it, vi } from 'vitest'
import { syncWord } from './optionalServerSync'

const cfg = {
  backendMode: 'local' as const, apiBaseUrl: 'http://localhost:8000',
  hoverTranslateEnabled: true,
}
const word = { id: '62394b36-4d80-4215-ace0-971130d91ff6', word: 'otter', created_at: 1 }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('word mirror', () => {
  it('orders edits behind creation and uses the local UUID throughout', async () => {
    const send = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => Response.json(word))
    vi.stubGlobal('fetch', send)
    await Promise.all([
      syncWord(cfg, word, 'create'),
      syncWord(cfg, { ...word, translation: '水獭' }, 'edit'),
      syncWord(cfg, word, 'edit'),
    ])
    const calls = send.mock.calls
    expect(calls.map(([, init]) => init.method)).toEqual(['POST', 'PATCH', 'PATCH'])
    expect(JSON.parse(String(calls[0][1].body))).toEqual({ id: word.id, word: word.word })
    expect(calls[1][0]).toBe(`${cfg.apiBaseUrl}/api/v1/words/${word.id}`)
    expect(JSON.parse(String(calls[1][1].body))).toEqual({ translation: '水獭' })
    expect(JSON.parse(String(calls[2][1].body))).toEqual({ translation: '' })
  })

  it('recovers an offline creation when editing', async () => {
    const send = vi.fn().mockResolvedValueOnce(Response.json({}, { status: 404 }))
      .mockResolvedValueOnce(Response.json(word)).mockResolvedValueOnce(Response.json(word))
    vi.stubGlobal('fetch', send)
    await syncWord(cfg, { ...word, translation: '水獭' }, 'edit')
    expect(send.mock.calls.map(([, init]) => init.method)).toEqual(['PATCH', 'POST', 'PATCH'])
  })

  it('retries transient failures with the same UUID', async () => {
    vi.useFakeTimers()
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(Response.json(word))
    vi.stubGlobal('fetch', send)
    const task = syncWord(cfg, word, 'create')
    await vi.runAllTimersAsync()
    await task
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[0][1].body).toBe(send.mock.calls[1][1].body)
  })
})
