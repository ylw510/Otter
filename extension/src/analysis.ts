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
  const domain = field(data.domain).slice(0, 28)
  const translation = field(data.translation)
  const other = field(data.other)
  return [field(data.pos), meaning].filter(Boolean).join(' ') + (context ? separator + context : '') +
    (domain ? '\n领域：' + domain : '') + (translation && translation !== meaning ? '\n原句翻译：' + translation : '') +
    (other ? '\n其他常见含义：' + other : '')
}

export function splitSummary(text: string) {
  const [main, ...details] = text.split(/\n(?=领域：|原句翻译：|其他常见含义：)/)
  const index = main.indexOf(separator)
  const result: { meaning: string; context: string; domain?: string; translation?: string; other?: string } =
    index < 0 ? { meaning: main, context: '' } :
      { meaning: main.slice(0, index), context: main.slice(index + separator.length) }
  for (const line of details) {
    if (line.startsWith('领域：')) result.domain = line.slice(3)
    if (line.startsWith('原句翻译：')) result.translation = line.slice(5)
    if (line.startsWith('其他常见含义：')) result.other = line.slice(7)
  }
  return result
}
