import { tappedTerm } from './touch'
import type { PhraseMatch } from '../phrases'
import { mobile } from '../platform'
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { ReadingPreferences } from '../popup/readingPreferences'
import { useStudy } from '../popup/useStudy'
import { saveWord } from '../utils/storage'
import { wordMeaning } from '../utils/wordMeaning'
import { speakText } from '../utils/speakText'
import { inflectionIndex, variants } from '../background/inflections'
import { vocabularyMatcher } from '../content/vocabularyMatcher'
import { translateInBrowser } from '../content/browserTranslator'
import { ParagraphTranslator } from '../content/paragraphTranslator'
import { STORAGE_KEYS } from '../constants'
import { library, splitStory, type Story } from './library'
import { Explanation } from '../Explanation'
import { requestContext, type Evidence, type Passage } from '../explainContext'
import { Quiz } from './Quiz'
import mascot from '../../icons/icon48.png'
import type { Word } from '../types'
import './reader.css'

export function Reader({ id }: { id: string }) {
  const [story, setStory] = useState<Story>()
  const [error, setError] = useState('')
  const { words, preferences, loading, error: dbError } = useStudy()
  useEffect(() => {
    void library({ action: 'open', id })
      .then((r) => setStory(r.story))
      .catch((e) => setError(e.message))
  }, [id])
  return (
    <ReadingPreferences.Provider value={preferences}>
      {story && !loading ? (
        <Page story={story} words={words} />
      ) : (
        <p className="p-8">{error || dbError || '正在打开文章…'}</p>
      )}
    </ReadingPreferences.Provider>
  )
}

type Translation = '英文' | '双语' | '点译'
type Line = { text: string; index: number }
type LookupItem = { phrase?: PhraseMatch; text: string; sentence: string; meaning?: string; index: number }

function nearbyLines(paragraphs: Line[][], index: number): Passage {
  const n = paragraphs.findIndex(p => p.some(l => l.index === index))
  const i = paragraphs[n].findIndex(l => l.index === index)
  const join = (lines?: Line[]) => lines?.map(l => l.text).join('')
  return { before: join(paragraphs[n].slice(0, i)), after: join(paragraphs[n].slice(i + 1)),
    previousParagraph: join(paragraphs[n - 1]), nextParagraph: join(paragraphs[n + 1]) }
}

