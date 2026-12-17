import { validateConnection, type DirectConfig } from '../config/direct'

function supportsText(model: Record<string, unknown>, provider: DirectConfig['provider']) {
  for (const modes of [model.input_modalities, model.output_modalities]) {
    if (Array.isArray(modes) && !modes.includes('text')) return false
  }
  // OpenAI lists models for many endpoints, including images, audio and embeddings.
  if (provider !== 'openai') return true
  const id = String(model.id)
  return /^(?:ft:)?(?:gpt-|chatgpt-|o[1-9])/.test(id) &&
    !/(?:^|-)(?:audio|realtime|transcribe|tts|image|codex|instruct|deep-research)(?:-|$)/.test(id)
}

export async function fetchModels(config: DirectConfig, signal: AbortSignal) {
  const url = validateConnection(config).replace(/\/chat\/completions$/, '/models')
  const response = await fetch(url, {
    method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
    headers: { Authorization: 'Bearer ' + config.apiKey.trim() },
  }).catch(() => { throw new Error('无法连接模型服务，请检查网络和 API 地址') })
  if (response.status === 401 || response.status === 403) {
    throw new Error('无法读取模型列表，请检查 API Key 和权限')
  }
  if (!response.ok) throw new Error(`无法获取模型列表（${response.status}）`)
  const body = await response.json().catch(() => null)
  if (!Array.isArray(body?.data)) throw new Error('服务商未返回兼容的模型列表')
  const ids = new Set<string>()
  for (const model of body.data) {
    const id = model?.id
    if (typeof id === 'string' && id.trim() && supportsText(model, config.provider)) ids.add(id.trim())
  }
  if (!ids.size) throw new Error('服务商没有返回可选的文本模型')
  return [...ids].sort()
}
