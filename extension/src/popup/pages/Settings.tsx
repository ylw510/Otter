import { Icon } from '../../Icon'
import { SettingsMenu } from './SettingsMenu'
import { titles, type SettingsPage } from '../settingsPages'
import { Test } from './Test'
import { useEffect, useState } from 'react'
import { strengthOf } from '../../explainContext'
import { loadAppConfig, saveAppConfig, type AppConfig } from '../../config/appConfig'
import { providerDefaults, providers, validateDirect, type DirectConfig, type Provider } from '../../config/direct'
import type { TranslationMode } from '../../types'
import { checkDeepSeekBalance } from '../deepseekBalance'
import { defaultCache, maxCache } from '../../config/cache'
import { EXPLANATION_CACHE } from '../../constants'
import { speakText } from '../../utils/speakText'
import { ModelSelect } from '../components/ModelSelect'

const modes = [
  ['browser', '浏览器内置'],
  ['direct', '模型直连'],
] as const

function DeepSeekBalance({ apiKey }: { apiKey: string }) {
  const [loading, setLoading] = useState(false)
  const [balance, setBalance] = useState<Awaited<ReturnType<typeof checkDeepSeekBalance>>>()
  const [error, setError] = useState('')

  async function check() {
    setLoading(true)
    setBalance(undefined)
    setError('')
    try {
      setBalance(await checkDeepSeekBalance(apiKey))
    } catch (e) {
      setError(e instanceof Error ? e.message : '余额查询失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-2 text-xs leading-relaxed text-otter-muted">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="rounded-lg bg-otter-tint px-3 py-2 font-semibold text-otter-accent"
          disabled={loading} onClick={check}>{loading ? '查询中…' : '查询 API 余额'}</button>
        <a className="rounded-lg bg-otter-tint py-2 text-center font-semibold text-otter-accent" target="_blank" rel="noreferrer"
          href="https://platform.deepseek.com/api_keys">核对 DeepSeek 密钥</a>
      </div>
      {balance && (
        <div role="status" className="rounded-lg bg-otter-canvas p-3">
          <p className="font-semibold text-otter-ink">当前密钥余额 · {balance.amounts.join(' / ') || '未返回金额'}</p>
          <p>{balance.available
            ? 'DeepSeek 显示余额可用于 API 调用。若仍报 402，请记录发生时间和模型名，联系 DeepSeek 支持。'
            : 'DeepSeek 显示当前余额不可用于 API 调用。请核对该密钥所属账号和可用余额。'}</p>
        </div>
      )}
      {error && <p role="alert" className="text-otter-danger">{error}</p>}
    </div>
  )
}

function Toggle({ label, description, checked, onChange }: {
  label: string; description: string; checked: boolean; onChange: (value: boolean) => void
}) {
  return (
    <label className="panel flex cursor-pointer items-center justify-between gap-3 py-3">
      <span>
        <strong className="block text-sm">{label}</strong>
        <span className="mt-1 block text-xs text-otter-muted">{description}</span>
      </span>
      <input type="checkbox" role="switch" aria-label={label}
        className="h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-300 p-0.5 transition-colors before:block before:size-5 before:rounded-full before:bg-white before:shadow-sm before:transition-transform checked:bg-otter-accent checked:before:translate-x-4"
        checked={checked} onChange={e => onChange(e.target.checked)} />
    </label>
  )
}

type Props = {
  initial: 'menu' | 'study' | 'translation'
  close: () => void
  saved: (config: AppConfig) => void
}

export function Settings({ initial, close, saved }: Props) {
  const [page, setPage] = useState<SettingsPage>(initial)
  const [baseline, setBaseline] = useState<AppConfig>()
  const [saving, setSaving] = useState(false)
  const [visible, setVisible] = useState(false)
  const [host, setHost] = useState('')
  const [config, setConfig] = useState<AppConfig>()
  const [saveState, setSaveState] = useState<'initial' | 'edited' | 'saved'>('initial')
  const [cleared, setCleared] = useState(false)
  const [connectionVersion, setConnectionVersion] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (tab?.url && /^https?:\/\//i.test(tab.url)) setHost(new URL(tab.url).hostname)
    }).catch(() => { /* no accessible site */ })
    void loadAppConfig().then(value => { setConfig(value); setBaseline(value) }).catch(() => setError('无法读取设置，请重新加载扩展'))
  }, [])

  function back() {
    if (saveState === 'edited' && !window.confirm('设置尚未保存，放弃本次修改？')) return
    if (page === initial) return close()
    setConfig(baseline)
    setSaveState('initial')
    setError('')
    setVisible(false)
    setPage('menu')
  }

  const header = <header className="topbar relative justify-center">
    <button type="button" disabled={saving} onClick={back} className="absolute left-4 flex items-center gap-1 py-2 text-xs text-otter-accent">
      <Icon name="back" size={15} />{page === initial ? '返回' : '设置'}
    </button>
    <h2 className="text-base font-bold">{titles[page]}</h2>
  </header>

  if (!config) return <div className="popup">{header}<p className="p-4">{error || '正在读取设置…'}</p></div>
  if (page === 'menu' || page === 'diagnostics') return (
    <div className="popup">
      {header}
      <main key={page} className="popup-body bg-otter-canvas">
        {page === 'menu' ? <SettingsMenu config={config} open={setPage} /> : <Test />}
      </main>
    </div>
  )
  const { translationMode: mode, direct, hoverTranslateEnabled, cache, speech } = config
  const change = (patch: Partial<AppConfig>) => {
    // Reset account-specific options and abort stale requests without using the key as a React ID.
    const next = patch.direct
    if (next && (next.provider !== direct.provider || next.base !== direct.base || next.apiKey !== direct.apiKey)) {
      if (next.provider !== direct.provider || next.base !== direct.base) setVisible(false)
      setConnectionVersion(v => v + 1)
    }
    setConfig({ ...config, ...patch })
    setSaveState('edited')
    setError('')
  }
  const editDirect = (patch: Partial<DirectConfig>) => change({ direct: { ...direct, ...patch } })
  const changeMode = (translationMode: TranslationMode) => {
    setVisible(false)
    change({
      translationMode,
      // Require an explicit opt-in before automatic, potentially billable provider calls.
      hoverTranslateEnabled: translationMode === 'direct' ? false : hoverTranslateEnabled,
    })
  }

  const apply = async () => {
    setSaving(true)
    try {
      if (page === 'translation' && mode === 'direct') validateDirect(direct)
      const cacheSettings = mode === 'direct' ? cache : (await loadAppConfig()).cache
      const next = { ...config, cache: cacheSettings,
        contextAccepted: page === 'translation' ? mode === 'direct' : config.contextAccepted }
      await saveAppConfig(next)
      setConfig(next)
      setBaseline(next)
      saved(next)
      setVisible(false)
      setSaveState('saved')
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="popup">
      {header}
      <main className="popup-body space-y-3 bg-otter-canvas p-4" inert={saving}>
        {page === 'translation' && <div className="space-y-3.5">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">翻译方式</legend>
            <div className="flex rounded-xl bg-slate-200/60 p-1">
              {modes.map(([option, label]) => (
                <label key={option} className="flex-1 cursor-pointer">
                  <input type="radio" name="mode" className="peer sr-only"
                    checked={mode === option} onChange={() => changeMode(option)} />
                  <span className="block rounded-lg py-1.5 text-center font-medium text-otter-muted peer-checked:bg-white peer-checked:text-otter-accent peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-otter-accent">
                    {label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {mode === 'browser' && (
            <div className="space-y-1 text-xs leading-relaxed text-otter-muted">
              <p className="font-medium text-otter-ink">英文 → 简体中文 · 本机翻译</p>
              <p>在网页上选中英文，点击「翻译」。首次使用时，浏览器可能需要下载语言包。</p>
              <p>无需密钥。上下文解释、英文改写和 AI 造句批改需切换到模型直连。</p>
            </div>
          )}
          {mode === 'direct' && <>
            <label className="block">模型服务商
              <select className="field mt-1" value={direct.provider}
                onChange={e => change({ direct: providerDefaults(e.target.value as Provider) })}>
                {Object.entries(providers).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
              </select>
            </label>
            {direct.provider === 'custom' && (
              <label className="block">API 地址
                <input type="url" className="field mt-1" value={direct.base} placeholder="https://example.com/v1"
                  onChange={e => editDirect({ base: e.target.value, apiKey: '', model: '' })} />
              </label>
            )}
            <div>
              <label htmlFor="api-key">API Key</label>
              <div className="relative mt-1">
                <input id="api-key" type={visible ? 'text' : 'password'} autoComplete="off" className="field pr-10" value={direct.apiKey}
                  placeholder="输入模型服务商密钥" onChange={e => editDirect({ apiKey: e.target.value })} />
                <button type="button" aria-label={visible ? '隐藏密钥' : '显示密钥'} aria-pressed={visible}
                  className="absolute inset-y-0 right-0 grid w-10 place-items-center text-otter-muted aria-pressed:text-otter-accent"
                  onClick={() => setVisible(!visible)}><Icon name="eye" size={17} /></button>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-otter-muted">
                密钥在本机未加密保存。查词会按下方范围发送上下文，其他 AI 功能会发送相应文本，可能收费。请仅使用可信服务。
              </p>
            </div>
            <ModelSelect key={connectionVersion} config={direct} onChange={model => editDirect({ model })} />
            <div className="rounded-xl bg-otter-canvas p-3">
              <label className="font-semibold">上下文强度
                <select className="field mt-1" value={config.contextMode ?? 'smart'}
                  onChange={e => change({ contextMode: strengthOf(e.target.value) })}>
                  <option value="lean">精简 · 仅选词和原句</option>
                  <option value="smart">智能 · 前后各一句（默认）</option>
                  <option value="deep">深度 · 段落摘录</option>
                </select>
              </label>
              <p className="mt-2 text-xs leading-relaxed text-otter-muted">
                {config.contextMode === 'lean' ? '仅发送选词和原句。' :
                  '保存后允许将标题、站点、选词和原句，以及' +
                  (config.contextMode === 'deep' ? '当前段和前后段摘录' : '前后各一句') +
                  '发送给模型。也适用于已开启的悬浮翻译。'}
                更多上下文可能增加费用。请留意私密内容。
              </p>
            </div>
            {direct.provider === 'deepseek' && (
              saveState === 'edited' || !direct.apiKey.trim()
                ? <p className="text-xs text-otter-muted">保存设置后可查询此密钥的 API 余额。</p>
                : <DeepSeekBalance apiKey={direct.apiKey} />
            )}
            {direct.provider === 'openai' && (
              <p className="text-xs leading-relaxed text-otter-muted">
                API 与 ChatGPT 分开计费。查看
                <a className="text-otter-accent underline" target="_blank" rel="noreferrer"
                  href="https://platform.openai.com/settings/organization/billing">API 余额</a>
                或
                <a className="text-otter-accent underline" target="_blank" rel="noreferrer"
                  href="https://platform.openai.com/settings/organization/limits">使用限额</a>。
              </p>
            )}
          </>}

        </div>}
        {page === 'speech' && <section className="panel space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">英文朗读</h3>
            <button type="button" className="rounded-lg bg-otter-tint px-3 py-1 text-xs font-semibold text-otter-accent"
              onClick={() => {
                setError('')
                speakText('Otters hold paws so they do not drift apart.', speech, setError)
              }}>试听</button>
          </div>
          <div className="flex items-center gap-4">
            <select aria-label="朗读口音" className="field w-auto shrink-0"
              value={speech.lang} onChange={e => change({ speech: { ...speech, lang: e.target.value === 'en-GB' ? 'en-GB' : 'en-US' } })}>
              <option value="en-US">美式英语</option>
              <option value="en-GB">英式英语</option>
            </select>
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs">
              <span className="flex justify-between">语速 <strong>{speech.rate.toFixed(1)}×</strong></span>
              <input type="range" min="0.5" max="2" step="0.1" aria-label="朗读语速" className="w-full accent-otter-accent"
                value={speech.rate} onChange={e => change({ speech: { ...speech, rate: e.target.valueAsNumber } })} />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={speech.auto} className="accent-otter-accent"
              onChange={e => change({ speech: { ...speech, auto: e.target.checked } })} />
            划词后自动朗读
          </label>
          <p className="text-xs text-otter-muted">优先使用本机语音，实际口音取决于系统。部分语音可能联网。</p>
        </section>}
        {page === 'study' && <section className="panel space-y-3">
          <h3 className="text-sm font-semibold">学习计划 · FSRS</h3>
          <label className="flex items-center justify-between gap-2">每日数量
            <input type="number" min="1" max="100" step="1" aria-label="每日数量"
              className="field w-20 py-1.5" value={Number.isNaN(config.study.limit) ? '' : config.study.limit}
              onChange={e => change({ study: { ...config.study, limit: e.target.valueAsNumber } })} />
          </label>
          <p className="text-xs leading-relaxed text-otter-muted">复习和填空各 1–100 张。同一张卡当天到期重练不重复占用名额。</p>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="accent-otter-accent" checked={config.study.reviewMastered}
              onChange={e => change({ study: { ...config.study, reviewMastered: e.target.checked } })} />
            低频复习已掌握词汇
          </label>
          <p className="text-xs text-otter-muted">至少间隔 30 天，按最近复习或收藏时间计算。</p>
        </section>}
        {page === 'web' && <>
          <label className="panel flex items-center justify-between">双语阅读快捷键
            <select aria-label="双语阅读快捷键" className="rounded-lg bg-otter-canvas p-2" value={config.bilingualKey || 'B'} onChange={e=>change({bilingualKey:e.target.value})}>
              <option value="off">关闭</option>
              {[...'ABCDEFGHIJKMNPQRTUVWXYZ'].map(k=><option key={k} value={k}>Alt + Shift + {k}</option>)}
            </select>
          </label>
          <Toggle label="高亮已收藏词汇"
            description="橙色为生词，蓝色为学习中。自动匹配常见词形，悬浮查看本地词卡。进入视野时每页计一次，已掌握后停止高亮和计数。"
            checked={config.highlightEnabled} onChange={highlightEnabled => change({ highlightEnabled })} />
          {config.highlightEnabled && host && (
            <label className="flex cursor-pointer items-center gap-2 px-2 text-xs text-otter-muted">
              <input type="checkbox" className="accent-otter-accent"
                checked={config.excludedHosts.includes(host)}
                onChange={e => change({ excludedHosts: e.target.checked
                  ? [...config.excludedHosts, host] : config.excludedHosts.filter(h => h !== host) })} />
              <span className="break-all">在 {host} 停用高亮</span>
            </label>
          )}
          <Toggle label="悬浮翻译"
            description={mode === 'browser' ? '悬浮查看未高亮单词的译文' : '按上下文强度自动发送未高亮的单词和语境，可能收费'}
            checked={hoverTranslateEnabled} onChange={value => change({ hoverTranslateEnabled: value })} />
        </>}
        {page === 'cache' && mode === 'browser' && <div className="panel space-y-3">
          <p>解释后自动收藏和解释缓存仅用于模型直连。浏览器内置翻译仍可手动收藏。</p>
          <button type="button" className="text-otter-accent" onClick={() => setPage('translation')}>前往翻译方式 →</button>
        </div>}
        {page === 'cache' && mode === 'direct' && <>
          <Toggle label="解释后自动收藏" description="点击「解释」后保存选词、释义、原句和来源。悬浮和无痕窗口除外。"
            checked={config.autoSaveOnExplain} onChange={value => change({ autoSaveOnExplain: value })} />
          <div className="panel space-y-2">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-sm">解释缓存</strong>
              <button type="button" className="text-xs font-medium text-otter-accent hover:underline"
                onClick={async () => {
                  try {
                    await chrome.storage.local.remove(EXPLANATION_CACHE)
                    setCleared(true)
                    window.setTimeout(() => setCleared(false), 2000)
                  } catch {
                    setError('清除缓存失败，请重试')
                  }
                }}>{cleared ? '已清除' : '清除缓存'}</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label>有效期（天）
                <input className="field mt-1" type="number" min={1} max={maxCache.days} step={1} required
                  value={Number.isNaN(cache.days) ? '' : cache.days}
                  onChange={e => change({ cache: { ...cache, days: e.target.valueAsNumber } })} />
              </label>
              <label>最多保留（条）
                <input className="field mt-1" type="number" min={1} max={maxCache.limit} step={1} required
                  value={Number.isNaN(cache.limit) ? '' : cache.limit}
                  onChange={e => change({ cache: { ...cache, limit: e.target.valueAsNumber } })} />
              </label>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-otter-muted">1–{maxCache.days} 天，1–{maxCache.limit} 条</span>
              <button type="button" className="text-otter-accent hover:underline"
                onClick={() => change({ cache: defaultCache })}>恢复默认</button>
            </div>
            <p className="text-xs leading-relaxed text-otter-muted">保存后按新设置保留最近的解释，不影响已收藏的词汇。</p>
          </div>
        </>}
      </main>
      {!(page === 'cache' && mode === 'browser') && <footer className="shrink-0 border-t border-otter-border px-4 py-2.5">
        {error && <p role="alert" className="mb-2 text-otter-danger">{error}</p>}
        <button type="button" disabled={saving} onClick={apply} className="primary w-full py-2.5" aria-live="polite">
          {saving ? '保存中…' : saveState === 'saved' ? '已保存' : '保存设置'}
        </button>
      </footer>}
    </div>
  )
}
