type LanguagePair = { sourceLanguage: string; targetLanguage: string }
type Translator = { translate(text: string, options: { signal: AbortSignal }): Promise<string> }
type TranslatorApi = {
  availability(pair: LanguagePair): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>
  create(options: LanguagePair & {
    signal: AbortSignal
    monitor(monitor: EventTarget): void
  }): Promise<Translator>
}

const pair = { sourceLanguage: 'en', targetLanguage: 'zh' }
const unsupported = '当前浏览器或网页不支持内置英译中，请在 Otter 设置中切换翻译方式'
const activate = '请先选中英文，点击「翻译」启用浏览器语言包'
let session: Promise<Translator> | undefined

async function createSession(onProgress?: (text: string) => void) {
  const api = (globalThis as typeof globalThis & { Translator?: TranslatorApi }).Translator
  if (!api?.availability || !api.create) throw new Error(unsupported)
  // Some Chromium builds expose the API but never resolve availability.
  let timer: ReturnType<typeof setTimeout> | undefined
  const status = await Promise.race([
    api.availability(pair).catch(() => 'unavailable'),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('浏览器翻译未响应，请重试或切换翻译方式')), 4000)
    }),
  ]).finally(() => clearTimeout(timer))
  if (status === 'unavailable') throw new Error(unsupported)
  if (status !== 'available') {
    if (!onProgress) throw new Error(activate)
    onProgress('正在准备英译中语言包…')
  }
  const controller = new AbortController()
  const downloadTimer = setTimeout(() => controller.abort(), 120000)
  try {
    return await api.create({
      ...pair,
      signal: controller.signal,
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', event => {
          const percent = Math.round((event as ProgressEvent).loaded * 100)
          onProgress?.(percent < 100 ? `正在下载语言包 ${percent}%` : '正在翻译…')
        })
      },
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'NotAllowedError') throw new Error(activate, { cause: error })
    if (error instanceof Error && error.name === 'NotSupportedError') throw new Error(unsupported, { cause: error })
    throw new Error('语言包准备失败，请检查网络和可用空间后重试', { cause: error })
  } finally {
    // Aborting after creation would destroy the cached translator.
    clearTimeout(downloadTimer)
  }
}

// Translator is a Window API. The first download must follow a click in this document.
export async function translateInBrowser(text: string, onProgress?: (text: string) => void) {
  session ??= createSession(onProgress).catch(error => {
    session = undefined
    throw error
  })
  const translator = await session
  try {
    const result = (await translator.translate(text, { signal: AbortSignal.timeout(15000) })).trim()
    if (!result) throw new Error()
    return result
  } catch (error) {
    if (error instanceof Error && error.name === 'QuotaExceededError') throw new Error('选中文本过长，请分段翻译', { cause: error })
    session = undefined
    throw new Error('浏览器翻译失败，请重试或切换翻译方式', { cause: error })
  }
}
