import { Sync } from '../components/Sync'
import { useCallback, useEffect, useState } from 'react'
import { BACKUP_KEY, BACKUP_SLOTS, type BackupCommand, type BackupInfo } from '../../db/backup'
import type { ImportMode, ImportResult } from '../../db/protocol'
import { Icon } from '../../Icon'
import mascot from '../../../icons/icon48.png'

async function request<T>(command: BackupCommand): Promise<T> {
  const reply = await chrome.runtime.sendMessage(command)
  if (reply?.error) throw new Error(reply.error)
  return reply
}

function size(bytes: number) {
  return bytes < 1048576 ? Math.ceil(bytes / 1024) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB'
}

function time(value?: number) {
  return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '暂无记录'
}

export function Backup() {
  const [info, setInfo] = useState<BackupInfo>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [file, setFile] = useState<File>()
  const [mode, setMode] = useState<ImportMode>('merge')
  const state = info?.state
  const disabled = busy || !info || !!state?.pending

  const reload = useCallback(() => request<BackupInfo>({ type: 'BACKUP_INFO' })
    .then(setInfo)
    .catch((e: unknown) => setError(e instanceof Error ? e.message : '无法读取备份状态')), [])

  useEffect(() => {
    document.title = '数据与备份 · Otter'
    void reload()
    const onStorage = (changes: Record<string, unknown>) => {
      if (BACKUP_KEY in changes) void reload()
    }
    const onMessage = (message: { type: string }) => {
      if (message.type === 'WORDS_CHANGED') void reload()
    }
    chrome.storage.onChanged.addListener(onStorage)
    chrome.runtime.onMessage.addListener(onMessage)
    return () => {
      chrome.storage.onChanged.removeListener(onStorage)
      chrome.runtime.onMessage.removeListener(onMessage)
    }
  }, [reload])

  const run = async (command: BackupCommand) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await request<ImportResult | null>(command)
      if (command.type === 'IMPORT_DB' && result) {
        setNotice(`已导入 ${result.imported} 条词汇、${result.articles ?? 0} 篇文章，跳过 ${result.skipped} 条重复记录。`)
        setFile(undefined)
        setMode('merge')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败，请重试')
    } finally {
      await reload()
      setBusy(false)
    }
  }

  const restore = async () => {
    if (!file || !info) return
    if (mode === 'replace' && !window.confirm(
      `确认用「${file.name}」替换当前全部 ${info.count} 条词汇及所有文章？此操作无法撤销，建议先导出当前数据库。`,
    )) return
    const url = URL.createObjectURL(file)
    try {
      await run({ type: 'IMPORT_DB', url, mode, revision: info.revision })
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  return (
    <main className="backup mx-auto max-w-xl space-y-4 px-4 py-8 text-sm">
      <header className="mb-6 flex items-center gap-3">
        <img src={mascot} alt="" width="40" height="40" />
        <div><p className="text-xs font-semibold text-otter-accent">Otter</p>
          <h1 className="text-xl font-bold">数据与备份</h1></div>
      </header>
      <p className="text-xs text-otter-muted">备份包含阅读库正文、词卡和学习记录。普通 .db 和自动备份未加密。</p>
      <section className="panel space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">本机词库</h2>
            <p className="mt-1 text-otter-muted">
              {info ? `${info.count} 条词汇 · ${size(info.bytes)} · SQLite` : '正在读取词库…'}
            </p>
          </div>
          <button type="button" disabled={disabled} className="primary flex items-center gap-2"
            onClick={() => void run({ type: 'EXPORT_DB' })}>
            <Icon name="download" /> 导出 .db
          </button>
        </div>
        <p className="border-t border-otter-border pt-3 text-xs text-otter-muted">
          上次手动导出 · {time(state?.lastExport)}
        </p>
      </section>
      <section className="panel space-y-3">
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <strong className="text-base">自动备份</strong>
          <input type="checkbox" role="switch" aria-label="自动备份" disabled={busy || !info}
            className="h-6 w-10 cursor-pointer appearance-none rounded-full bg-slate-300 p-0.5 transition-colors before:block before:size-5 before:rounded-full before:bg-white before:shadow-sm before:transition-transform checked:bg-otter-accent checked:before:translate-x-4"
            checked={!!state?.enabled}
            onChange={e => void run({ type: 'SET_AUTO_BACKUP', enabled: e.target.checked })} />
        </label>
        <p className="text-sm leading-6 text-otter-muted">
          开启时检查一次，之后每小时检查。词库有变化时每 24 小时最多备份一次，循环保留最近 {BACKUP_SLOTS} 份。
        </p>
        <div className="space-y-1 rounded-xl bg-otter-canvas p-3 text-xs leading-5 text-otter-muted">
          <p>下载目录 · Otter/{state?.folder ? state.folder + '/' : ''}</p>
          <p>上次自动备份 · {time(state?.lastAuto)}{state?.slot ? ` · otter-${state.slot}.db` : ''}</p>
        </div>
        {state?.error && <p role="alert" className="text-otter-danger">{state.error}</p>}
        {state?.pending && <p role="status">正在下载，请留意浏览器的保存提示…</p>}
      </section>
      <section className="panel space-y-3">
        <h2 className="text-base font-bold">从备份恢复</h2>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-otter-accent/40 bg-otter-tint/50 p-4 text-otter-accent focus-within:ring-2">
          <Icon name="upload" />
          <span className="break-all">{file ? `${file.name} · ${size(file.size)}` : '选择 Otter 数据库文件（.db）'}</span>
          <input className="sr-only" type="file" disabled={busy} accept=".db,.sqlite,.sqlite3"
            onChange={e => {
              setFile(e.target.files?.[0])
              e.target.value = ''
              setError('')
              setNotice('')
              setMode('merge')
            }} />
        </label>
        <fieldset disabled={busy} className="space-y-2 text-otter-muted">
          <legend className="sr-only">恢复方式</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" checked={mode === 'merge'} onChange={() => setMode('merge')} />
            合并新增记录，保留本机相同 ID 的词卡及同网址文章
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
            替换整个词库，覆盖本机所有词条和文章
          </label>
        </fieldset>
        <button className="primary w-full" type="button" disabled={!file || disabled} onClick={restore}>
          {mode === 'merge' ? '合并导入' : '确认替换…'}
        </button>
      </section>
      {info && <Sync revision={info.revision} refresh={reload}/>}
      {notice && <p role="status" className="text-center text-otter-accent">{notice}</p>}
      {error && <p role="alert" className="text-center text-otter-danger">{error}</p>}
    </main>
  )
}
