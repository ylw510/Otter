import { host } from './host'
import { useState } from 'react'
import { inflectionIndex } from '../src/background/inflections'
import { analyzeReading, parseLevels } from '../src/readingLevel'
import { SaveStory, Shelf } from '../src/reader/Shelf'
import { saveWord } from '../src/utils/storage'
import type { Word } from '../src/types'

function sourceHost(value: string) {
  try {
    const url = new URL(value)
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url.hostname
  } catch {
    /* incomplete input */
  }
  return ''
}

type Report = ReturnType<typeof analyzeReading>
export function Reading({ words }: { words: Word[] }) {
  const [draft, edit] = useState(() => host.takeArticle())
  const [title, rename] = useState('')
  const [url, link] = useState('')
  const [report, show] = useState<Report>()
  const [notice, notify] = useState('')
  const [adding, toggle] = useState(!!draft)
  const [local, resetLocal] = useState(() => 'https://otter.invalid/reading/' + crypto.randomUUID())
  const source = url.trim() || local
  const site = source === local ? '本机阅读' : sourceHost(source)
  async function analyze() {
    try {
      const [forms, levels] = await Promise.all([
        inflectionIndex(),
        fetch('/reading/levels.txt').then((r) => r.text()),
      ])
      const result = analyzeReading(draft, words, forms, parseLevels(levels))
      if (!result.total) throw new Error('请输入英文正文')
      show(result)
      notify('')
    } catch (error) {
      notify((error as Error).message)
    }
  }

  return (
    <section className="space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">阅读中心</h2>
        <button
          className="primary"
          onClick={() => {
            if (!adding && report) {
              resetLocal('https://otter.invalid/reading/' + crypto.randomUUID())
              edit('')
              rename('')
              link('')
              show(undefined)
              notify('')
            }
            toggle(!adding)
          }}
        >
          {adding ? '回到阅读库' : '＋ 添加文章'}
        </button>
      </div>
      {adding ? (
        <>
          <input
            className="field"
            placeholder="文章标题（选填）"
            value={title}
            onChange={(e) => rename(e.target.value)}
          />
          <input
            className="field"
            placeholder="原文链接（选填）"
            value={url}
            onChange={(e) => link(e.target.value)}
          />
          <textarea
            className="field"
            rows={7}
            placeholder="粘贴英文正文，最多十万字符"
            value={draft}
            maxLength={100000}
            onChange={(e) => {
              edit(e.target.value)
              show(undefined)
            }}
          />
          <button className="primary w-full" disabled={!draft.trim() || !site} onClick={analyze}>
            本机分析阅读难度
          </button>
          {!site && <p>请输入不含账号和密码的 HTTP 或 HTTPS 地址，或留空。</p>}
          {notice && <p role="status">{notice}</p>}
          {report && (
            <>
              <section className="panel space-y-3">
                <h3 className="text-base font-bold">
                  {report.level || '暂未分级'} · {report.total} 词 · 约 {report.minutes} 分钟
                </h3>
                <p>
                  已收藏 {report.saved} 词，预计生词 {report.unfamiliar} 个
                </p>
                <p>
                  {report.counts
                    .map((count, i) => ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'][i] + ' ' + count)
                    .join(' · ')}
                </p>
                {site ? (
                  <SaveStory
                    key={source + draft.length}
                    story={{
                      url: source,
                      site,
                      text: draft.trim(),
                      title: title.trim() || draft.trim().slice(0, 42),
                      total: report.total,
                      level: report.level || '',
                      unfamiliar: report.unfamiliar,
                      truncated: false,
                    }}
                  />
                ) : (
                  <p>请填写 HTTP 或 HTTPS 链接，或留空</p>
                )}
              </section>
              {[...report.focus, ...report.advanced].map((term) => (
                <div className="panel" key={term.word}>
                  <strong>
                    {term.word} · {term.count} 次
                  </strong>{' '}
                  {term.meaning || term.band}
                  <p className="my-2">{term.sentence}</p>
                  {site && !term.mastery && (
                    <button
                      className="chip"
                      onClick={async () => {
                        try {
                          await saveWord({
                            word: term.word,
                            sentence: term.sentence,
                            source_url: source,
                            source_site: site,
                            source_title: title,
                          })
                          notify('已收藏 ' + term.word)
                        } catch (error) {
                          notify((error as Error).message)
                        }
                      }}
                    >
                      收藏单词和原句
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
        </>
      ) : (
        <Shelf words={words} />
      )}
    </section>
  )
}
