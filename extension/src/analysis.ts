export const topics = {
  collocations: '常用搭配',
  etymology: '词根与词源',
  synonyms: '近义词辨析',
  examples: '更多例句',
  memory: '记忆技巧',
  lemma: '词形还原',
  family: '词族关联',
  register: '语气分析',
  phrase: '短语识别',
} as const

export type Topic = keyof typeof topics

// Keep SQLite, search, editing and backups compatible with existing text explanations.
const separator = '\n当前语境：'

export function formatSummary(reply: string) {
  const text = reply.replace(/^```(?:json)?\s*|\s*```$/gi, '').trim()
  if (!text) throw new Error('模型未返回释义，请重试')
  if (!text.startsWith('{')) return text
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('模型返回的释义不完整，请重试')
  }
  const field = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  const meaning = field(data.meaning)
  if (!meaning) throw new Error('模型未返回释义，请重试')
  const context = field(data.context)
  return [field(data.pos), meaning].filter(Boolean).join(' ') + (context ? separator + context : '')
}

export function splitSummary(text: string) {
  const index = text.indexOf(separator)
  return index < 0 ? { meaning: text, context: '' } :
    { meaning: text.slice(0, index), context: text.slice(index + separator.length) }
}
