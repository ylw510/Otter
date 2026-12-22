// OTTER01 | 16-byte salt | 12-byte IV | AES-GCM ciphertext and tag
const marker = new TextEncoder().encode('OTTER01')
const maxBytes = 128 * 1024 * 1024

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 12) throw new Error('请使用至少 12 个字符的加密口令')
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function seal(data: ArrayBuffer, password: string) {
  if (data.byteLength > maxBytes - 51) throw new Error('数据库超过加密备份的 128 MB 上限')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await derive(password, salt)
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: marker }, key, data)
  return new Blob([marker, salt, iv, encrypted], { type: 'application/octet-stream' })
}

export async function unseal(data: ArrayBuffer, password: string) {
  const bytes = new Uint8Array(data)
  if (bytes.length < 51 || bytes.length > maxBytes || !marker.every((v, i) => bytes[i] === v))
    throw new Error('不是有效的 Otter 加密文件或已超过 128 MB')
  const key = await derive(password, bytes.slice(7, 23))
  try {
    return await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(23, 35), additionalData: marker },
      key,
      bytes.slice(35),
    )
  } catch {
    throw new Error('解密失败，请检查口令或文件完整性')
  }
}

export type BackupRequest = (url: URL, options: RequestInit & { headers: Headers; method: string; body?: Blob }) => Promise<Response>

export function remoteFile(address: string, username: string, secret: string, transport: BackupRequest = fetch) {
  const url = new URL(address)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    url.pathname.endsWith('/') ||
    !url.pathname.endsWith('.otter')
  )
    throw new Error('请使用以 .otter 结尾的 HTTPS 文件地址')
  const headers = new Headers()
  if (username)
    headers.set(
      'Authorization',
      'Basic ' +
        btoa(
          Array.from(new TextEncoder().encode(username + ':' + secret), (v) => String.fromCharCode(v)).join(''),
        ),
    )
  function send(method: string, body?: Blob, condition?: Record<string, string>) {
    const all = new Headers(headers)
    for (const [key, value] of Object.entries(condition ?? {})) all.set(key, value)
    return transport(url, {
      method,
      body,
      headers: all,
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(45000),
    })
  }
  return {
    async read(password: string) {
      const res = await send('GET')
      if (res.status === 404) return null
      if (!res.ok) throw new Error('读取远端失败，HTTP ' + res.status)
      if (Number(res.headers.get('Content-Length')) > maxBytes) throw new Error('远端文件超过 128 MB')
      return { data: await unseal(await res.arrayBuffer(), password), etag: res.headers.get('ETag') }
    },
    async write(blob: Blob, remote: { etag: string | null } | null) {
      if (remote && !remote.etag?.match(/^"[^"]+"$/))
        throw new Error('远端未提供强 ETag，无法安全覆盖。请使用新文件名。')
      const res = await send('PUT', blob, remote ? { 'If-Match': remote.etag! } : { 'If-None-Match': '*' })
      if (res.status === 412 || res.status === 409) throw new Error('远端文件已变更，请先重新拉取')
      if (!res.ok) throw new Error('上传失败，HTTP ' + res.status)
    },
  }
}
