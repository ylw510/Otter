import { useEffect, useState } from 'react'
import { Icon } from '../Icon'
import { levelNames } from '../learning'
import type { HighlightAction, HighlightCard } from '../types'
import { speakText } from '../utils/speakText'
import { preferences } from './translation'

type Props = { ids: string[]; rect: DOMRect; text: string; close: () => void }

function Card({ id, text, close }: Pick<Props, 'text' | 'close'> & { id: string }) {
  const [card, setCard] = useState<HighlightCard>()
  const [ipa, setIpa] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const result = await chrome.runtime.sendMessage({ type: 'GET_HIGHLIGHT_CARD', payload: id })
        if (!active) return
        if (result?.id !== id) throw new Error(result?.error || '无法读取收藏')
        setCard(result)
        void chrome.runtime.sendMessage({ type: 'PRONUNCIATION', payload: result.word })
          .then(value => { if (active && typeof value === 'string') setIpa(value) }).catch(() => {})
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : '无法读取收藏')
      }
    }
    void load()
    return () => { active = false }
  }, [id])

  async function change(action: HighlightAction['action']) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await chrome.runtime.sendMessage({ type: 'CHANGE_HIGHLIGHT', payload: { id, action } })
      if (result !== true) throw new Error(result?.error || '操作失败，请重试')
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败，请重试')
      setBusy(false)
    }
  }

  if (!card) return <div role="status">{error || '正在读取本地词卡…'}</div>
  const next = card.mastery === 'new' ? 'learning' : 'new'
  const variant = text.trim().toLowerCase().replace(/\s+/g, ' ') !== card.word.toLowerCase()
  return (
    <>
      <div className="saved-title">
        <strong lang="en">{card.word}</strong>
        <button type="button" className="listen" aria-label="朗读收藏词汇"
          onClick={e => { if (e.isTrusted) speakText(card.word, preferences.speech, setError) }}>
          <Icon name="speaker" size={16} />
        </button>
        <span className={card.mastery}>{levelNames[card.mastery]}</span>
      </div>
      {(ipa || variant) && <div className="saved-pronunciation">
        {ipa && <span lang="en-US-fonipa">美 {ipa}</span>}
        {variant && <span>文中 {text}</span>}
      </div>}
      <p className={expanded ? '' : 'saved-preview'}>{card.meaning || '暂无释义'}</p>
      {card.sentence && <blockquote className={expanded ? '' : 'saved-preview'} lang="en">{card.sentence}</blockquote>}
      {expanded && card.source_site && <div className="saved-source">来源 · {card.source_site}</div>}
      <div className="saved-meta">
        <span>已遇见 {card.encounters} 次 · 收藏于 {new Date(card.created_at).toLocaleDateString('zh-CN')}</span>
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起' : '查看详情'}
        </button>
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="saved-actions">
        {confirm ? <>
          <span>删除这条收藏？</span>
          <button type="button" disabled={busy} onClick={() => setConfirm(false)}>取消</button>
          <button type="button" className="danger" disabled={busy}
            onClick={e => { if (e.isTrusted) void change('remove') }}>确认删除</button>
        </> : <>
          <button type="button" title="取消收藏" aria-label="取消收藏" disabled={busy}
            onClick={e => { if (e.isTrusted) setConfirm(true) }}><Icon name="trash" size={15} />取消收藏</button>
          <button type="button" className="secondary" disabled={busy}
            onClick={e => { if (e.isTrusted) void change(next) }}>{levelNames[next]}</button>
          <button type="button" className="primary" disabled={busy}
            onClick={e => { if (e.isTrusted) void change('mastered') }}><Icon name="check" size={15} />已掌握</button>
        </>}
      </div>
    </>
  )
}

export function SavedHover({ ids, rect, text, close }: Props) {
  const [index, setIndex] = useState(0)
  const above = rect.top > innerHeight - rect.bottom
  const width = Math.min(340, innerWidth - 20)
  const left = Math.max(10, Math.min(rect.left - 16, innerWidth - width - 10))
  const position = above ? { bottom: innerHeight - rect.top } : { top: rect.bottom }
  const maxHeight = Math.max(90, (above ? rect.top : innerHeight - rect.bottom) - 18)
  return (
    <div className="saved-wrap" style={{ ...position, width, left }}>
      <div className="surface saved-card" role="dialog" aria-label="已收藏词汇" style={{ maxHeight }}>
        <div className="saved-header">
          <Icon name="bookmark" size={14} />我的收藏
          {ids.length > 1 && <button type="button" aria-label="下一条收藏" title="切换收藏原句"
            onClick={() => setIndex((index + 1) % ids.length)}>{index + 1} / {ids.length} ›</button>}
          <button type="button" className="close" aria-label="关闭词卡" onClick={close}><Icon name="close" size={15} /></button>
        </div>
        <Card key={ids[index]} id={ids[index]} text={text} close={close} />
      </div>
    </div>
  )
}