function Page({ story, words }: { story: Story; words: Word[] }) {
  const { speech, translationMode } = useContext(ReadingPreferences)
  const paragraphs = useMemo(() => {
    const parts = story.text.trim().split('\n')
    if (parts.length > 1 && parts[0].trim() === story.title.trim()) parts.shift()
    return splitStory(parts.join('\n'))
  }, [story.text, story.title])
  const lines = useMemo(() => paragraphs.flat(), [paragraphs])
  const [current, select] = useState(Math.min(lines.length - 1, story.position))
  const [progress, setProgress] = useState(story.progress)
  const [playing, play] = useState(false)
  const [customRate, setRate] = useState<number>()
  const rate = customRate ?? speech.rate
  const [loop, repeat] = useState(false)
  const [pause, pauseAfter] = useState(false)
  const [hidden, hide] = useState(false)
  const [display, switchTo] = useState<Translation>('英文')
  const [approved, approve] = useState(false)
  const translation = display === '双语' && translationMode === 'direct' && !approved ? '英文' : display
  useEffect(() => {
    const reset = (changes: Record<string, unknown>) => {
      if (STORAGE_KEYS.direct in changes || STORAGE_KEYS.translationMode in changes) {
        approve(false)
        switchTo('英文')
      }
    }
    chrome.storage.onChanged.addListener(reset)
    return () => chrome.storage.onChanged.removeListener(reset)
  }, [])
  const session = useMemo(() => createSession(translationMode), [translationMode])
  const [seek, seekTo] = useState(0)
  const [error, report] = useState('')
  const [quiz, showQuiz] = useState(false)
  const [lookup, show] = useState<LookupItem>()
  const [forms, setForms] = useState(new Map<string, string[]>())
  const [paper, style] = useState(() => localStorage.otterPaper || '跟随')
  const [size, font] = useState(() => Number(localStorage.otterFont) || 21)
  const [width, resize] = useState(() => Number(localStorage.otterWidth) || 740)
  const [spacing, space] = useState(() => Number(localStorage.otterLeading) || 1.95)
  const position = useRef(current)
  // Centering a chosen sentence must not be interpreted as manual scrolling.
  const centeredAt = useRef<number | null>(null)
  const centerSentence = useCallback((i: number) => {
    const line = document.getElementById('line-' + i)
    if (!line) return
    line.scrollIntoView({ block: 'center', behavior: 'instant' })
    centeredAt.current = window.scrollY
  }, [])
  const reached = useRef(story.progress)
  const active = useRef(false)

  const match = useMemo(
    () =>
      vocabularyMatcher(
        words.flatMap((w) =>
          w.mastery === 'mastered'
            ? []
            : [{ word: w.word, id: w.id, mastery: w.mastery, forms: variants(w.word, forms) }],
        ),
      ),
    [words, forms],
  )
  const cards = useMemo(() => new Map(words.map((w) => [w.id, w])), [words])
  useEffect(() => {
    localStorage.otterPaper = paper
    localStorage.otterFont = size
    localStorage.otterWidth = width
    localStorage.otterLeading = spacing
  }, [paper, size, spacing, width])
  useEffect(() => {
    document.title = story.title + ' · Otter'
    void inflectionIndex()
      .then(setForms)
      .catch(() => {})
    let last = Date.now()
    let elapsed = 0
    let saved = story.position
    let highest = story.progress
    function persist() {
      const now = Date.now()
      if (active.current) elapsed += Math.min(16000, now - last)
      last = now
      active.current = !document.hidden && document.hasFocus()
      const seconds = Math.max(0, Math.floor(elapsed / 1000))
      if (seconds && !reached.current) {
        reached.current = 1
        setProgress(1)
      }
      if (!seconds && saved === position.current && highest === reached.current) return
      saved = position.current
      highest = reached.current
      elapsed -= seconds * 1000
      void library({ action: 'progress', id: story.id, position: saved, progress: highest, seconds }).catch((e) =>
        report(e.message),
      )
    }
    active.current = !document.hidden && document.hasFocus()
    const timer = setInterval(persist, 10000)
    const cleanup = new AbortController()
    for (const event of ['blur', 'focus', 'pagehide', 'visibilitychange'])
      window.addEventListener(event, persist, { signal: cleanup.signal })
    return () => {
      clearInterval(timer)
      cleanup.abort()
      persist()
      if (mobile) mobile.stop()
      else window.speechSynthesis?.cancel()
    }
  }, [story])
  useEffect(() => {
    let scrolling = 0
    function update() {
      if (playing || hidden) return
      clearTimeout(scrolling)
      if (centeredAt.current === window.scrollY) return
      centeredAt.current = null
      scrolling = window.setTimeout(() => {
        const nodes = document.querySelectorAll<HTMLElement>('[data-line]')
        const end = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 6
        let i = 0
        let hi = nodes.length
        while (i + 1 < hi) {
          const mid = Math.floor((i + hi) / 2)
          if (nodes[mid].getBoundingClientRect().top <= innerHeight * 0.34) i = mid
          else hi = mid
        }
        position.current = i
        select(i)
        reached.current = Math.max(
          reached.current,
          end ? 100 : Math.min(99, Math.round(((i + 1) / lines.length) * 100)),
        )
        setProgress(reached.current)
      }, 180)
    }
    window.addEventListener('scroll', update)
    return () => {
      window.removeEventListener('scroll', update)
      clearTimeout(scrolling)
    }
  }, [playing, hidden, lines.length])
  useEffect(() => {
    if (story.position) centerSentence(story.position)
  }, [story, centerSentence])
  const go = useCallback(
    (i: number) => {
      position.current = i
      select(i)
      reached.current = Math.max(reached.current, Math.min(99, Math.ceil(((i + 1) * 100) / lines.length)))
      setProgress(reached.current)
    },
    [lines.length],
  )
  const finish = useCallback(() => {
    reached.current = 100
    setProgress(100)
    void library({
      action: 'progress',
      id: story.id,
      position: position.current,
      progress: 100,
      seconds: 0,
    }).catch((e) => report(e.message))
  }, [story.id])
  useEffect(() => {
    if (!playing) return
    let cancelled = false
    function read(i: number) {
      if (cancelled) return
      go(i)
      if (!hidden) document.getElementById('line-' + i)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      speakText(
        lines[i].text,
        { ...speech, rate },
        (msg) => {
          report(msg)
          play(false)
        },
        () => {
          if (cancelled) return
          if (loop) read(i)
          else if (i === lines.length - 1) {
            play(false)
            finish()
          } else if (pause) {
            go(i + 1)
            play(false)
          } else read(i + 1)
        },
      )
    }
    const timer = setTimeout(() => read(position.current), 0)
    return () => {
      clearTimeout(timer)
      cancelled = true
      if (mobile) mobile.stop()
      else window.speechSynthesis?.cancel()
    }
  }, [playing, seek, rate, speech, lines, hidden, loop, pause, go, finish])
  function jump(i: number) {
    go(i)
    seekTo((v) => v + 1)
    if (!hidden) centerSentence(i)
  }
  const selection = useCallback((container: Element) => {
    const range = window.getSelection()
    const text = range?.toString().trim()
    if (!range?.rangeCount || !text || text.length > 240 || !container.contains(range.anchorNode)) return
    const line = range.getRangeAt(0).startContainer.parentElement?.closest<HTMLElement>('[data-line]')
    if (!line || !line.contains(range.getRangeAt(0).startContainer)) return
    play(false)
    const index = Number(line.dataset.line)
    show({ text, index, sentence: lines[index].text.trim() })
  }, [lines])
  useEffect(() => {
    if (!mobile || hidden) return
    let timer = 0
    const changed = () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        const body = document.querySelector('.prose-body')
        if (body) selection(body)
      }, 240)
    }
    document.addEventListener('selectionchange', changed)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('selectionchange', changed)
    }
  }, [selection, hidden])
  const original = useMemo(
    () =>
      paragraphs.map((p) =>
        p.map((line: Line) => {
          let offset = 0
          const parts = []
          for (const hit of match(line.text)) {
            const word = cards.get(hit.ids[0])!
            parts.push(
              line.text.slice(offset, hit.start),
              <mark
                key={hit.start}
                tabIndex={0}
                data-level={word.mastery}
                data-word-id={mobile ? hit.ids.join(' ') : undefined}
                onMouseEnter={() => show({ text: word.word, index: line.index, meaning: wordMeaning(word), sentence: line.text.trim() })}
                onFocus={() => show({ text: word.word, index: line.index, meaning: wordMeaning(word), sentence: line.text.trim() })}
              >
                {line.text.slice(hit.start, hit.end)}
              </mark>,
            )
            offset = hit.end
          }
          return [...parts, line.text.slice(offset)]
        }),
      ),
    [paragraphs, match, cards],
  )
  const seen = useRef(new Set<string>())
  useEffect(() => {
    if (!mobile || hidden) return
    const observer = new IntersectionObserver(entries => {
      const ids = new Set<string>()
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        for (const id of entry.target.getAttribute('data-word-id')?.split(' ') ?? []) {
          if (!seen.current.has(id)) {
            seen.current.add(id)
            ids.add(id)
          }
        }
      }
      if (ids.size) void chrome.runtime.sendMessage({ type: 'RECORD_ENCOUNTERS', ids: [...ids] })
        .then(result => { if (result?.error) report(result.error) })
    })
    document.querySelectorAll('mark[data-word-id]').forEach(node => observer.observe(node))
    return () => observer.disconnect()
  }, [hidden, original])
  return (
    <main className="reader" data-paper={paper}>
      <header className="reader-nav">
        <a href="./index.html#library" target="_blank" rel="noreferrer">
          <img src={mascot} width="25" alt="" />
          阅读库
        </a>
        <div className="flex gap-1">
          {(['英文', '双语', '点译'] as const).map((t) => (
            <button
              key={t}
              disabled={hidden}
              aria-pressed={translation === t}
              onClick={() => {
                if (
                  t === '双语' &&
                  translationMode === 'direct' &&
                  !confirm('将逐段向模型发送进入视野的英文，可能收费。继续吗？')
                )
                  return
                approve(t === '双语' && translationMode === 'direct')
                switchTo(t)
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <details className="relative">
          <summary className="cursor-pointer font-bold">Aa 排版</summary>
          <div className="reader-sheet">
            <label>
              主题{' '}
              <select value={paper} onChange={(e) => style(e.target.value)}>
                {['跟随', '浅色', '护眼', '深色'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              字号 {size}{' '}
              <input type="range" min="16" max="34" value={size} onChange={(e) => font(+e.target.value)} />
            </label>
            <label>
              行距 {spacing}{' '}
              <input
                type="range"
                min="1.4"
                max="2.6"
                step=".05"
                value={spacing}
                onChange={(e) => space(+e.target.value)}
              />
            </label>
            <label>
              宽度 {width}{' '}
              <input type="range" min="520" max="1000" value={width} onChange={(e) => resize(+e.target.value)} />
            </label>
          </div>
        </details>
        <progress value={progress} max="100" aria-label="阅读进度" />
      </header>
      <article style={{ maxWidth: width }}>
        <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-otter-accent">
          <a href={story.url} target="_blank" rel="noreferrer">
            {story.site} ↗
          </a>{' '}
          · {story.level || '未分级'} · {story.total} 词 · {progress}%
          <button
            className="ml-auto chip"
            onClick={() => {
              play(false)
              showQuiz(!quiz)
            }}
          >
            {quiz ? '收起练习' : '✧ AI 阅读理解'}
          </button>
        </div>
        <h1>{story.title}</h1>
        {story.truncated && <p>长文仅保存了已提取的前段内容。</p>}
        {quiz && <Quiz text={story.text} />}
        {hidden ? (
          <div className="my-20 text-center text-lg">纯听力 · 第 {current + 1} 句</div>
        ) : (
          <div
            className="prose-body"
            lang="en"
            style={{ fontSize: size, lineHeight: spacing }}
            onMouseUp={e => selection(e.currentTarget)}
          >
            {paragraphs.map((p, j) => (
              <div className="passage" key={j}>
                <p>
                  {p.map(({ index }, k) => (
                    <span
                      key={index}
                      id={'line-' + index}
                      data-line={index}
                      className={playing && current === index ? 'speaking' : ''}
                      onClick={(event: MouseEvent<HTMLSpanElement>) => {
                        if (!window.getSelection()?.toString()) {
                          if (mobile && !playing && !(event.target as Element).closest('mark')) {
                            const hit = tappedTerm(event.currentTarget, event.clientX, event.clientY)
                            if (hit) show({ ...hit, index, sentence: lines[index].text.trim() })
                          }
                          go(index)
                          seekTo((v) => v + 1)
                        }
                      }}
                    >
                      {original[j][k]}
                    </span>
                  ))}
                </p>
                {translation !== '英文' && (
                  <TranslationLine
                    key={translation}
                    mode={translation}
                    text={p.map((l) => l.text).join('')}
                    session={session}
                  />
                )}
              </div>
            ))}
          </div>
        )}
        <button className="chip" onClick={finish}>
          {progress === 100 ? '✓ 已读完' : '标记已读'}
        </button>
      </article>
      {lookup && !hidden && (
        <Lookup key={lookup.text + lookup.index} page={{ ...nearbyLines(paragraphs, lookup.index), title: story.title, site: story.site }}
          item={lookup} story={story} close={() => show(undefined)} />
      )}
      <footer className="reader-player">
        {error && (
          <button onClick={() => report('')} role="alert">
            {error} ×
          </button>
        )}
        <button disabled={!current} aria-label="上一句" onClick={() => jump(current - 1)}>
          ◀
        </button>
        <button
          className="primary"
          onClick={() => {
            report('')
            play(!playing)
          }}
        >
          {playing ? '暂停' : '朗读'}
        </button>
        <button disabled={current === lines.length - 1} aria-label="下一句" onClick={() => jump(current + 1)}>
          ▶
        </button>
        <span>
          {current + 1} / {lines.length}
        </span>
        <select aria-label="语速" value={rate} onChange={(e) => setRate(+e.target.value)}>
          {[...new Set([0.5, 0.8, 1, 1.2, 1.5, 2, speech.rate])].sort().map((r) => (
            <option value={r} key={r}>
              {r}×
            </option>
          ))}
        </select>
        <button
          aria-pressed={loop}
          onClick={() => {
            repeat(!loop)
            pauseAfter(false)
          }}
        >
          单句循环
        </button>
        <button
          aria-pressed={pause}
          onClick={() => {
            pauseAfter(!pause)
            repeat(false)
          }}
        >
          逐句跟读
        </button>
        <button
          aria-pressed={hidden}
          onClick={() => {
            hide(!hidden)
            showQuiz(false)
            show(undefined)
          }}
        >
          {hidden ? '显示原文' : '隐藏原文'}
        </button>
      </footer>
    </main>
  )
}

function Lookup({
  item,
  page,
  story,
  close,
}: {
  item: LookupItem
  page: Passage
  story: Story
  close: () => void
}) {
  const { phrase } = item
  const prefs = useContext(ReadingPreferences)
  const { translationMode, speech } = prefs
  const [scope, setScope] = useState<Evidence>()
  const [preview, setPreview] = useState(false)
  const [meaning, set] = useState(item.meaning)
  const [message, notify] = useState('')
  const [busy, wait] = useState(false)
  async function store(value?: string, preserveExisting = false) {
    await saveWord({ word: item.text, sentence: item.sentence.trim(), source_url: story.url,
      source_title: story.title, source_site: story.site, explanation: value, preserveExisting })
    set(value)
    notify('已收藏')
  }
  async function run(save: boolean) {
    wait(true)
    try {
      if (save) {
        await store(meaning)
      } else if (translationMode === 'browser') {
        set(await translateInBrowser(item.text, notify))
        notify('')
      } else {
        const context = requestContext(prefs, page, 'click')
        const response = await chrome.runtime.sendMessage({
          type: 'EXPLAIN_TEXT',
          payload: { text: item.text, sentence: item.sentence, context },
        })
        if (!response.explanation) throw new Error(response.error || '解释失败')
        setScope(context)
        setPreview(false)
        set(response.explanation)
        notify('')
        if (mobile?.autoSave()) await store(response.explanation, true)
      }
    } catch (e) {
      notify((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <aside className="reader-lookup">
      <button className="float-right" aria-label="关闭" onClick={close}>
        ✕
      </button>
      <strong className="text-lg">{item.text}</strong>
      {phrase && <div className="my-2">
        <b>{phrase.term}</b> · {phrase.meaning}
        <button className="chip" onClick={async () => {
          try {
            await saveWord({ word: phrase.term, sentence: item.sentence, explanation: phrase.meaning,
              source_url: story.url, source_site: story.site, source_title: story.title, preserveExisting: true })
            notify('短语已收藏')
          } catch (e) { notify((e as Error).message) }
        }}>收藏短语</button>
      </div>}
      {scope && translationMode === 'direct' ?
        <Explanation text={item.text} sentence={item.sentence} page={page} prefs={prefs}
          scope={scope} initial={{ explanation: meaning ?? '', saved: message === '已收藏' || undefined }}
          onPreview={setPreview} apply={store} /> :
        <p className="my-2">{meaning || '暂无释义'}</p>}
      <div className="flex gap-2">
        <button className="chip" onClick={() => speakText(item.text, speech, notify)}>
          朗读
        </button>
        {(!scope || translationMode === 'browser') && <button disabled={busy} className="chip" onClick={() => void run(false)}>
          {translationMode === 'browser' ? '翻译' : '模型解释 · 可能收费'}
        </button>}
        <button disabled={busy || preview} className="primary" onClick={() => void run(true)}>
          收藏
        </button>
      </div>
      <p role="status">{message}</p>
    </aside>
  )
}

function createSession(engine: string) {
  let queue = Promise.resolve()
  const translator = new ParagraphTranslator(async (text) => {
    if (engine === 'browser') return translateInBrowser(text, () => {})
    const result = await chrome.runtime.sendMessage({ type: 'TRANSLATE_PARAGRAPH', payload: text })
    if (!result?.translation) throw new Error(result.error || '未收到译文')
    return result.translation as string
  })
  return (text: string, visible: () => boolean, done: (value: string, error: boolean) => void, retry: boolean) => {
    queue = queue.then(async () => {
      if (!visible()) return
      if (retry) translator.resume()
      try {
        done(await translator.translate(text), false)
      } catch (e) {
        done((e as Error).message, true)
      }
    })
  }
}

function TranslationLine({
  text,
  mode,
  session,
}: {
  text: string
  mode: Translation
  session: ReturnType<typeof createSession>
}) {
  const root = useRef<HTMLDivElement>(null)
  const [result, set] = useState('')
  const [failed, fail] = useState(false)
  const [shown, show] = useState(mode === '双语')
  const { translationMode } = useContext(ReadingPreferences)
  useEffect(() => {
    if (mode !== '双语') return
    let alive = true,
      visible = false,
      queued = false
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting
      if (!visible || queued) return
      queued = true
      session(
        text,
        () => {
          queued = alive && visible
          return queued
        },
        (v, e) => {
          if (alive) {
            set(v)
            fail(e)
            observer.disconnect()
          }
        },
        false,
      )
    })
    observer.observe(root.current!.parentElement!)
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [text, mode, session])
  function click() {
    if (result && !failed) return show(!shown)
    if (translationMode === 'direct' && !confirm('将本段发送给模型，可能收费。继续吗？')) return
    show(true)
    set('')
    fail(false)
    session(
      text,
      () => !!root.current,
      (v, e) => {
        set(v)
        fail(e)
      },
      true,
    )
  }
  return (
    <div lang="zh-CN" className="translation" ref={root}>
      {shown && (result || '正在翻译…')}
      {(mode === '点译' || failed) && (
        <button className="chip" onClick={click}>
          {failed ? '重试' : shown ? '收起' : '查看译文'}
        </button>
      )}
    </div>
  )
}
