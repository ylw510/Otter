import { afterEach, expect, it, vi } from 'vitest'
import { defaultSpeech, readSpeech, speakText } from './speakText'

afterEach(() => vi.unstubAllGlobals())

it('normalizes missing or invalid speech preferences', () => {
  expect(readSpeech(undefined)).toEqual(defaultSpeech)
  expect(readSpeech({ lang: 'en-AU', rate: 4, auto: 'yes' })).toEqual(defaultSpeech)
  expect(readSpeech({ lang: 'en-GB', rate: 0.7, auto: true })).toMatchObject({ lang: 'en-GB', rate: 0.7, auto: true })
})

it('prefers a local matching accent, reads the whole sentence and cancels the last utterance', () => {
  const voices = [{ lang: 'en-US', localService: true }, { lang: 'en-GB' }, { lang: 'en_GB', localService: true }]
  const engine = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => voices }
  class Utterance {
    constructor(public text: string) {}
  }
  vi.stubGlobal('window', { speechSynthesis: engine, SpeechSynthesisUtterance: Utterance })
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  const error = vi.fn()
  speakText('  This is a sentence.  ', { lang: 'en-GB', rate: 1.3, auto: false }, error)
  expect(engine.cancel).toHaveBeenCalledBefore(engine.speak)
  const utterance = engine.speak.mock.calls[0][0]
  expect(utterance).toMatchObject({ text: 'This is a sentence.', lang: 'en-GB', rate: 1.3, voice: voices[2] })
  utterance.onerror({ error: 'interrupted' })
  expect(error).not.toHaveBeenCalled()
  utterance.onerror({ error: 'voice-unavailable' })
  expect(error).toHaveBeenCalledOnce()
})

it('reports missing speech support without crashing', () => {
  vi.stubGlobal('window', {})
  const error = vi.fn()
  speakText('otter', defaultSpeech, error)
  expect(error).toHaveBeenCalledWith('当前浏览器不支持朗读')
})
