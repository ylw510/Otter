import { strengthOf } from '../explainContext'
import { topics } from '../analysis'
import type { AppConfig } from '../config/appConfig'
import type { ExplainRequest, Message, SentenceTask, RewriteRequest } from '../types'
import { saveVocabulary } from './database'
import { explainOnce } from './explanationCache'
import { createDirectClient } from './directClient'

export async function handleTranslation(cfg: AppConfig, message: Message, incognito = false) {
  if (message.hover && !cfg.hoverTranslateEnabled) throw new Error('悬浮翻译已关闭')
  if (cfg.translationMode === 'browser') {
    if (message.type === 'EXPLAIN_TEXT') throw new Error('已切换到浏览器翻译，请重新选词')
    if (message.type === 'LESSON') throw new Error('请先在设置中启用模型直连')
    if (message.type === 'COACH_SENTENCE') throw new Error('AI 批改需要在设置中启用模型直连')
    if (message.type === 'TRANSLATE_PARAGRAPH') throw new Error('翻译方式已改变，请重新开启双语阅读')
    throw new Error('英文改写需要在 Otter 设置中选择「模型直连」')
  }
  const client = createDirectClient(cfg.direct, incognito)
  try {
    if (message.type === 'LESSON') return await client.lesson(message.payload as import('../reader/lessons').Lesson)
    if (message.type === 'COACH_SENTENCE') return await client.coach(message.payload as SentenceTask)
    if (message.type === 'TRANSLATE_PARAGRAPH') {
      if (incognito) throw new Error('无痕窗口不支持双语阅读')
      return await client.paragraph(message.payload as string)
    }
    if (message.type === 'EXPLAIN_TEXT') {
      const input = { ...message.payload as ExplainRequest }
      if (input.context && input.context.mode !== 'lean') {
        const expanded = input.more && (input.refresh || input.topic) && !message.hover && input.context.mode === 'deep'
        if (incognito || (message.hover && !cfg.contextAccepted) ||
            (!expanded && input.context.mode !== strengthOf(cfg.contextMode))) {
          input.context = { mode: 'lean' }
        }
      }
      if (input.topic !== undefined && (message.hover || typeof input.topic !== 'string' || !Object.hasOwn(topics, input.topic))) {
        throw new Error('无效的深度解析请求')
      }
      if (incognito) return await client.explain(input)
      const result = await explainOnce(cfg.direct, input, () => client.explain(input))
      // A hover and a click may share a request. Only the click carries the page source.
      if (input.topic || input.refresh || !cfg.autoSaveOnExplain || message.hover || !message.source || !result.explanation.trim()) return result
      try {
        const saved = await saveVocabulary({
          preserveExisting: true,
          ...message.source, word: input.text, sentence: input.sentence, explanation: result.explanation,
        })
        const changed = saved.explanation && saved.explanation !== result.explanation
        return { ...result, saved: true, ...(changed ? { needsUpdate: true } : {}) }
      } catch {
        // Keep the explanation visible and allow a manual retry without another API request.
        return { ...result, saved: false }
      }
    }
    return await client.rewrite(message.payload as RewriteRequest)
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') throw new Error('请求超时，请稍后重试', { cause: error })
    if (error instanceof TypeError) {
      throw new Error('无法连接模型服务，请检查网络和 API 地址', { cause: error })
    }
    throw error
  }
}
