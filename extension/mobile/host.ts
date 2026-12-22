// Only the bundled page runs with this interface. The model credential stays in Android Keystore-backed storage.
interface Host {
  usage(): string
  takeArticle(): string
  load(): string | null
  commit(snapshot: string): boolean
  inbox(): string
  acknowledge(ids: string): boolean
  invoke(id: number, method: string, args: string): void
  stopSpeech(): void
  close(): void
  preferences(): string
  configure(options: string): void
}

declare global {
  interface Window {
    OtterHost: Host
    otterReply(id: number, error: string | null, result: unknown): void
  }
}

export const host = window.OtterHost
let serial = 0
const pending = new Map<number, (error: string | null, result: unknown) => void>()
window.otterReply = (id, error, result) => {
  pending.get(id)?.(error, result)
  pending.delete(id)
}
export function invoke<T>(method: string, args: object = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = ++serial
    pending.set(id, (error, value) => (error ? reject(new Error(error)) : resolve(value as T)))
    try {
      host.invoke(id, method, JSON.stringify(args))
    } catch (error) {
      pending.delete(id)
      reject(error)
    }
  })
}

export function encode(data: Uint8Array) {
  const chunks = []
  for (let offset = 0; offset < data.length; offset += 24576) {
    chunks.push(btoa(String.fromCharCode(...data.subarray(offset, offset + 24576))))
  }
  return chunks.join('')
}

export function decode(value: string) {
  const text = atob(value)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = text.charCodeAt(i)
  return bytes
}

export async function download(data: string | Blob, name: string) {
  const bytes =
    typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(await data.arrayBuffer())
  await invoke('saveFile', { name, data: encode(bytes) })
}
