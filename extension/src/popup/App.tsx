import { Reading } from './pages/Reading'
import { Statistics } from './pages/Statistics'
import { Backup } from './pages/Backup'
import { useState } from 'react'
import { Icon } from '../Icon'
import mascot from '../../icons/icon48.png'
import { Settings } from './pages/Settings'
import { Test } from './pages/Test'
import { WordList } from './pages/WordList'

const pages = [
  ['list', 'book', '词汇'],
  ['reading', 'article', '阅读'],
  ['statistics', 'stats', '统计'],
  ['settings', 'settings', '设置'],
  ['test', 'activity', '调试'],
] as const

export function App() {
  const [page, setPage] = useState<(typeof pages)[number][0]>('list')
  if (location.hash === '#backup') return <Backup />

  return (
    <>
      <header className="flex items-center justify-between border-b border-otter-border bg-white px-4 py-3">
        <h1 className="flex items-center gap-2 text-[21px] font-bold tracking-tight">
          <img src={mascot} width="32" height="32" alt="" /> Otter
        </h1>
        <nav className="flex gap-0.5" aria-label="主导航">
          {pages.map(([id, icon, label]) => (
            <button
              key={id}
              type="button"
              aria-current={page === id ? 'page' : undefined}
              title={label}
              aria-label={label}
              className="flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg px-1.5 text-[13px] font-semibold text-otter-muted hover:bg-otter-canvas aria-[current]:bg-otter-tint aria-[current]:text-otter-accent"
              onClick={() => setPage(id)}
            >
              <Icon name={icon} />
              <span className={id === 'test' || id === 'settings' ? 'hidden' : 'max-[379px]:hidden'}>{label}</span>
            </button>
          ))}
        </nav>
      </header>
      <main>
        {page === 'list' ? <WordList /> : page === 'reading' ? <Reading /> : page === 'statistics' ? <Statistics /> : page === 'settings' ? <Settings /> : <Test />}
      </main>
    </>
  )
}
