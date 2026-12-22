import { useState } from 'react'
import { Icon } from '../../Icon'
import type { groupContexts } from '../../contexts'
import { levelNames } from '../../learning'
import { wordMeaning } from '../../utils/wordMeaning'
import { SpeakButton } from './SpeakButton'
import { WordCard } from './WordCard'

type Group = ReturnType<typeof groupContexts>[number]

export function ContextGroup({ group: { cards, encounters, mastered } }: { group: Group }) {
  const [open, setOpen] = useState(false)
  const term = cards[0].word
  return (
    <li className="space-y-2">
      <div className="panel px-3 py-3">
        <div className="flex items-center gap-2">
          <strong className="min-w-0 truncate text-base" title={term} lang="en">{term}</strong>
          <SpeakButton text={term} />
          <button type="button" aria-expanded={open} aria-label={`${open ? '收起' : '展开'}「${term}」的语境`}
            className="ml-auto flex shrink-0 items-center gap-1 rounded-lg bg-otter-tint px-2 py-1.5 text-xs font-semibold text-otter-accent"
            onClick={() => setOpen(!open)}>
            {cards.length} 个语境 <span className={open ? 'rotate-180' : ''}><Icon name="chevron" size={14} /></span>
          </button>
        </div>
        <p className="mt-1 text-xs text-otter-muted">最多遇见 {encounters} 次 · 已掌握 {mastered}/{cards.length}</p>
        {!open && <button type="button" className="mt-2 block w-full space-y-1 text-left" onClick={() => setOpen(true)}>
          {cards.slice(0, 3).map(card => (
            <span key={card.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">{wordMeaning(card).split('\n')[0] || card.sentence || '暂无释义'}</span>
              <span className="text-xs text-otter-subtle">{levelNames[card.mastery]}</span>
            </span>
          ))}
          {cards.length > 3 && <span className="text-xs text-otter-accent">另有 {cards.length - 3} 个语境</span>}
        </button>}
      </div>
      {open && <ol className="space-y-2 border-l-2 border-indigo-200 pl-2">
        {cards.map(card => <li key={card.id}><WordCard word={card} compact={false} /></li>)}
      </ol>}
    </li>
  )
}
