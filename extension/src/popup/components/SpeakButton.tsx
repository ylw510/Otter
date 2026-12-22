import { useContext, useState } from 'react'
import { Icon } from '../../Icon'
import { speakText } from '../../utils/speakText'
import { ReadingPreferences } from '../readingPreferences'

export function SpeakButton({ text, sentence = false, showLabel = false }: { text: string; sentence?: boolean; showLabel?: boolean }) {
  const { speech } = useContext(ReadingPreferences)
  const [error, setError] = useState('')
  const label = sentence ? '朗读原句' : `朗读「${text}」`

  return (
    <span className="inline-flex shrink-0 align-middle">
      <button type="button" aria-label={label} title={sentence ? label : '朗读'}
        className={`inline-flex items-center justify-center rounded-full text-otter-accent hover:bg-otter-accent hover:text-white ${showLabel ? 'gap-1 p-1' : sentence ? 'ml-1 size-6' : 'size-7 bg-otter-tint'}`}
        onClick={() => {
          setError('')
          speakText(text, speech, setError)
        }}>
        <Icon name="speaker" size={sentence ? 14 : 16} />
        {showLabel && label}
      </button>
      {error && (
        <button type="button" aria-label="关闭朗读错误" className="fixed inset-x-4 bottom-16 z-10 rounded-lg bg-otter-ink p-3 text-xs text-white"
          onClick={() => setError('')}><span role="alert">{error}</span> ×</button>
      )}
    </span>
  )
}
