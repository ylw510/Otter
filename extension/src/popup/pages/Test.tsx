import { useEffect, useState } from 'react'
import { loadAppConfig, type AppConfig } from '../../config/appConfig'
import { providers } from '../../config/direct'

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
    ['翻译方式', { browser: '浏览器内置', direct: '模型直连' }[cfg.translationMode]],
    ...(cfg.translationMode === 'direct' ? [
      ['模型服务商', providers[cfg.direct.provider].label],
      ['模型名称', cfg.direct.model],
      ['API Key', cfg.direct.apiKey ? '已设置' : '未设置'],
    ] : [
      ['内置翻译接口', 'Translator' in window ? '支持' : '不可用'],
      ['翻译方向', '英文 → 简体中文'],
    ]),
    ['词汇存储', 'SQLite · OPFS'],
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
