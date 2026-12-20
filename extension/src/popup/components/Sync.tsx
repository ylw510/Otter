import { useState } from 'react'
import { remoteFile, seal, unseal } from '../../db/encrypted'
import { download } from '../../reader/export'
import type { ImportResult } from '../../db/protocol'

async function request(message: object) {
  const result = await chrome.runtime.sendMessage(message)
  if (result?.error) throw new Error(result.error)
  return result
}

async function snapshot(password: string) {
  const { url } = await request({ type: 'SNAPSHOT' })
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error('无法读取本机快照')
    return await seal(await response.arrayBuffer(), password)
  } finally {
    await request({ type: 'RELEASE_SNAPSHOT', payload: url })
  }
}

async function restore(data: ArrayBuffer, replace: boolean, revision: string) {
  if (replace && !confirm('用解密后的完整快照替换本机全部词卡、学习记录和文章？未备份的数据将丢失。'))
    return '已取消'
  const url = URL.createObjectURL(new Blob([data]))
  try {
    const result: ImportResult = await request({
      type: 'IMPORT_DB',
      mode: replace ? 'replace' : 'merge',
      revision,
      url,
    })
    return '已导入 ' + result.imported + ' 张词卡、' + (result.articles ?? 0) + ' 篇文章。'
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function Sync({ revision, refresh }: { revision: string; refresh: () => void }) {
  const [password, type] = useState('')
  const [file, select] = useState<File>()
  const [replace, change] = useState(false)
  const [url, address] = useState('')
  const [user, login] = useState('')
  const [token, secret] = useState('')
  const [busy, wait] = useState(false)
  const [status, say] = useState('')
  async function run(action: 'export' | 'restore' | 'pull' | 'push') {
    wait(true)
    say('正在处理…')
    try {
      if (action === 'export') {
        download(await snapshot(password), 'Otter-' + Date.now() + '.otter')
        say('已生成加密文件，请检查下载。')
      } else if (action === 'restore') {
        if (!file || file.size > 128 * 1024 * 1024) throw new Error('请选择不超过 128 MB 的加密备份')
        say(await restore(await unseal(await file.arrayBuffer(), password), replace, revision))
      } else {
        const remote = remoteFile(url, user, token)
        const previous = await remote.read(password)
        if (action === 'pull') {
          if (!previous) throw new Error('未找到远端文件，请先在另一台设备推送。')
          say(await restore(previous.data, replace, revision))
        } else {
          if (previous && !confirm('推送会用本机快照覆盖远端版本。请先拉取合并其他设备的新记录。确认覆盖？'))
            return say('已取消')
          await remote.write(await snapshot(password), previous)
          say('加密快照已推送。请在另一台设备拉取。')
        }
      }
    } catch (e) {
      say(e instanceof TypeError ? '连接失败，请核对 HTTPS 文件地址、服务权限和网络。' : (e as Error).message)
    } finally {
      wait(false)
      refresh()
    }
  }
  const ready = password.length >= 12
  return (
    <section className="panel space-y-3">
      <h2 className="text-base font-bold">加密备份与多设备同步</h2>
      <p className="text-xs text-otter-muted">
        手动加密整个词库和阅读库。口令和连接信息仅在本页使用，遗失口令无法恢复。普通 .db 和定时备份仍为明文。
      </p>
      <fieldset className="space-y-3" disabled={busy}>
        <input
          className="field"
          type="password"
          autoComplete="new-password"
          placeholder="加密口令，至少 12 个字符"
          aria-label="加密口令"
          value={password}
          onChange={(e) => type(e.target.value)}
        />
        <button className="primary" disabled={!ready} onClick={() => void run('export')}>
          导出加密文件
        </button>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="file"
            accept=".otter"
            className="max-w-full"
            aria-label="选择加密备份"
            onChange={(e) => select(e.target.files?.[0])}
          />
          <button className="chip" disabled={!ready || !file} onClick={() => void run('restore')}>
            解密导入
          </button>
        </div>
        <label className="block text-sm">
          导入和拉取方式
          <select
            className="field mt-1"
            value={Number(replace)}
            onChange={(e) => change(!!Number(e.target.value))}
          >
            <option value="0">合并新增记录，保留本机相同 ID 的词卡及同网址文章</option>
            <option value="1">替换本机全部词库和阅读库…</option>
          </select>
        </label>
        <details className="space-y-3">
          <summary className="cursor-pointer font-semibold text-otter-accent">连接 HTTPS / WebDAV</summary>
          <p className="text-xs text-otter-muted">
            仅使用可信服务器。需支持 GET、PUT 和条件写入。推送将发送加密文件，拉取只下载。同步前请备份。
          </p>
          <input
            className="field"
            placeholder="https://example.org/notes/words.otter"
            aria-label="远端文件地址"
            value={url}
            onChange={(e) => address(e.target.value)}
          />
          <div className="flex gap-2">
            <input
              className="field min-w-0"
              placeholder="用户名（可选）"
              autoComplete="off"
              value={user}
              onChange={(e) => login(e.target.value)}
            />
            <input
              className="field min-w-0"
              type="password"
              placeholder="应用专用密码"
              autoComplete="off"
              value={token}
              onChange={(e) => secret(e.target.value)}
            />
          </div>
          <button className="primary" disabled={!ready || !url} onClick={() => void run('pull')}>
            拉取并导入
          </button>
          <button className="chip ml-2" disabled={!ready || !url} onClick={() => void run('push')}>
            推送本机快照
          </button>
        </details>
      </fieldset>
      <p role="status" className="text-otter-accent">
        {status}
      </p>
    </section>
  )
}
