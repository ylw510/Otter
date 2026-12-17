export const providers = {
  openai: { label: 'OpenAI', base: 'https://api.openai.com/v1', models: ['gpt-4.1-mini', 'gpt-5-mini', 'gpt-4.1', 'gpt-4o-mini'] },
  deepseek: { label: 'DeepSeek', base: 'https://api.deepseek.com', models: ['deepseek-flash', 'deepseek-v4-pro'] },
  custom: { label: '自定义（兼容 OpenAI）', base: '', models: [] },
}

export type Provider = keyof typeof providers
export type DirectConfig = { provider: Provider; base: string; model: string; apiKey: string }

export function providerDefaults(provider: Provider): DirectConfig {
  const { base, models } = providers[provider]
  return { provider, base, model: models[0] ?? '', apiKey: '' }
}

function chatEndpoint(config: DirectConfig): string {
  const base = config.provider === 'custom' ? config.base : providers[config.provider].base
  let url: URL
  try {
    url = new URL(base)
  } catch {
    throw new Error('请输入有效的模型 API 地址')
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) {
    throw new Error('模型 API 地址必须使用 HTTPS，本机除外')
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('模型 API 地址不能包含凭据、查询参数或片段')
  }
  const path = url.pathname.replace(/\/+$/, '')
  return url.origin + path + (path.endsWith('/chat/completions') ? '' : '/chat/completions')
}

export function validateConnection(config: DirectConfig) {
  const endpoint = chatEndpoint(config)
  if (!/^[!-~]+$/.test(config.apiKey.trim())) throw new Error('请填写有效的模型 API Key')
  return endpoint
}

export function validateDirect(config: DirectConfig) {
  const endpoint = validateConnection(config)
  if (!config.model.trim()) throw new Error('请选择模型')
  return endpoint
}
