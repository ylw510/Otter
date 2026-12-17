import { useEffect, useState } from 'react'
import { loadAppConfig, type AppConfig } from '../../config/appConfig'
import { API_PREFIX, CLIENT_API_VERSION } from '../../api/version'
import { DEFAULT_LOCAL_API_BASE } from '../../constants'

export function Test() {
  const manifest = chrome.runtime.getManifest()
  const [cfg, setCfg] = useState<AppConfig | null>(null)

  useEffect(() => {
    void loadAppConfig().then(setCfg)
  }, [])

  if (!cfg) {
    return (
      <div className="px-4 py-4 text-xs text-otter-muted">加载配置…</div>
    )
  }

  const details = [
    ['扩展版本', manifest.version],
    ['扩展 ID', chrome.runtime.id],
    ['客户端 API 版本', CLIENT_API_VERSION],
    ['API 前缀', API_PREFIX],
    ['后端模式', cfg.backendMode],
    ['API 地址', cfg.apiBaseUrl || DEFAULT_LOCAL_API_BASE],
    ['扩展密钥', cfg.localApiKey ? '已设置' : '未设置'],
    ['悬浮翻译', cfg.hoverTranslateEnabled ? '已开启' : '已关闭'],
  ]

  return (
    <section className="p-4">
      <h2 className="mb-3 text-lg font-bold">调试信息</h2>
      <dl className="panel divide-y divide-otter-border py-1">
        {details.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-3">
            <dt className="shrink-0 text-otter-muted">{label}</dt>
            <dd className="text-right font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
