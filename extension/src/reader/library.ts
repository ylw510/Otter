import type { Word } from '../types'

export type StoryInput = {
  url: string
  title: string
  site: string
  text: string
  level: string
  total: number
  unfamiliar: number
  truncated: boolean
}
export type StoryInfo = Omit<StoryInput, 'text'> & {
  id: string
  position: number
  progress: number
  saved: number
  days: Record<string, number>
}
export type Story = StoryInfo & { text: string }
export type Labels = { book: string; tags: string[] }
export type LibraryRequest =
  | { action: 'save'; story: StoryInput }
  | { action: 'list' }
  | { action: 'open' | 'remove'; id: string }
  | { action: 'progress'; id: string; position: number; progress: number; seconds: number }
  | { action: 'labels'; id: string; labels: Labels }
export type LibraryResult = { list?: StoryInfo[]; story?: Story; id?: string }

export function cleanLabels({ book, tags }: Labels) {
  const clean = (v: string) => v.trim().slice(0, 40)
  return { book: clean(book), tags: [...new Set(tags.map(clean).filter(Boolean))].slice(0, 12) }
}

export function validateStory(s: Story) {
  const integer = (v: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= 0 && v <= max
  if (
    !/^[a-z0-9-]{1,80}$/i.test(s.id) ||
    !/^https?:\/\//i.test(s.url) ||
    !s.text.trim() ||
    s.text.length > 100000 ||
    !integer(s.position, 100000) ||
    !integer(s.progress, 100) ||
    !integer(s.saved) ||
    !integer(s.total) ||
    !integer(s.unfamiliar) ||
    ![s.title, s.site, s.level].every((v) => typeof v === 'string') ||
    !s.days || typeof s.days !== 'object' || Array.isArray(s.days) ||
    !Object.entries(s.days).every(([day, n]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && integer(n))
  ) {
    throw new Error('文章或进度无效')
  }
  return s
}

export async function library(payload: LibraryRequest): Promise<LibraryResult> {
  const reply = await chrome.runtime.sendMessage({ type: 'LIBRARY', payload })
  if (!reply || reply.error) throw new Error(reply?.error || '无法访问阅读库')
  return reply
}

export function readingTime(s: StoryInfo) {
  const seconds = Object.values(s.days).reduce((a, b) => a + b, 0)
  return seconds < 60 ? seconds + ' 秒' : Math.floor(seconds / 60) + ' 分钟'
}

export function storyCards(s: StoryInfo, words: Word[]) {
  return words.filter((w) => w.source_url === s.url)
}

export function splitStory(text: string) {
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' })
  let index = 0
  return text
    .split(/\n+/)
    .map((line) =>
      [...segmenter.segment(line.trim())]
        .filter((s) => s.segment.trim())
        .map(({ segment }) => ({ text: segment, index: index++ })),
    )
    .filter((p) => p.length)
}
