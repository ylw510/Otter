import { Icon } from '../../Icon'
import type { AppConfig } from '../../config/appConfig'
import { providers } from '../../config/direct'
import { titles, type SettingsPage } from '../settingsPages'

import { Appearance } from '../components/Appearance'

export function SettingsMenu({ config, open }: { config: AppConfig; open: (page: SettingsPage) => void }) {
  const { speech, translationMode, direct, study } = config
  const groups = [
    ['阅读与学习', [
      ['web', 'book', 'bg-blue-50 text-blue-600', '高亮、悬浮翻译、网站例外'],
      ['speech', 'speaker', 'bg-teal-50 text-teal-700', `${speech.lang === 'en-GB' ? '英式' : '美式'}英语 · ${speech.rate.toFixed(1)} 倍速`],
      ['study', 'cap', '', `每日 ${study.limit} 张 · FSRS`],
    ]],
    ['翻译与模型', [
      ['translation', 'translate', '', translationMode === 'direct' ? `模型直连 · ${providers[direct.provider].label}` : '浏览器内置'],
      ['cache', 'bookmark', 'bg-orange-50 text-orange-700', '自动收藏、解释缓存'],
    ]],
    ['数据与支持', [
      ['backup', 'database', 'bg-teal-50 text-teal-700', '导出、恢复、加密同步'],
      ['diagnostics', 'activity', 'bg-slate-100 text-slate-600', '扩展信息、调试信息'],
    ]],
  ] as const
  return <div className="space-y-3.5 p-4">
    <Appearance/>
    {groups.map(([group, items]) => <section key={group}>
      <h3 className="mb-1.5 text-xs font-semibold text-otter-subtle">{group}</h3>
      <div className="divide-y divide-otter-border overflow-hidden rounded-xl border border-otter-border bg-white">
        {items.map(([page, icon, color, description]) => {
          const row = <>
            <span className={`menu-icon ${color}`}><Icon name={icon} /></span>
            <span className="min-w-0 flex-1">
              <strong className="block">{titles[page]}</strong>
              <span className="block truncate text-[11.5px] text-otter-muted">{description}</span>
            </span>
            <span className="text-otter-subtle"><Icon name={page === 'backup' ? 'link' : 'chevron'} size={15} /></span>
          </>
          return page === 'backup'
            ? <a key={page} className="menu-row" href="./index.html#backup" target="_blank" rel="noreferrer">{row}</a>
            : <button key={page} className="menu-row [&>span:last-child]:-rotate-90" type="button" onClick={() => open(page)}>{row}</button>
        })}
      </div>
    </section>)}
  </div>
}
