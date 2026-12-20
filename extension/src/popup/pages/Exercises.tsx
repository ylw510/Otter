import { useContext, useEffect, useState } from 'react'
import { bands, parseLevels } from '../../readingLevel'
import { weakWords } from '../../weakWords'
import { getMistakes } from '../../utils/storage'
import { wordMeaning } from '../../utils/wordMeaning'
import { estimateVocabulary, normalizeAnswer, sample } from '../../reader/study'
import { lesson } from '../../reader/lessons'
import type { Word } from '../../types'
import { speakText } from '../../utils/speakText'
import { ReadingPreferences } from '../readingPreferences'
import { SpeakButton } from '../components/SpeakButton'

export function Exercises({
  mode,
  words,
  day,
  back,
}: {
  mode: string
  words: Word[]
  day: string
  back: () => void
}) {
  return (
    <section className="px-4 pb-5">
      <div className="page-title">
        <button className="text-otter-accent" onClick={back}>
          ‹ 练习
        </button>
        <h2>{mode}</h2>
        <span />
      </div>
      {mode === '听写' ? (
        <Dictation words={words} />
      ) : mode === 'AI 短文' ? (
        <StoryMaker words={words} day={day} />
      ) : (
        <Assessment />
      )}
    </section>
  )
}

function Dictation({ words }: { words: Word[] }) {
  const [sentence, toggle] = useState(false)
  const [round, start] = useState<Word[]>([])
  const [i, move] = useState(0)
  const [missed, miss] = useState<Word[]>([])
  const [shown, show] = useState(false)
  const [answer, write] = useState('')
  const [error, report] = useState('')
  const { speech } = useContext(ReadingPreferences)
  const term = (w: Word) => (sentence ? w.sentence || '' : w.word)
  const available = words.filter((w) => /[a-z]/i.test(term(w)))
  const word = round[i]
  function begin(list: Word[]) {
    start(sample(list, 10))
    move(0)
    miss([])
    show(false)
    write('')
    report('')
  }
  if (!word)
    return (
      <div className="space-y-4">
        {round.length > 0 && (
          <div className="panel">
            本轮答对 {round.length - missed.length} / {round.length} 题
            {!!missed.length && (
              <button className="chip ml-2" onClick={() => begin(missed)}>
                重听错题
              </button>
            )}
          </div>
        )}
        <div className="flex gap-2">
          {['单词与短语', '收藏原句'].map((v, j) => (
            <button
              key={v}
              className="chip flex-1"
              aria-pressed={sentence === !!j}
              onClick={() => {
                toggle(!!j)
                begin([])
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <p>从词库随机抽取最多 10 题，忽略大小写和常见标点，保留单词内的撇号。</p>
        <button className="primary w-full" disabled={!available.length} onClick={() => begin(available)}>
          {available.length ? '开始听写' : '请先收藏英文词汇和原句'}
        </button>
      </div>
    )
  const target = term(word)
  const correct = normalizeAnswer(answer) === normalizeAnswer(target)
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (shown) {
          move(i + 1)
          show(false)
          write('')
          report('')
        } else {
          show(true)
          if (!correct) miss([...missed, word])
        }
      }}
    >
      <div className="rounded-2xl bg-otter-tint p-5 text-center">
        <p>
          第 {i + 1} / {round.length} 题
        </p>
        <button type="button" className="primary mt-3" onClick={() => speakText(target, speech, report)}>
          ▶ 播放
        </button>
        <button
          type="button"
          className="ml-4 text-otter-accent"
          onClick={() => speakText(target, { ...speech, rate: 0.7 }, report)}
        >
          慢速重听
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <input
        className="field"
        value={answer}
        autoComplete="off"
        spellCheck={false}
        readOnly={shown}
        onChange={(e) => write(e.target.value)}
        placeholder="写下听到的英文"
        aria-label="听写答案"
      />
      {shown && (
        <div className="panel break-words" role="status">
          <strong>{correct ? '回答正确' : '请核对拼写'}</strong>
          <p>{target}</p>
          <p>{wordMeaning(word)}</p>
        </div>
      )}
      <button className="primary w-full">
        {shown ? (i + 1 === round.length ? '查看成绩' : '下一题') : answer ? '检查答案' : '显示答案'}
      </button>
    </form>
  )
}

function StoryMaker({ words, day }: { words: Word[]; day: string }) {
  const [selected, choose] = useState<string[]>([])
  const [level, change] = useState('B1')
  const [story, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [search, find] = useState('')
  const terms = [...new Set(words.map((w) => w.word).filter((v) => /[a-z]/i.test(v) && v.length <= 100))]
  async function generate() {
    wait(true)
    report('')
    try {
      set((await lesson({ kind: 'story', terms: selected, level })).story)
    } catch (e) {
      report((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="space-y-3">
      <fieldset disabled={busy} className="space-y-3">
        <div className="flex justify-between gap-2">
          <button
            className="chip"
            onClick={async () => {
              try {
                const weak = weakWords(words, await getMistakes(), day).filter(
                  (w) => !w.removed && terms.includes(w.word.word),
                )
                if (!weak.length) return report('暂无薄弱词，可手动选词。')
                choose([...new Set(weak.map((w) => w.word.word))].slice(0, 10))
                report('')
                set('')
              } catch (e) {
                report((e as Error).message)
              }
            }}
          >
            从错题本选词
          </button>
          <select
            className="chip"
            aria-label="短文难度"
            value={level}
            onChange={(e) => {
              change(e.target.value)
              set('')
            }}
          >
            {bands.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <input className="field" placeholder="搜索词库" value={search} onChange={(e) => find(e.target.value)} />
        <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto">
          {[
            ...new Set([
              ...selected,
              ...terms.filter((t) => t.toLowerCase().includes(search.toLowerCase())).slice(0, 100),
            ]),
          ].map((t) => (
            <button
              className="chip break-all"
              key={t}
              aria-pressed={selected.includes(t)}
              disabled={!selected.includes(t) && selected.length >= 10}
              onClick={() => {
                choose(selected.includes(t) ? selected.filter((v) => v !== t) : [...selected, t])
                set('')
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-otter-muted">
        生成时向已配置的模型发送所选词和难度，可能收费。最多选择 10 个词。
      </p>
      <button className="primary w-full" disabled={!selected.length || busy} onClick={() => void generate()}>
        {busy ? '正在创作…' : '生成短文 · ' + selected.length + ' 词'}
      </button>
      {error && <p role="alert">{error}</p>}
      {story && (
        <div className="panel whitespace-pre-line text-base leading-relaxed" lang="en">
          <SpeakButton text={story} sentence />
          {story}
        </div>
      )}
    </div>
  )
}

function Assessment() {
  const [pool, load] = useState<string[][]>([])
  const [test, start] = useState<string[]>([])
  const [answers, set] = useState<boolean[]>([])
  const [error, report] = useState('')
  const count = 5
  useEffect(() => {
    void fetch(chrome.runtime.getURL('reading/levels.txt'))
      .then((r) => r.text())
      .then((data) => {
        const words = [...parseLevels(data).levels]
        const groups = bands.map((_, i) => words.filter(([, n]) => n === i).map(([w]) => w))
        if (groups.some((g) => g.length < count)) throw new Error()
        load(groups)
      })
      .catch(() => report('无法读取分级词表'))
  }, [])
  const scores = bands.map((_, i) => answers.slice(i * count, i * count + count).filter(Boolean).length)
  const result = estimateVocabulary(
    pool.map((g) => g.length),
    scores,
    count,
  )
  const word = test[answers.length]
  return (
    <div className="space-y-4">
      <p>每级随机抽 5 个词。请先回忆词义，再如实自评。结果仅估算内置词表内的识词量，不代表正式 CEFR 成绩。</p>
      {word ? (
        <div className="panel space-y-4 text-center">
          <span>
            {answers.length + 1} / {test.length}
          </span>
          <h3 className="text-2xl font-bold">
            {word} <SpeakButton text={word} />
          </h3>
          <div className="flex gap-2">
            {['不确定', '认识'].map((t, i) => (
              <button
                className={i ? 'primary flex-1' : 'chip flex-1'}
                key={t}
                onClick={() => set([...answers, !!i])}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {!!answers.length && (
            <div className="panel space-y-2">
              <strong className="text-base">
                约 {result.known} 词 · {result.level}
              </strong>
              {bands.map((b, i) => (
                <p key={b}>
                  {b} <progress max={5} value={scores[i]} /> {scores[i]} / 5
                </p>
              ))}
              <p>从 A1 起连续每级至少认识 4 个词，取最高通过级别。</p>
            </div>
          )}
          <button
            className="primary w-full"
            disabled={!pool.length}
            onClick={() => {
              start(pool.flatMap((g) => sample(g, count)))
              set([])
            }}
          >
            {test.length ? '重新评估' : '开始评估 · 30 题'}
          </button>
        </>
      )}
      {error}
    </div>
  )
}
