import { selectedParagraphs, translateSelection } from './bilingual'
import { Explanation } from '../Explanation'
import { requestContext, type Evidence, type Passage } from '../explainContext'
import { nearby } from './passage'
import { speakText } from '../utils/speakText'
import { Icon } from '../Icon'
/* Content script entry: exports init hook + inline UI — not Fast Refresh oriented */
/* eslint-disable react-refresh/only-export-components */
import type { Root } from 'react-dom/client'
import { mountSurface } from './mount'
import { useEffect, useRef, useState } from 'react'
import { APP_NAME, prefixedDomId } from '../brand'
import type { ExplainResponse } from '../types'
import { explain, preferences, selectionSource } from './translation'
import { phraseAt, type PhraseMatch } from '../phrases'
import { selectionContext } from '../utils/dom'
import { saveWord } from '../utils/storage'

let host: HTMLDivElement | null = null
let reactRoot: Root | null = null

/** X 等站点常在 mouseup 时清空 Range；在 selectionchange 时缓存几何，mouseup 可回落 */
let lastSelectionSnapshot: { text: string; rect: DOMRect } | null = null

function updateSelectionSnapshot() {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount < 1) return
  const text = sel.toString().trim()
  if (!text) return
  const rect = sel.getRangeAt(0).getBoundingClientRect()
  lastSelectionSnapshot = { text, rect }
}

function ensureShadowMount() {
  if (host) return
  host = document.createElement('div')
  host.id = prefixedDomId('copilot-host')
  document.body.appendChild(host)
  reactRoot = mountSurface(host)
}

function closeMenu() {
  reactRoot?.render(null)
}

/** document 上监听时，点 Shadow 内节点会被重定向为 host，contains(内部) 不可靠 */
function eventPathIncludesBrandHost(e: Event): boolean {
  return Boolean(host && e.composedPath().includes(host))
}

type MenuProps = {
  page: Passage
  source: ReturnType<typeof selectionSource>
  paragraphs: HTMLElement[]
  phrase?: PhraseMatch
  sentence: string
  text: string
  top: number
  left: number
  above: boolean
  onDone: () => void
}

