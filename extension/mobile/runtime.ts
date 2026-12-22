import { createTutor } from '../src/background/directClient'
import { usageKey } from '../src/background/usage'
import { explainOnce } from '../src/background/explanationCache'
import { contentPreferences, loadAppConfig } from '../src/config/appConfig'
import { STORAGE_KEYS } from '../src/constants'
import type { DbCommand } from '../src/db/protocol'
import type { Lesson } from '../src/reader/lessons'
import type { ExplainRequest, SentenceTask } from '../src/types'
import { installMobile } from '../src/platform'
import { host, download, invoke } from './host'
import type { Library } from './library'

function channel<T>() {
  const listeners = new Set<(value: T) => void>()
  return {
    addListener: (fn: (value: T) => void) => listeners.add(fn),
    removeListener: (fn: (value: T) => void) => listeners.delete(fn),
    publish: (event: T) => listeners.forEach((fn) => fn(event)),
  }
}
const changed = channel<Record<string, unknown>>()
const messages = channel<{ type: string }>()
export const wordsChanged = () => messages.publish({ type: 'WORDS_CHANGED' })

type Command =
  | DbCommand
  | { type: 'GET_PREFERENCES' }
  | { type: 'COACH_SENTENCE'; payload: SentenceTask }
  | { type: 'LESSON'; payload: Lesson }
  | { type: 'TRANSLATE_PARAGRAPH'; payload: string }
  | { type: 'EXPLAIN_TEXT'; payload: ExplainRequest }

async function handle(db: Library, cmd: Command) {
  switch (cmd.type) {
    case 'GET_PREFERENCES':
      return contentPreferences(await loadAppConfig())
    case 'CHECK_PRACTICE':
    case 'RATE_REVIEW':
      return db.run({ ...cmd, settings: (await loadAppConfig()).study })
    case 'LESSON':
    case 'COACH_SENTENCE':
    case 'EXPLAIN_TEXT':
    case 'TRANSLATE_PARAGRAPH':
      break
    default:
      return db.run(cmd)
  }
  const cfg = await loadAppConfig()
  if (!cfg.direct.apiKey) throw new Error('请在右上角设置中配置模型与 API Key')
  const client = createTutor(async (system, input) => {
    const reply = await invoke<{ content: string }>('complete', { system, input, profile: cfg.direct.apiKey })
    changed.publish({ [usageKey]: true })
    return reply.content
  })
  switch (cmd.type) {
    case 'COACH_SENTENCE':
      return client.coach(cmd.payload)
    case 'LESSON':
      return client.lesson(cmd.payload)
    case 'TRANSLATE_PARAGRAPH':
      return client.paragraph(cmd.payload)
    case 'EXPLAIN_TEXT':
      return explainOnce(cfg.direct, cmd.payload, () => client.explain(cmd.payload))
  }
}

// A small adapter for the extension's typed message and preference clients.
// The API key field contains a random configuration ID, never a credential.
export function installRuntime(db: Library) {
  const local = {
    async get(keys: string | string[]) {
      const config = JSON.parse(host.preferences())
      const overrides: Record<string, unknown> = {
        [STORAGE_KEYS.translationMode]: 'direct',
        [STORAGE_KEYS.direct]: {
          provider: config.provider,
          model: config.model,
          base: config.base,
          apiKey: config.profile,
        },
      }
      const values: Record<string, unknown> = {}
      for (const key of typeof keys === 'string' ? [keys] : keys) {
        if (key === usageKey) values[key] = JSON.parse(host.usage())
        else if (key in overrides) values[key] = overrides[key]
        else {
          const raw = localStorage.getItem(key)
          if (raw !== null) values[key] = JSON.parse(raw)
          else if (key === STORAGE_KEYS.context) values[key] = { mode: 'lean', accepted: true }
        }
      }
      return values
    },
    async set(values: Record<string, unknown>) {
      for (const [key, value] of Object.entries(values)) localStorage.setItem(key, JSON.stringify(value))
      changed.publish(values)
    },
  }
  const runtime = {
    id: 'otter-android',
    getURL(path: string) {
      const asset = path === 'phonetics/inflections.gz' ? 'phonetics/inflections.bin' : path
      return new URL('/' + asset, location.origin).href
    },
    onMessage: messages,
    async sendMessage(cmd: Command) {
      try {
        return await handle(db, cmd)
      } catch (e) {
        return { error: e instanceof Error ? e.message : '学习中心操作失败' }
      }
    },
  }
  const tabs = {
    async create({ url }: { url: string }) {
      if (!location.hash) history.replaceState(null, '', '#library')
      const hash = new URL(url).hash
      if (/^#reader=[a-z0-9-]+$/i.test(hash)) location.hash = hash
    },
  }
  Object.assign(window.chrome ?? (window.chrome = {} as typeof chrome), {
    runtime,
    tabs,
    storage: { local, onChanged: changed },
  })
  installMobile({
    autoSave: () => JSON.parse(host.preferences()).autoSave,
    speak: (text, settings) => invoke('speak', { text, ...settings }),
    stop: () => host.stopSpeech(),
    download,
  })
  window.addEventListener('focus', () => {
    try {
      db.drain()
    } catch (error) {
      alert((error as Error).message)
    }
  })
}
