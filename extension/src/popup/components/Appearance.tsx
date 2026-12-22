import { STORAGE_KEYS } from '../../constants'
import { useState } from 'react'

export function Appearance() {
  const [theme, set] = useState(localStorage.otterTheme || 'system')
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold text-otter-subtle">外观与快捷键</h3>
      <div className="flex items-center gap-1 rounded-xl border border-otter-border bg-white p-2">
        {['system', 'light', 'dark'].map((v, i) => (
          <button
            key={v}
            className="chip"
            aria-pressed={theme === v}
            onClick={() => {
              set(v)
              localStorage.otterTheme = v
              void chrome.storage.local.set({ [STORAGE_KEYS.theme]: v })
              window.dispatchEvent(new Event('otter-theme'))
            }}
          >
            {['跟随系统', '浅色', '深色'][i]}
          </button>
        ))}
        <button
          className="ml-auto whitespace-nowrap text-xs text-otter-accent"
          onClick={() => void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })}
        >
          快捷键 ↗
        </button>
      </div>
    </section>
  )
}