function FloatingMenu({ source, page, paragraphs, phrase, text, sentence, top, left, above, onDone }: MenuProps) {
  const [toast, setToast] = useState<string | null>(null)
  const [isError, setIsError] = useState(false)
  const [subject, setSubject] = useState(text)
  const [ipa, setIpa] = useState<string>()
  const ipaRequest = useRef(0)
  const [copied, setCopied] = useState(false)
  const [actionError, setActionError] = useState('')
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState('')
  const browser = preferences.translationMode === 'browser'
  const [scope, setScope] = useState<Evidence>()
  const [preview, setPreview] = useState(false)
  const [result, setResult] = useState<ExplainResponse | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDone()
    }
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onDone)
    window.addEventListener('scroll', onDone)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onDone)
      window.removeEventListener('scroll', onDone)
    }
  }, [onDone])

  useEffect(() => {
    if (!toast || isError) return
    const timer = window.setTimeout(onDone, 850)
    return () => window.clearTimeout(timer)
  }, [toast, isError, onDone])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1400)
    return () => clearTimeout(timer)
  }, [copied])

  function read(value: string) {
    setActionError('')
    speakText(value, preferences.speech, setActionError)
  }

  async function copy() {
    setActionError('')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      // Older or non-HTTPS pages may lack the async clipboard API.
      const selection = window.getSelection()
      if (selection?.toString().trim() === text) {
        try {
          if (document.execCommand('copy')) {
            setCopied(true)
            return
          }
        } catch { /* fallback unavailable */ }
      }
      setActionError('复制失败，请使用系统复制快捷键')
    }
  }

  const handleSave = async (expression?: PhraseMatch) => {
    setSaving(true)
    setToast(null)
    const payload = {
      word: expression?.term ?? (result ? subject : text),
      sentence,
      explanation: expression?.meaning ?? result?.explanation,
      ...source,
    }
    try {
      await saveWord(payload)
      setToast('已保存到我的词库')
      setIsError(false)
    } catch (e) {
      setToast(e instanceof Error && e.message ? e.message : '保存失败')
      setIsError(true)
    } finally {
      setSaving(false)
    }
  }

  const handleExplain = async (term = text) => {
    setPreview(false)
    setSubject(term)
    setIpa(undefined)
    setToast(null)
    setActionError('')
    const request = ++ipaRequest.current
    void chrome.runtime.sendMessage({ type: 'PRONUNCIATION', payload: term })
      .catch(() => '')
      .then(value => {
        if (request === ipaRequest.current) setIpa(typeof value === 'string' ? value : '')
      })
    setProgress(browser ? '正在翻译…' : '正在查询释义…')
    setResult(null)
    try {
      const context = browser ? undefined : requestContext(preferences, page, 'click')
      setScope(context)
      setResult(await explain({ text: term, sentence, context }, setProgress))
    } catch (error) {
      setToast(error instanceof Error ? error.message : '获取释义失败')
      setIsError(true)
    } finally {
      setProgress('')
    }
  }

  const feedbackPosition = {
    '--anchor': `${left}px`,
    maxHeight: Math.max(80, (above ? top - 20 : window.innerHeight - top - 62)),
    ...(above ? { bottom: window.innerHeight - top + 8 } : { top: top + 50 }),
  }
  const busy = saving || !!progress || (!!toast && !isError)

  return (
    <>
      <div className="surface tools" style={{ top, left }} onMouseDown={(e) => e.preventDefault()}>
        <button type="button" className="read" aria-label="朗读选区" title="朗读选区"
          onClick={e => { if (e.isTrusted) read(text) }}>
          <Icon name="speaker" size={17} />
        </button>
        {sentence && sentence.trim() !== text && (
          <button type="button" className="read" aria-label="朗读原句" title="朗读原句"
            onClick={e => { if (e.isTrusted) read(sentence) }}>原句</button>
        )}
        <button type="button" className="primary" title={`${APP_NAME} · 保存到词汇表`}
          disabled={busy || preview || result?.saved} onClick={() => void handleSave()}>
          <Icon name="bookmark" size={16} /> {preview || result?.needsUpdate ? '待确认' : result?.saved ? '已保存' : saving ? '保存中' : result && subject !== text ? '保存短语' : '保存'}
        </button>
        <button type="button" disabled={busy} onClick={e => { if (e.isTrusted) void handleExplain() }}>
          <Icon name="book" size={16} /> {browser ? '翻译' : '解释'}
        </button>
        {paragraphs.length > 0 && <button type="button" title="双语对照所选段落，在阅读中心关闭" disabled={busy}
          onClick={e => { if (e.isTrusted) { translateSelection(paragraphs); onDone() } }}>译段</button>}
        <button type="button" title="复制选区" aria-label="复制选区"
          onClick={e => { if (e.isTrusted) void copy() }}>
          <Icon name={copied ? 'check' : 'copy'} size={15} />{copied ? '已复制' : '复制'}
        </button>
      </div>
      {phrase && !actionError && !progress && !toast && !result && (
        <div className="surface explanation phrase" style={feedbackPosition} onMouseDown={e => e.preventDefault()}>
          <div className="heading">
            <span className="phrase-label">短语</span>
            <strong lang="en">{phrase.term}</strong>
            {!browser && <button type="button" className="phrase-explain" disabled={busy}
              onClick={e => { if (e.isTrusted) void handleExplain(phrase.term) }}>解释短语</button>}
            <button type="button" className="close" title="朗读文中短语" aria-label="朗读文中短语"
              onClick={e => { if (e.isTrusted) read(phrase.surface) }}><Icon name="speaker" size={16} /></button>
          </div>
          <div className="phrase-actions">
            <span>{phrase.meaning}</span>
            <button type="button" className="primary" disabled={busy}
              onClick={e => { if (e.isTrusted) void handleSave(phrase) }}><Icon name="bookmark" size={14} />收藏短语</button>
          </div>
        </div>
      )}
      {actionError && !result && !toast && !progress && (
        <div className="toast error" style={feedbackPosition} role="alert">{actionError}</div>
      )}
      {progress && <div className="toast" style={feedbackPosition} role="status">{progress}</div>}
      {!toast && result && (
        <div className="surface explanation" style={feedbackPosition} aria-label="选词释义">
          <div className="heading">
            <Icon name="book" />
            <strong lang="en">{subject}</strong>
            <button type="button" className="listen" aria-label={`朗读「${subject}」`} title="朗读当前词条"
              onMouseDown={e => e.preventDefault()} onClick={e => { if (e.isTrusted) read(subject) }}>
              <Icon name="speaker" size={16} />
            </button>
            {result.cached && !preview && <small>本地缓存</small>}
            <button className="close" aria-label="关闭释义" onClick={onDone}>
              <Icon name="close" />
            </button>
          </div>
          <div className="phonetic">
            {ipa ? <><span>美式音标</span> <span lang="en-US-fonipa">{ipa}</span></>
              : ipa === undefined ? '正在查询音标…' : '暂无离线音标'}
          </div>
          {actionError && <div className="save-error" role="alert">{actionError}</div>}
          {browser ? <div role="status">{result.explanation}</div> :
            <Explanation text={subject} sentence={sentence} page={page} prefs={preferences}
              initial={result} scope={scope} onPreview={setPreview}
              apply={async value => {
                await saveWord({ word: subject, sentence, ...source, explanation: value })
                setResult({ explanation: value, saved: true })
              }} />}
          {result.saved === false && <div className="save-error" role="alert">自动收藏失败，请点击「保存」重试。</div>}
        </div>
      )}
      {toast && (
        <div style={feedbackPosition} className={isError ? 'toast error' : 'toast'} role={isError ? 'alert' : 'status'}>
          {toast}
        </div>
      )}
    </>
  )
}

