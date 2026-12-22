import { it, expect, vi, afterEach } from 'vitest'
import { remoteFile, seal, unseal } from './encrypted'

afterEach(() => vi.unstubAllGlobals())
const password = 'unit-test-only-123'
const data = new TextEncoder().encode('SQLite format 3\0otter').buffer

it('round trips local encrypted backups with fresh salt and IV and fails closed on corruption', async () => {
  const file = await seal(data, password)
  const bytes = await file.arrayBuffer()
  expect(new Uint8Array(await unseal(bytes, password))).toEqual(new Uint8Array(data))
  expect(new Uint8Array(await (await seal(data, password)).arrayBuffer())).not.toEqual(new Uint8Array(bytes))
  await expect(unseal(bytes, password + 'typo')).rejects.toThrow('解密失败')
  new Uint8Array(bytes)[38] ^= 1
  await expect(unseal(bytes, password)).rejects.toThrow('解密失败')
  await expect(seal(data, 'tiny')).rejects.toThrow('12')
})

it('only uses HTTPS and refuses unversioned or conflicted overwrites', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  expect(() => remoteFile('http://example.com/db.otter', '', '')).toThrow()
  expect(() => remoteFile('https://a:b@example.com/db.otter', '', '')).toThrow()
  const endpoint = remoteFile('https://example.org/data.otter', 'test', 'password')
  const file = await seal(data, password)
  await expect(endpoint.write(file, { etag: null })).rejects.toThrow('ETag')
  expect(send).not.toHaveBeenCalled()
  send.mockResolvedValueOnce(new Response(null, { status: 404 }))
  expect(await endpoint.read(password)).toBeNull()
  send.mockResolvedValueOnce(new Response(null, { status: 201 }))
  await endpoint.write(file, null)
  expect(send.mock.calls[1][1].headers.get('If-None-Match')).toBe('*')
  send.mockResolvedValueOnce(new Response(file, { headers: { ETag: '"v1"' } }))
  const previous = await endpoint.read(password)
  expect(previous?.data).toEqual(data)
  send.mockResolvedValueOnce(new Response(null, { status: 412 }))
  await expect(endpoint.write(file, previous)).rejects.toThrow('变更')
  expect(send.mock.calls[3][1].headers.get('If-Match')).toBe('"v1"')
  expect(send.mock.calls[3][1].redirect).toBe('error')
})
