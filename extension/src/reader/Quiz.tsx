import { useState } from 'react'
import { lesson, type Question } from './lessons'

export function Quiz({ text }: { text: string }) {
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [items, set] = useState<Question[]>([])
  const [answers, answer] = useState<number[]>([])
  const [offset, move] = useState(0)
  const excerpt = text.slice(offset, offset + 5000)
  async function generate() {
    wait(true)
    report('')
    try {
      const result = await lesson({ kind: 'quiz', text: excerpt })
      set(result.questions)
      answer([])
    } catch (e) {
      report((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <section className="space-y-3 rounded-2xl bg-otter-tint p-5 text-sm">
      <h2 className="font-bold">阅读理解 · 3 道选择题</h2>
      {text.length > 5000 && (
        <select
          aria-label="出题片段"
          value={offset}
          disabled={busy}
          onChange={(e) => {
            move(+e.target.value)
            set([])
          }}
        >
          {Array.from({ length: Math.ceil(text.length / 5000) }, (_, i) => (
            <option value={i * 5000} key={i}>
              第 {i + 1} 段 · {text.slice(i * 5000, i * 5000 + 22)}…
            </option>
          ))}
        </select>
      )}
      <p>
        生成时将{offset || text.length > 5000 ? '所选片段' : '本文'}（{excerpt.length}{' '}
        字符）发送给模型，可能收费。判分在本机完成。
      </p>
      <button className="primary" disabled={busy} onClick={() => void generate()}>
        {busy ? '正在出题…' : items.length ? '重新出题' : '生成题目'}
      </button>
      {error && <p role="alert">{error}</p>}
      {items.map((q, i) => (
        <div className="space-y-2" key={i}>
          <strong>
            {i + 1}. {q.prompt}
          </strong>
          {q.choices.map((c, j) => (
            <button
              className="block text-left"
              key={j}
              disabled={answers[i] != null}
              onClick={() => answer((old) => Object.assign([...old], { [i]: j }))}
            >
              {answers[i] != null && j === q.answer ? '✓ ' : answers[i] === j ? '✗ ' : ''}
              {'ABCD'[j]}. {c}
            </button>
          ))}
          {answers[i] != null && (
            <p>
              {answers[i] === q.answer ? '正确' : '正确答案 ' + 'ABCD'[q.answer]} · {q.reason}
            </p>
          )}
        </div>
      ))}
      {!!items.length && items.every((_, i) => answers[i] != null) && (
        <strong>答对 {items.filter((q, i) => answers[i] === q.answer).length} / 3</strong>
      )}
    </section>
  )
}