export function initSelectionMenu() {
  ensureShadowMount()

  document.addEventListener('selectionchange', updateSelectionSnapshot)

  /** capture：先于页面冒泡里清空选区的逻辑，尽量读到真实 Range */
  document.addEventListener(
    'mouseup',
    (e) => {
      const selection = window.getSelection()
      const selected = selection?.toString().trim() ?? ''

      if (eventPathIncludesBrandHost(e)) {
        return
      }

      if (!selected || selected.length < 1) {
        closeMenu()
        return
      }

      let rect: DOMRect | null = null
      if (selection && selection.rangeCount > 0) {
        rect = selection.getRangeAt(0).getBoundingClientRect()
      } else if (
        lastSelectionSnapshot &&
        lastSelectionSnapshot.text === selected
      ) {
        rect = lastSelectionSnapshot.rect
      }

      if (!rect || (rect.width === 0 && rect.height === 0)) {
        rect = new DOMRect(e.clientX, e.clientY, 0, 0)
      }

      /** fixed + getBoundingClientRect 均为视口坐标，禁止再加 scrollX/Y（否则菜单会跑出屏幕） */
      const above = rect.top > window.innerHeight - rect.bottom
      const anchor = above ? rect.top - 50 : rect.bottom + 8
      const top = Math.max(4, Math.min(anchor, window.innerHeight - 46))
      const center = rect.left + rect.width / 2
      const margin = Math.min(192, window.innerWidth / 2)
      const left = Math.max(margin, Math.min(center, window.innerWidth - margin))

      const direct = preferences.translationMode === 'direct'
      const info = direct ? nearby(selection?.rangeCount ? selection.getRangeAt(0) : undefined, selected) : undefined
      const source = selectionSource()
      const page = { ...info?.passage, title: source.source_title, site: source.source_site }
      const { sentence, offset } = (direct ? info : selectionContext(selected)) ?? { sentence: selected, offset: 0 }
      const phrase = selected.length <= 120 && /[a-z]/i.test(selected)
        ? phraseAt(sentence, offset, selected.length) : undefined
      const target = selection?.anchorNode?.parentElement
      if (e.isTrusted && e.button === 0 && preferences.speech.auto && /[a-z]/i.test(selected) &&
          !target?.closest('input,textarea,[contenteditable],[role="textbox"]') &&
          !(e.target instanceof Element && e.target.closest('input,textarea,[contenteditable],[role="textbox"]'))) {
        speakText(selected, preferences.speech, () => { /* manual playback reports errors */ })
      }
      reactRoot?.render(
        <FloatingMenu
          key={JSON.stringify([selected, sentence, offset, page])}
          source={source} page={page}
          paragraphs={selection?.rangeCount ? selectedParagraphs(selection.getRangeAt(0)) : []}
          phrase={phrase}
          sentence={sentence}
          text={selected}
          top={top}
          above={above}
          left={left}
          onDone={closeMenu}
        />,
      )
    },
    true,
  )

  document.addEventListener('mousedown', (e) => {
    if (eventPathIncludesBrandHost(e)) return
    closeMenu()
  })
}
