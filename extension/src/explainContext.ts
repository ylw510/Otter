import type { ContentPreferences, ExplainRequest } from './types'

export const strengths = { lean: '精简', smart: '智能', deep: '深度' } as const
export type Strength = keyof typeof strengths
export const domains = ['软件开发', '金融', '医学', '法律', '学术', '商业', '日常生活'] as const
export type Passage = {
  title?: string
  site?: string
  before?: string
  after?: string
  previousParagraph?: string
  nextParagraph?: string
}
export type Evidence = {
  mode: Strength
  title?: string
  site?: string
  previous?: string
  next?: string
  before?: string
  after?: string
}
export const strengthOf = (s: unknown): Strength => (s === 'deep' || s === 'lean' ? s : 'smart')
const clean = (s?: string) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '')

function adjacent(text: string, previous: boolean) {
  const parts = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)]
  return clean(parts.at(previous ? -1 : 0)?.segment)
}

export function evidence(mode: Strength, page: Passage): Evidence {
  if (mode === 'lean') return { mode }
  const before = clean(page.before)
  const after = clean(page.after)
  const prev = clean(page.previousParagraph)
  const next = clean(page.nextParagraph)
  const metadata = { title: clean(page.title).slice(0, 180), site: clean(page.site).slice(0, 100) }
  if (mode === 'smart')
    return {
      mode,
      ...metadata,
      previous: adjacent(before || prev, true).slice(-360),
      next: adjacent(after || next, false).slice(0, 360),
    }
  return {
    mode,
    ...metadata,
    before: before.slice(-800),
    after: after.slice(0, 800),
    previous: prev.slice(-480),
    next: next.slice(0, 480),
  }
}

export function requestContext(prefs: ContentPreferences, page: Passage, action: 'click' | 'hover' | 'more') {
  const more = action === 'more'
  const mode = more ? 'deep' : strengthOf(prefs.contextMode)
  if (mode === 'lean' || chrome.extension?.inIncognitoContext) return evidence('lean', page)
  if (more || !prefs.contextAccepted) {
    if (action === 'hover') return evidence('lean', page)
    const scope = mode === 'deep' ? '当前段和相邻段落的限长摘录' : '前后各一句'
    const ok = window.confirm(
      strengths[mode] +
        '解释会将标题、站点和' +
        scope +
        '随选词和原句发送给模型，可能收费。仅本次允许？\n取消后' +
        (more ? '保留现有解释。' : '仅发送选词和原句。可在设置 → 翻译方式保存常用范围。'),
    )
    if (!ok) return more ? undefined : evidence('lean', page)
  }
  return evidence(mode, page)
}

// Local signals are hints. The model resolves the actual sense from the sentence.
const signals = [
  /\b(?:sdk|api|compiler|github actions|debugger|codebase|source code|javascript|typescript|python|runtime|repository|pull request|software|npm|function call)\b|\bc\+\+|软件开发|代码库/i,
  /\b(?:dividend|bonds?|stock market|equity|mortgage|interest rates?|portfolio|securities|investors?)\b|金融|股市/i,
  /\b(?:patients?|symptoms?|diagnosis|clinical|surgery|physician|medication|stomach|abdominal)\b|临床|医学/i,
  /\b(?:plaintiff|court|lawsuit|statute|defendant|legislation|litigation)\b|诉讼|法庭/i,
  /\b(?:researchers?|methodology|peer review|hypothesis|scholarly|dissertation)\b|学术|论文/i,
  /\b(?:marketing|sales|revenue|business|customers?|supply chain|merger)\b|营销|商业/i,
  /\b(?:librarian|bookshelves|public library|borrow books|library card|dinner|groceries)\b|图书馆/i,
]
function inferDomain(sentence: string, ctx?: Evidence) {
  for (const part of [sentence, [ctx?.before, ctx?.after, ctx?.previous, ctx?.next].join(' '), ctx?.title]) {
    if (!part) continue
    const matches = domains.filter((_, i) => signals[i].test(part))
    if (matches.length === 1) return matches[0]
    if (matches.length) break
  }
}

// The cache and the model use the same bounded, allow-listed data. No URL or control flags.
export function modelInput(req: ExplainRequest) {
  const { text, context: c } = req
  const sentence = req.sentence?.slice(0, 5000)
  const input: Record<string, string> = { text }
  if (sentence) input.sentence = sentence
  if (c && (c.mode === 'smart' || c.mode === 'deep')) {
    const deep = c.mode === 'deep'
    input.pageTitle = clean(c.title).slice(0, 180)
    input.site = clean(c.site).slice(0, 100)
    if (deep) {
      input.paragraphBefore = clean(c.before).slice(-800)
      input.paragraphAfter = clean(c.after).slice(0, 800)
      input.previousParagraph = clean(c.previous).slice(-480)
      input.nextParagraph = clean(c.next).slice(0, 480)
    } else {
      input.previousSentence = clean(c.previous).slice(-360)
      input.nextSentence = clean(c.next).slice(0, 360)
    }
    for (const key of Object.keys(input)) if (!input[key]) delete input[key]
  }
  if (req.domain && domains.some((d) => d === req.domain)) input.domain = req.domain
  else {
    const hint = inferDomain(input.sentence ?? '', {
      mode: c?.mode ?? 'lean',
      title: input.pageTitle,
      previous: input.previousParagraph || input.previousSentence,
      next: input.nextParagraph || input.nextSentence,
      before: input.paragraphBefore,
      after: input.paragraphAfter,
    })
    if (hint) input.domainHint = hint
  }
  return input
}
