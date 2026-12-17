import { BACKUP_KEY, BACKUP_SLOTS, DAY, type BackupCommand, type BackupState } from '../db/backup'
import { database } from './database'
import { notifyWordsChanged } from './wordsChanged'

const ALARM = 'otter.daily-backup'

async function read(): Promise<BackupState> {
  return (await chrome.storage.local.get(BACKUP_KEY))[BACKUP_KEY] ?? {}
}

function save(state: BackupState) {
  return chrome.storage.local.set({ [BACKUP_KEY]: state })
}

// An alarm, the settings page and a download event can all wake the service worker together.
let queue = Promise.resolve()
function serial<T>(job: () => Promise<T>) {
  const task = queue.then(job)
  queue = task.then(() => {}, () => {})
  return task
}

async function finish(state: BackupState) {
  const pending = state.pending
  if (!pending) return
  const [item] = await chrome.downloads.search({ id: pending.id })
  if (item?.state === 'in_progress') return
  if (item?.state === 'complete') {
    if (pending.slot) {
      state.lastAuto = Date.now()
      state.slot = pending.slot
      state.revision = pending.revision
    } else {
      state.lastExport = Date.now()
    }
    delete state.error
  } else {
    state.error = '下载已取消或中断，请检查下载目录和磁盘空间后重试'
  }
  delete state.pending
  await save(state)
  await database({ type: 'RELEASE', url: pending.url })
}

async function download(state: BackupState, automatic: boolean) {
  if (state.pending) throw new Error('已有文件正在下载')
  if (automatic) {
    if (!state.enabled || Date.now() - (state.lastAuto ?? 0) < DAY) return
    const { revision } = await database({ type: 'INFO' })
    if (!revision || revision === state.revision) return
  }
  const { url, revision } = await database({ type: 'EXPORT' })
  const slot = automatic ? (state.slot ?? 0) % BACKUP_SLOTS + 1 : undefined
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filename = slot ? `Otter/${state.folder}/otter-${slot}.db` : `Otter/otter-${stamp}.db`
  try {
    const id = await chrome.downloads.download({
      url, filename, conflictAction: automatic ? 'overwrite' : 'uniquify', saveAs: false,
    })
    state.pending = { id, revision, url, slot }
    delete state.error
    await save(state)
  } catch (cause) {
    await database({ type: 'RELEASE', url })
    throw new Error('无法下载数据库，请检查浏览器的下载设置', { cause })
  }
  // A small snapshot may already have completed before we recorded its download ID.
  await finish(state)
}

async function schedule(enabled: boolean) {
  if (!enabled) return chrome.alarms.clear(ALARM)
  if (!await chrome.alarms.get(ALARM)) {
    await chrome.alarms.create(ALARM, { periodInMinutes: 60 })
  }
}

async function checkAuto(state: BackupState) {
  if (!state.enabled || state.pending) return
  try {
    await download(state, true)
  } catch (error) {
    state.error = error instanceof Error ? error.message : '自动备份失败'
    await save(state)
  }
}

export function registerBackups() {
  const resume = () => serial(async () => {
    const state = await read()
    await finish(state)
    await schedule(!!state.enabled)
    await checkAuto(state)
  })
  chrome.runtime.onInstalled.addListener(resume)
  chrome.runtime.onStartup.addListener(resume)
  chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === ALARM) void resume()
  })
  chrome.downloads.onChanged.addListener(event => {
    if (!event.state) return
    void serial(async () => {
      const state = await read()
      if (state.pending?.id === event.id) await finish(state)
    })
  })
}

export function handleBackup(command: BackupCommand) {
  return serial(async () => {
    const state = await read()
    await finish(state)
    switch (command.type) {
      case 'BACKUP_INFO':
        return { ...await database({ type: 'INFO' }), state }
      case 'SET_AUTO_BACKUP':
        state.enabled = command.enabled
        state.folder ??= 'auto-' + crypto.randomUUID().slice(0, 8)
        await schedule(state.enabled)
        await save(state)
        await checkAuto(state)
        return null
      case 'EXPORT_DB':
        await download(state, false)
        return null
      case 'IMPORT_DB': {
        const result = await database({
          type: 'IMPORT', url: command.url, mode: command.mode, revision: command.revision,
        })
        notifyWordsChanged()
        return result
      }
    }
  })
}
