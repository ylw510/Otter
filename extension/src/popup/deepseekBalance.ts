import { loadAppConfig } from '../config/appConfig'
import { providers, validateDirect } from '../config/direct'

// Called only by the settings page. Keep account details out of content-script messages.
export async function checkDeepSeekBalance(displayedKey: string) {
  const { direct, translationMode } = await loadAppConfig()
  if (translationMode !== 'direct' || direct.provider !== 'deepseek' || direct.apiKey !== displayedKey.trim()) {
    throw new Error('当前设置与已保存的配置不同，请先保存设置再查询')
  }
  validateDirect(direct)
  const response = await fetch(providers.deepseek.base + '/user/balance', {
    method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store',
    headers: { Authorization: 'Bearer ' + direct.apiKey },
    signal: AbortSignal.timeout(10000),
  }).catch(() => { throw new Error('无法连接 DeepSeek 余额接口，请检查网络后重试') })
  if (response.status === 401 || response.status === 403) {
    throw new Error('DeepSeek 未授权查询，请核对已保存的 API Key 和权限')
  }
  if (!response.ok) throw new Error(`DeepSeek 余额查询失败（${response.status}），请在开放平台核对`)
  const data = await response.json().catch(() => null)
  if (typeof data?.is_available !== 'boolean' || !Array.isArray(data.balance_infos)) {
    throw new Error('DeepSeek 余额响应格式异常，请在开放平台核对')
  }
  const amounts: string[] = []
  for (const entry of data.balance_infos) {
    const currency = entry?.currency
    const total = entry?.total_balance
    if ((currency === 'CNY' || currency === 'USD') && typeof total === 'string' && /^-?\d+(\.\d+)?$/.test(total)) {
      amounts.push(total + ' ' + currency)
    }
  }
  // The API's availability flag is authoritative, even with a positive displayed amount.
  return { available: data.is_available as boolean, amounts }
}
