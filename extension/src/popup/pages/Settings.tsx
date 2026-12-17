import { useEffect, useState } from 'react'
import { loadAppConfig, saveAppConfig } from '../../config/appConfig'
import { DEFAULT_LOCAL_API_BASE } from '../../constants'
import type { BackendMode } from '../../types'

export function Settings() {
  const [mode, setMode] = useState<BackendMode>('local')
  const [url, setUrl] = useState(DEFAULT_LOCAL_API_BASE)
  const [localApiKey, setLocalApiKey] = useState('')
  const [hoverTranslateEnabled, setHoverTranslateEnabled] = useState(true)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    void loadAppConfig().then((c) => {
      setMode(c.backendMode)
      setUrl(c.apiBaseUrl || DEFAULT_LOCAL_API_BASE)
      setLocalApiKey(c.localApiKey ?? '')
      setHoverTranslateEnabled(c.hoverTranslateEnabled)
    })
  }, [])

  const apply = () => {
    void saveAppConfig({
      backendMode: mode,
      apiBaseUrl: url.trim() || DEFAULT_LOCAL_API_BASE,
      localApiKey: mode === 'local' ? localApiKey : undefined,
      hoverTranslateEnabled,
    }).then(() => {
      setSaved(true)
      window.setTimeout(() => setSaved(false), 1800)
    })
  }

  return (
    <section className="space-y-3 p-4">
      <h2 className="text-lg font-bold">偏好设置</h2>
      <label className="panel flex cursor-pointer items-center justify-between gap-3">
        <span>
          <strong className="block text-sm">悬浮翻译</strong>
          <span className="mt-1 block text-xs text-otter-muted">鼠标停在单词上时自动显示释义</span>
        </span>
        <input type="checkbox" role="switch" aria-label="悬浮翻译"
          className="h-6 w-10 cursor-pointer appearance-none rounded-full bg-slate-300 p-0.5 transition-colors before:block before:size-5 before:rounded-full before:bg-white before:shadow-sm before:transition-transform checked:bg-otter-accent checked:before:translate-x-4"
          checked={hoverTranslateEnabled}
          onChange={(e) => setHoverTranslateEnabled(e.target.checked)}
        />
      </label>
      <div className="panel space-y-3">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">后端模式</legend>
          <div className="flex rounded-xl bg-otter-canvas p-1">
            {(['local', 'hosted'] as const).map((option) => (
              <label key={option} className="flex-1 cursor-pointer">
                <input type="radio" name="mode" className="peer sr-only"
                  checked={mode === option} onChange={() => setMode(option)} />
                <span className="block rounded-lg py-1.5 text-center font-medium text-otter-muted peer-checked:bg-white peer-checked:text-otter-accent peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-otter-accent">
                  {option === 'local' ? '自托管 Local' : '云端 Hosted'}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="mb-1.5 block font-medium">API 地址</span>
          <input type="url" className="field" value={url}
            onChange={(e) => setUrl(e.target.value)} placeholder={DEFAULT_LOCAL_API_BASE} />
        </label>
        {mode === 'local' && (
          <label className="block">
            <span className="mb-1.5 block font-medium">扩展密钥（可选）</span>
            <input type="password" autoComplete="off" className="field" value={localApiKey}
              onChange={(e) => setLocalApiKey(e.target.value)} placeholder="Extension-Key" />
            <span className="mt-1.5 block text-xs leading-relaxed text-otter-muted">
              仅在自托管服务开启鉴权时填写。请勿输入模型提供商的 API Key。
            </span>
          </label>
        )}
      </div>
      <button type="button" onClick={apply} className="primary w-full py-2.5" aria-live="polite">
        {saved ? '已保存' : '保存设置'}
      </button>
    </section>
  )
}
