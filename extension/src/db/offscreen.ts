import type { DbCommand, DatabaseInfo } from './protocol'

let worker: Worker | undefined
let sequence = 0
const pending = new Map<number, (reply: { value?: unknown; error?: string }) => void>()

function start() {
  const instance = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const fail = () => {
    for (const respond of pending.values()) respond({ error: 'SQLite 打开失败，请检查浏览器存储空间后重试' })
    pending.clear()
    instance.terminate()
    worker = undefined
  }
  instance.onerror = fail
  instance.onmessage = ({ data }) => {
    if (data.fatal) return fail()
    pending.get(data.id)?.(data)
    pending.delete(data.id)
  }
  return instance
}

async function handle(command: DbCommand) {
  if (command.type === 'RELEASE') {
    URL.revokeObjectURL(command.url)
    return null
  }
  let data: Uint8Array | undefined
  if (command.type === 'IMPORT') {
    if (!command.url.startsWith('blob:' + location.origin + '/')) throw new Error('无效的本地文件')
    const response = await fetch(command.url)
    if (!response.ok) throw new Error('文件读取失败，请重新选择')
    data = new Uint8Array(await response.arrayBuffer())
  }
  const value = await new Promise<unknown>((resolve, reject) => {
    worker ??= start()
    const id = ++sequence
    pending.set(id, result => result.error ? reject(new Error(result.error)) : resolve(result.value))
    worker.postMessage({ id, command, data }, data ? [data.buffer] : [])
  })
  if (command.type !== 'EXPORT') return value
  const { data: bytes, ...info } = value as DatabaseInfo & { data: Uint8Array<ArrayBuffer> }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.sqlite3' }))
  return { ...info, url }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.target !== 'database' || sender.id !== chrome.runtime.id || sender.tab) return false
  void handle(message.command).then(value => respond({ value }))
    .catch(error => respond({ error: error.message }))
  return true
})
