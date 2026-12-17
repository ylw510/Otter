import { useEffect, useRef, useState } from 'react'
import { providers, type DirectConfig } from '../../config/direct'
import { fetchModels } from '../models'

type Props = { config: DirectConfig; onChange: (model: string) => void }

export function ModelSelect({ config, onChange }: Props) {
  const [models, setModels] = useState<string[]>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [manual, setManual] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  const { provider, apiKey, model } = config
  const options: string[] = models ?? providers[provider].models
  const missing = !!model && !options.includes(model)
  const canRefresh = !!apiKey.trim() && (provider !== 'custom' || !!config.base.trim())

  async function refresh() {
    const controller = new AbortController()
    request.current = controller
    const timer = setTimeout(() => controller.abort(), 10000)
    setLoading(true)
    setError('')
    try {
      setModels(await fetchModels(config, controller.signal))
      setManual(false)
    } catch (e) {
      setError(controller.signal.aborted ? '获取模型列表超时，请重试'
        : e instanceof Error ? e.message : '无法获取模型列表')
    } finally {
      clearTimeout(timer)
      setLoading(false)
    }
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label htmlFor="model-name">模型名称</label>
        <button type="button" onClick={refresh} disabled={!canRefresh || loading}
          className="py-0.5 text-xs font-medium text-otter-accent hover:underline">
          {loading ? '正在获取…' : '刷新列表'}
        </button>
      </div>
      {manual ? (
        <input id="model-name" className="field" value={model} placeholder="服务商提供的模型 ID"
          onChange={e => onChange(e.target.value)} />
      ) : (
        <select id="model-name" className="field truncate" value={model} onChange={e => onChange(e.target.value)}>
          {!model && <option value="" disabled>{options.length ? '请选择模型' : '填写地址和密钥后刷新列表'}</option>}
          {missing && <option value={model}>{model}（当前选择）</option>}
          {options.map(id => <option key={id} value={id}>{id}</option>)}
        </select>
      )}
      {error && <p role="alert" className="text-xs text-otter-danger">{error}</p>}
      {models && !manual && !error && (
        <p role="status" className="text-xs text-otter-muted">
          {missing ? '服务商返回的列表中没有当前模型，请确认后选择。' : `已获取 ${models.length} 个模型`}
        </p>
      )}
      {provider === 'custom' && (
        <button type="button" className="text-xs text-otter-accent hover:underline"
          onClick={() => setManual(!manual)}>{manual ? '从列表选择' : '手动指定模型 ID'}</button>
      )}
    </div>
  )
}
