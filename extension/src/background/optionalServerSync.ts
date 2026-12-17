import { BackendError, createBackendClient } from '../backend/backendClient'
import type { AppConfig } from '../config/appConfig'
import type { Word } from '../types'

// Serialize only writes to the same local record. IndexedDB remains authoritative.
const pending = new Map<string, Promise<void>>()

async function mirror(cfg: AppConfig, word: Word, operation: 'create' | 'edit') {
  const client = createBackendClient(cfg, (url, init) =>
    fetch(url, { ...init, signal: AbortSignal.timeout(8000) }),
  )
  const update = () => client.updateWord({ id: word.id, translation: word.translation ?? '' })

  if (operation === 'edit') {
    try {
      await update()
      return
    } catch (error) {
      if (!(error instanceof BackendError && error.status === 404)) throw error
      // The initial save may have happened offline.
    }
  }

  const saved = await client.saveWord(word)
  if (saved?.id !== word.id) {
    throw new BackendError(409, '服务器未保留词条 ID，请升级后端')
  }
  if (operation === 'edit') await update()
}

export function syncWord(cfg: AppConfig, word: Word, operation: 'create' | 'edit') {
  const previous = pending.get(word.id) ?? Promise.resolve()
  const task = previous.then(async () => {
    try {
      await mirror(cfg, word, operation)
    } catch (error) {
      if (error instanceof BackendError && error.status < 500) throw error
      await new Promise((resolve) => setTimeout(resolve, 500))
      await mirror(cfg, word, operation)
    }
  }).catch((error: unknown) => {
    console.warn('[Otter][sync] Local change retained', operation,
      error instanceof BackendError ? error.status : 'network error')
  }).finally(() => {
    if (pending.get(word.id) === task) pending.delete(word.id)
  })
  pending.set(word.id, task)
  return task
}
