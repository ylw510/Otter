import { sync } from './sync'
import { useEffect, useState } from 'react'
import { EXPLANATION_CACHE, STORAGE_KEYS as keys } from '../src/constants'
import { trimExplanationCache } from '../src/background/explanationCache'
import { readCacheSettings, validateCacheSettings } from '../src/config/cache'
import { readStudySettings, validLimit } from '../src/learning'
import { readSpeech, speakText } from '../src/utils/speakText'
import { strengths, strengthOf } from '../src/explainContext'
import { seal, unseal } from '../src/db/encrypted'
import { host, decode, invoke, download } from './host'
import type { Library } from './library'

function read(key: string) {
  return JSON.parse(localStorage.getItem(key) ?? 'null')
}

const deviceActions = [
  ['modelSettings', '模型与 API Key'],
  ['overlaySettings', 'X 划词悬浮窗'],
  ['addLookupTile', '添加剪贴板查词快捷按钮'],
] as const

function DeviceSettings({ disabled }: { disabled: boolean }) {
  function modelLabel() {
    const { profile, model } = JSON.parse(host.preferences())
    return profile ? model : '未配置'
  }
  const [model, setModel] = useState(modelLabel)
  useEffect(() => {
    const refresh = () => setModel(modelLabel())
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])
  return (
    <section className="panel">
      <h2 className="mb-1">Android 设置</h2>
      {deviceActions.map(([action, title]) => (
        <button
          key={action}
          aria-label={title}
          disabled={disabled}
          className="flex min-h-12 w-full items-center gap-2 border-b border-otter-border text-left last:border-0"
          onClick={() => void invoke(action).catch((e) => alert(e.message))}
        >
          <span className="shrink-0 font-medium">{title}</span>
          <span className="ml-auto truncate text-xs text-otter-muted">
            {action === 'modelSettings' ? model : ''}
          </span>
          <span aria-hidden="true" className="text-xl text-otter-accent">
            ›
          </span>
        </button>
      ))}
    </section>
  )
}

