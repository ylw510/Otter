import { useEffect, useState, type ComponentType } from 'react'
import { Exercises } from './pages/Exercises'
import { Reader } from '../reader/Reader'
import { Icon } from '../Icon'
import mascot from '../../icons/icon48.png'
import { contentPreferences } from '../config/appConfig'
import { ReadingPreferences } from './readingPreferences'
import { useStudy } from './useStudy'
import { Backup } from './pages/Backup'
import { Reading } from './pages/Reading'
import { Statistics } from './pages/Statistics'
import { Settings } from './pages/Settings'
import { WordList, type ListFilters } from './pages/WordList'
import { SentenceCoach } from './pages/SentenceCoach'
import { Notebook } from './pages/Notebook'
import { StudyHub } from './pages/StudyHub'
import { DailyReview } from './pages/DailyReview'
import { Practice } from './pages/Practice'

const tabs = [
  ['list', 'book', '词库'],
  ['reading', 'article', '阅读'],
  ['study', 'cap', '练习'],
  ['statistics', 'stats', '统计'],
] as const

type Page = (typeof tabs)[number][0] | 'review' | 'practice' | 'coach' | 'notebook' | 'extra'

export function App() {
  if (location.hash.startsWith('#reader=')) return <Reader id={location.hash.slice(8)} />
  return location.hash === '#backup' ? <Backup /> : <Popup />
}

export function Popup({ MobileSettings, MobileReading, exit }: {
  MobileSettings?: ComponentType<{ close: () => void }>
  MobileReading?: ComponentType<{ words: import('../types').Word[] }>
  exit?: () => void
}) {
  const [page, setPage] = useState<Page>(location.hash === '#library' ? 'reading' : 'list')
  const [windowId, setWindowId] = useState<number>()
  useEffect(() => {
    void chrome.windows?.getCurrent().then(win => setWindowId(win.id)).catch(() => {})
  }, [])
  const [exercise,pick]=useState('')
  const [settingsPage, setSettingsPage] = useState<'menu' | 'study' | 'translation'>()
  const [filters, setFilters] = useState<ListFilters>({ query: '', filter: 'all', oldestFirst: false })
  const study = useStudy()
  const { plan, day, now, settings, words, loading, error } = study
  const active = tabs.some(([id]) => id === page) ? page : 'study'
  const hub = () => setPage('study')
  const review = () => setPage('review')
  const practice = () => setPage('practice')

  if (settingsPage && MobileSettings) return <MobileSettings close={() => setSettingsPage(undefined)} />
  if (settingsPage) return (
    <Settings initial={settingsPage} close={() => setSettingsPage(undefined)} saved={config => {
      study.setPreferences(contentPreferences(config))
      study.setSettings(config.study)
    }} />
  )

  function content() {
    if (page === 'reading') return MobileReading ? <MobileReading words={words} /> : <Reading words={words} />
    if (loading) return <p role="status" className="py-16 text-center text-otter-muted">正在读取词汇…</p>
    if (error) return (
      <section className="space-y-3 p-4 text-center">
        <p role="alert" className="text-otter-danger">{error}</p>
        <button type="button" className="primary" onClick={study.reload}>重新读取</button>
      </section>
    )
    switch (page) {
      case 'list': return <WordList words={words} filters={filters} update={setFilters} />
      case 'statistics': return <Statistics words={words} day={day} />
      case 'review': return <DailyReview key={day} day={day} now={now} plan={plan} onBack={hub} practice={practice} />
      case 'practice': return <Practice key={day} words={words} day={day} limit={settings.limit} back={hub} review={review} />
      case 'extra': return <Exercises mode={exercise} words={words} day={day} back={hub}/>
      case 'coach': return <SentenceCoach words={words} back={hub} configure={() => setSettingsPage('translation')} />
      case 'notebook': return <Notebook words={words} day={day} back={hub} />
      case 'study': return <StudyHub words={words} day={day} plan={plan} limit={settings.limit}
        extra={mode=>{pick(mode);setPage('extra')}} coach={() => setPage('coach')} notebook={() => setPage('notebook')}
        review={review} practice={practice} configure={() => setSettingsPage('study')}
        stats={() => setPage('statistics')} list={() => setPage('list')} />
    }
  }

  return (
    <ReadingPreferences.Provider value={study.preferences}>
      <div className="popup">
        <header className="topbar gap-2">
          {exit && <button type="button" className="p-2 text-otter-accent" onClick={exit}>‹ 助手</button>}
          <h1 className="mr-auto flex items-center gap-2 text-xl font-bold tracking-tight">
            <img src={mascot} width="26" height="26" alt="" />Otter
          </h1>
          {!loading && !error && <button type="button" onClick={hub} title="查看今日练习"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold hover:underline ${!plan.next && plan.done ? 'bg-teal-50 text-teal-800' : 'bg-otter-tint text-otter-accent'}`}>
            <Icon name={!plan.next && plan.done ? 'check' : 'review'} size={14} />
            复习 {plan.next && plan.done === plan.total ? '重练' : `${plan.done}/${plan.total}`}
          </button>}
          {!location.pathname.endsWith('panel.html') && <button type="button" aria-label="打开侧边栏" title="打开侧边栏"
            className="text-otter-muted" onClick={async()=>{
              try {
                if (windowId == null) throw new Error()
                await chrome.sidePanel.open({ windowId })
                if (!location.hash) window.close()
              }catch{alert('请在 Chrome 的侧边栏菜单中选择 Otter。')}
            }}><Icon name="cards" size={17}/></button>}
          <button type="button" aria-label="设置" title="设置" onClick={() => setSettingsPage('menu')}
            className="grid size-8 place-items-center rounded-lg text-otter-muted hover:bg-otter-tint">
            <Icon name="gear" size={19} />
          </button>
        </header>
        <main key={page} className="popup-body">{content()}</main>
        <nav className="tabbar" aria-label="主导航">
          {tabs.map(([id, icon, label]) => (
            <button key={id} type="button" aria-current={active === id ? 'page' : undefined} onClick={() => setPage(id)}>
              <Icon name={icon} /><span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </ReadingPreferences.Provider>
  )
}
