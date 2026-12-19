import { useEffect, useState } from 'react'
import { pronunciation } from '../../utils/pronunciation'

export function Phonetic({ text }: { text: string }) {
  const [value, setValue] = useState('')
  useEffect(() => {
    let cancelled = false
    void pronunciation(text).then(result => {
      if (!cancelled) setValue(result)
    }).catch(() => { /* A missing dictionary must not block vocabulary or speech. */ })
    return () => { cancelled = true }
  }, [text])
  if (!value) return null
  return (
    <p className="mt-0.5 flex items-baseline gap-2 text-otter-muted">
      <span className="text-xs" title="美式发音">美</span>
      <span lang="en-US-fonipa" className="text-sm">{value}</span>
    </p>
  )
}
