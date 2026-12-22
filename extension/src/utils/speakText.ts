import { mobile } from '../platform'
export type SpeechSettings = {
  lang: 'en-US' | 'en-GB'
  rate: number
  auto: boolean
}

export const defaultSpeech: SpeechSettings = { lang: 'en-US', rate: 1, auto: false }

export function readSpeech(value: unknown): SpeechSettings {
  const saved = value as Partial<SpeechSettings> | null
  return {
    lang: saved?.lang === 'en-GB' ? 'en-GB' : 'en-US',
    rate: typeof saved?.rate === 'number' && saved.rate >= 0.5 && saved.rate <= 2 ? saved.rate : 1,
    auto: saved?.auto === true,
  }
}

export function speakText(text: string, settings: SpeechSettings, onError: (message: string) => void, onEnd?: () => void) {
  const trimmed = text.trim()
  if (!trimmed) return
  if (mobile) {
    void mobile.speak(trimmed, settings).then(onEnd, e => { if (e.message !== 'cancelled') onError(e.message) })
    return
  }
  const engine = window.speechSynthesis
  if (!engine || !window.SpeechSynthesisUtterance) {
    onError('当前浏览器不支持朗读')
    return
  }
  try {
    const utterance = new SpeechSynthesisUtterance(trimmed)
    utterance.lang = settings.lang
    utterance.rate = settings.rate
    const voices = engine.getVoices().filter(v => v.lang.replace('_', '-') === settings.lang)
    const voice = voices.find(v => v.localService) ?? voices[0]
    if (voice) utterance.voice = voice
    utterance.onerror = ({ error }) => {
      if (error !== 'interrupted' && error !== 'canceled') onError('朗读失败，请检查系统英文语音或更换口音')
    }
    if (onEnd) utterance.onend = onEnd
    engine.cancel()
    engine.speak(utterance)
  } catch {
    onError('无法朗读，请检查系统语音设置')
  }
}
