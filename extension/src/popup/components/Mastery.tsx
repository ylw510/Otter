import { useState } from 'react'
import { levels, levelNames } from '../../learning'
import type { Mastery, Word } from '../../types'
import { setMastery } from '../../utils/storage'

const colors = {
  new: 'bg-amber-50 text-amber-800',
  learning: 'bg-blue-50 text-blue-700',
  mastered: 'bg-emerald-50 text-emerald-800',
}

export function MasterySelect({ word }: { word: Word }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function change(mastery: Mastery) {
    setError('')
    setBusy(true)
    try {
      await setMastery({ id: word.id, mastery })
    } catch (e) {
      setError(e instanceof Error ? e.message : '修改掌握程度失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ml-auto shrink-0 text-xs">
      <select className={`cursor-pointer rounded-lg px-1.5 py-1 font-medium disabled:opacity-60 ${colors[word.mastery]}`}
        aria-label={`「${word.word}」的掌握程度`} disabled={busy}
        value={word.mastery} onChange={e => void change(e.target.value as Mastery)}>
        {levels.map(level => <option key={level} value={level}>{levelNames[level]}</option>)}
      </select>
      {error && <p className="max-w-28 text-otter-danger" role="alert">{error}</p>}
    </div>
  )
}