export function Settings({ db, close }: { db: Library; close: () => void }) {
  // Android's system Back and the header button both restore the previous tab.
  useEffect(() => {
    history.pushState({ settings: true }, '')
    window.addEventListener('popstate', close)
    return () => window.removeEventListener('popstate', close)
  }, [close])
  const [study, plan] = useState(() => readStudySettings(read(keys.study)))
  const [speech, voice] = useState(() => readSpeech(read(keys.speech)))
  const [cache, size] = useState(() => readCacheSettings(read(keys.cache)))
  const [context, scope] = useState(() => strengthOf(read(keys.context)?.mode ?? 'lean'))
  const [theme, change] = useState(localStorage.otterTheme || 'system')
  const [options, configure] = useState<{ autoSave: boolean; backup: boolean }>(() => {
    const { autoSave, backup } = JSON.parse(host.preferences())
    return { autoSave, backup }
  })
  const [url, address] = useState('')
  const [user, login] = useState('')
  const [token, credential] = useState('')
  const [password, secret] = useState('')
  const [message, notify] = useState('')
  const [busy, wait] = useState(false)
  async function run(task: () => Promise<string>) {
    wait(true)
    notify('')
    try {
      notify(await task())
    } catch (e) {
      notify((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function save() {
    if (!validLimit(study.limit)) throw new Error('每日数量需为 1–100')
    validateCacheSettings(cache)
    await chrome.storage.local.set({
      [keys.study]: study,
      [keys.speech]: speech,
      [keys.cache]: cache,
      [keys.context]: { mode: context, accepted: true },
      [keys.theme]: theme,
    })
    localStorage.otterTheme = theme
    window.dispatchEvent(new Event('otter-theme'))
    host.configure(JSON.stringify({ ...options, ...cache }))
    await trimExplanationCache()
    return '已保存学习设置'
  }
  async function backup(encrypted: boolean) {
    const data = db.snapshot().data.slice()
    const blob = encrypted ? await seal(data.buffer, password) : new Blob([data])
    await download(blob, 'Otter-' + Date.now() + (encrypted ? '.otter' : '.db'))
    return '备份已导出'
  }
  async function restore(replace: boolean) {
    const initial = db.snapshot().revision
    const file = decode(await invoke<string>('openFile'))
    const data =
      new TextDecoder().decode(file.subarray(0, 7)) === 'OTTER01'
        ? new Uint8Array(await unseal(file.buffer, password))
        : file
    if (replace && !confirm('替换将覆盖本机所有词卡、学习记录和文章，确认已备份并继续？')) return '已取消'
    if (replace && initial !== db.snapshot().revision) throw new Error('词库已变化，请重新确认')
    const result = db.restore(data, replace ? 'replace' : 'merge')
    return (
      '导入 ' +
      result.imported +
      ' 张词卡、' +
      (result.articles ?? 0) +
      ' 篇文章，跳过 ' +
      result.skipped +
      ' 张'
    )
  }
  return (
    <div className="popup">
      <header className="topbar gap-3">
        <button onClick={() => history.back()} disabled={busy}>
          ‹ 返回
        </button>
        <strong className="text-lg">设置</strong>
        <button className="primary ml-auto" disabled={busy} onClick={() => run(save)}>
          保存
        </button>
      </header>
      {message && (
        <div className="bg-otter-tint p-3 text-otter-accent" role="status">
          {message}
        </div>
      )}
      <main className="popup-body space-y-3 p-3">
        <DeviceSettings disabled={busy} />
        <section className="panel space-y-3">
          <h2>每日计划与外观</h2>
          <label>
            复习与填空各{' '}
            <input
              type="number"
              min={1}
              max={100}
              value={study.limit}
              onChange={(e) => plan({ ...study, limit: +e.target.value })}
            />{' '}
            张
          </label>
          <label>
            <input
              type="checkbox"
              checked={study.reviewMastered}
              onChange={(e) => plan({ ...study, reviewMastered: e.target.checked })}
            />{' '}
            已掌握词汇每月复习
          </label>
          <label>
            主题{' '}
            <select value={theme} onChange={(e) => change(e.target.value)}>
              <option value="system">跟随系统</option>
              <option value="light">浅色</option>
              <option value="dark">深色</option>
            </select>
          </label>
          <label>
            英语朗读{' '}
            <select
              value={speech.lang}
              onChange={(e) => voice({ ...speech, lang: e.target.value === 'en-US' ? 'en-US' : 'en-GB' })}
            >
              <option value="en-US">美式</option>
              <option value="en-GB">英式</option>
            </select>
            <button className="chip" onClick={() => speakText('Otters hold hands.', speech, notify)}>
              试听
            </button>
          </label>
          <label>
            语速 {speech.rate}×{' '}
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={speech.rate}
              onChange={(e) => voice({ ...speech, rate: +e.target.value })}
            />
          </label>
        </section>
        <section className="panel space-y-3">
          <h2>释义与收藏</h2>
          <p>精简仅发选词和原句，智能还含标题、站点与邻句，深度会附带段落摘录。</p>
          <label>
            阅读上下文{' '}
            <select value={context} onChange={(e) => scope(strengthOf(e.target.value))}>
              {Object.entries(strengths).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={options.autoSave}
              onChange={(e) => configure({ ...options, autoSave: e.target.checked })}
            />{' '}
            主动查词后自动收藏（不含 X 悬浮窗）
          </label>
          <label>
            解释缓存天数{' '}
            <input
              type="number"
              value={cache.days}
              onChange={(e) => size({ ...cache, days: +e.target.value })}
            />
          </label>
          <label>
            缓存上限{' '}
            <input
              type="number"
              value={cache.limit}
              onChange={(e) => size({ ...cache, limit: +e.target.value })}
            />
          </label>
          <button
            className="chip"
            onClick={() => {
              localStorage.removeItem(EXPLANATION_CACHE)
              host.configure('{"clear":true}')
              notify('缓存已清除，收藏不受影响')
            }}
          >
            清除解释缓存
          </button>
        </section>
        <section className="panel space-y-3">
          <h2>与 Chrome 交换备份</h2>
          <p>包含词卡、标签、学习记录和文章，不含密钥。合并保留本机已有 ID，替换会覆盖全部内容。</p>
          <label>
            <input
              type="checkbox"
              checked={options.backup}
              onChange={(e) => configure({ ...options, backup: e.target.checked })}
            />{' '}
            词库变化时每天保留一份本机快照
          </label>
          <input
            className="field"
            type="password"
            autoComplete="off"
            value={password}
            onChange={(e) => secret(e.target.value)}
            placeholder="加密备份口令（至少 12 位）"
          />
          <div className="flex flex-wrap gap-2">
            <button className="chip" disabled={busy} onClick={() => run(() => backup(false))}>
              导出 .db
            </button>
            <button className="chip" disabled={busy} onClick={() => run(() => backup(true))}>
              加密导出 .otter
            </button>
            <button className="chip" disabled={busy} onClick={() => run(() => restore(false))}>
              合并导入
            </button>
            <button
              className="chip text-otter-danger"
              disabled={busy}
              onClick={() => run(() => restore(true))}
            >
              替换导入
            </button>
            <button
              className="chip"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const file = await invoke<string>('daily')
                  await download(new Blob([decode(file)]), 'Otter-daily.db')
                  return '本机快照已导出'
                })
              }
            >
              导出最近自动快照
            </button>
          </div>
        </section>
        <section className="panel space-y-3">
          <h2>WebDAV 手动同步</h2>
          <p>
            使用上方的加密口令。仅填写可信的 HTTPS 文件地址。推送会上传整个加密词库和文章，拉取合并保留本机同
            ID 记录。连接信息仅在本页使用。
          </p>
          <input
            className="field"
            type="url"
            value={url}
            onChange={(e) => address(e.target.value)}
            placeholder="https://example.org/words.otter"
          />
          <input
            className="field"
            autoComplete="off"
            value={user}
            onChange={(e) => login(e.target.value)}
            placeholder="用户名（可选）"
          />
          <input
            className="field"
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => credential(e.target.value)}
            placeholder="应用专用密码（可选）"
          />
          <div className="flex gap-2">
            <button
              className="chip"
              disabled={busy}
              onClick={() => run(() => sync(db, url, user, token, password, 'pull'))}
            >
              拉取合并
            </button>
            <button
              className="chip"
              disabled={busy}
              onClick={() => run(() => sync(db, url, user, token, password, 'push'))}
            >
              推送加密快照
            </button>
          </div>
        </section>
      </main>
    </div>
  )
}
