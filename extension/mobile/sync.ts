import { remoteFile, seal, type BackupRequest } from '../src/db/encrypted'
import { decode, encode, invoke } from './host'
import type { Library } from './library'

const transport: BackupRequest = async (url, { method, headers, body }) => {
  const result = await invoke<{ status: number; data?: string; etag?: string }>('backup', {
    url: url.href,
    method,
    auth: headers.get('Authorization') ?? '',
    condition: headers.get('If-Match') ?? headers.get('If-None-Match'),
    data: body ? encode(new Uint8Array(await body.arrayBuffer())) : undefined,
  })
  return new Response(result.data ? decode(result.data) : null, {
    status: result.status,
    headers: result.etag ? { ETag: result.etag } : {},
  })
}

export async function sync(
  db: Library,
  address: string,
  user: string,
  token: string,
  password: string,
  direction: 'pull' | 'push',
) {
  if (password.length < 12) throw new Error('请使用至少 12 个字符的加密口令')
  const file = remoteFile(address.trim(), user, token, transport)
  const previous = await file.read(password)
  if (direction === 'pull') {
    if (!previous) throw new Error('远端文件不存在')
    const result = db.restore(new Uint8Array(previous.data), 'merge')
    return '已合并 ' + result.imported + ' 张词卡、' + (result.articles ?? 0) + ' 篇文章'
  }
  if (previous && !confirm('推送将覆盖远端文件。若其他设备有新记录，请先拉取合并。确认覆盖？'))
    return '已取消'
  const data = db.snapshot().data.slice()
  await file.write(await seal(data.buffer, password), previous)
  return '加密快照已推送'
}
