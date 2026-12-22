import { mobile } from '../platform'
import type { Word } from '../types'
import { wordMeaning } from '../utils/wordMeaning'

const columns = ['词汇', '释义', '原句', '来源', '词书', '标签']
export const formats = ['CSV', 'Markdown', 'Anki'] as const
export type Format = (typeof formats)[number]
const line = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim()
const csv = (s: string) => '"' + (/^[\s\p{Cc}]*[=+@-]/u.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
const md = (s: string) =>
  line(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replace(/[\\|[\]*_`]/g, '\\$&')

export function formatCards(cards: Word[], format: Format) {
  const rows = cards.map((w) => [
    w.word,
    wordMeaning(w),
    w.sentence || '',
    w.source_url || '',
    w.book || '',
    (w.tags || []).join(', '),
  ])
  if (format === 'CSV') return '\ufeff' + [columns, ...rows].map((r) => r.map(csv).join(',')).join('\r\n')
  if (format === 'Markdown')
    return [columns, columns.map(() => '---'), ...rows].map((r) => '| ' + r.map(md).join(' | ') + ' |').join('\n')
  return [
    '#separator:tab',
    '#html:false',
    '#tags column:3',
    ...rows.map(([term, meaning, sentence, url, book], i) =>
      [
        line(term),
        line([meaning, sentence, url].filter(Boolean).join(' · ')),
        [book, ...(cards[i].tags ?? [])]
          .filter(Boolean)
          .map((t) => t.replace(/\s+/g, '_'))
          .join(' '),
      ].join('\t'),
    ),
  ].join('\n')
}

export function download(data: string | Blob, name: string) {
  if (mobile) {
    void mobile.download(data, name).catch(e => alert(e.message))
    return
  }
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(
    typeof data === 'string' ? new Blob([data], { type: 'text/plain;charset=utf-8' }) : data,
  )
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 30000)
}
