import { createRoot } from 'react-dom/client'
import { Popup } from '../src/popup/App'
import { Reader } from '../src/reader/Reader'
import { applyTheme } from '../src/popup/theme'
import { host, invoke } from './host'
import { installRuntime, wordsChanged } from './runtime'
import { openLibrary } from './library'
import { Settings } from './Settings'
import { Reading } from './Reading'
import '../src/popup/index.css'
import './mobile.css'

const root = createRoot(document.getElementById('root')!)
async function start() {
  applyTheme()
  const db = await openLibrary(wordsChanged)
  installRuntime(db)
  function MobileSettings({ close }: { close: () => void }) {
    return <Settings db={db} close={close} />
  }
  function render() {
    const id = location.hash.match(/^#reader=([a-z0-9-]+)$/i)?.[1]
    root.render(
      id ? (
        <Reader key={id} id={id} />
      ) : (
        <Popup MobileReading={Reading} MobileSettings={MobileSettings} exit={() => host.close()} />
      ),
    )
  }
  document.addEventListener('click', (event) => {
    const anchor = (event.target as Element).closest('a')
    if (!anchor) return
    event.preventDefault()
    const url = new URL(anchor.href)
    if (url.hostname === 'otter.invalid') {
      const result = db.run({ type: 'LIBRARY', payload: { action: 'list' } })
      const story =
        result && typeof result === 'object' && 'list' in result
          ? result.list?.find((s) => s.url === url.origin + url.pathname)
          : undefined
      location.hash = story ? 'reader=' + story.id : 'library'
    } else if (url.origin === location.origin && url.hash === '#library') location.hash = 'library'
    else if (/^https?:$/.test(url.protocol))
      void invoke('browse', { url: url.href }).catch((e) => alert(e.message))
  })
  window.addEventListener('hashchange', render)
  render()
}
void start().catch((e) =>
  root.render(
    <div className="panel m-4 space-y-4">
      <h2>无法打开学习中心</h2>
      <p>{e.message}</p>
      <p>请确保系统 WebView 已更新。无需卸载或清除应用数据。</p>
      <button className="primary" onClick={() => location.reload()}>
        重试
      </button>
    </div>,
  ),
)
