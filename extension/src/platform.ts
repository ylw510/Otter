import type { SpeechSettings } from './utils/speakText'

export interface MobilePlatform {
  autoSave(): boolean
  speak(text: string, settings: SpeechSettings): Promise<void>
  stop(): void
  download(data: string | Blob, name: string): Promise<void>
}
export let mobile: MobilePlatform | undefined
export function installMobile(platform: MobilePlatform) {
  mobile = platform
}
