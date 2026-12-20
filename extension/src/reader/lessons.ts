import { bands } from '../readingLevel'
export type Question = { prompt: string; choices: string[]; answer: number; reason: string }
export type Lesson = { kind: 'quiz'; text: string } | { kind: 'story'; terms: string[]; level: string }

export function lessonPrompt(task: Lesson) {
  if (task.kind === 'quiz' && typeof task.text === 'string' && task.text.trim() && task.text.length <= 5000) {
    return {
      input: { text: task.text },
      system:
        'Write 3 English reading comprehension questions based only on the provided passage. Return JSON {"questions":[{"prompt":"question","choices":["a","b","c","d"],"answer":0,"reason":"中文解析，引用原文依据"}]}. Each answer is the zero-based index of the one correct choice. Vary answer positions.',
    }
  }
  if (
    task.kind === 'story' &&
    bands.includes(task.level) &&
    Array.isArray(task.terms) &&
    task.terms.length > 0 &&
    task.terms.length <= 10 &&
    task.terms.every((v) => typeof v === 'string' && /[a-z]/i.test(v) && v.length <= 100)
  ) {
    return {
      input: { text: task.terms.join('\n') },
      system:
        'Write an original coherent 100–160 word English story at CEFR ' +
        task.level +
        ' using every supplied word or phrase naturally. Preserve each target spelling when possible. Return plain English story only.',
    }
  }
  throw new Error('请检查文章或选词')
}

export function questions(raw: string): Question[] {
  const invalid = new Error('题目格式错误，请重试或更换模型')
  let rows
  try {
    rows = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/gi, '')).questions
  } catch {
    throw invalid
  }
  const valid = (v: unknown) => typeof v === 'string' && v.trim() && v.length < 2000
  if (!Array.isArray(rows) || rows.length !== 3) throw invalid
  return rows.map((q) => {
    if (
      !valid(q?.prompt) ||
      !valid(q.reason) ||
      !Array.isArray(q.choices) ||
      q.choices.length !== 4 ||
      !q.choices.every(valid) ||
      new Set(q.choices).size !== 4 ||
      !Number.isInteger(q.answer) ||
      q.answer < 0 ||
      q.answer > 3
    )
      throw invalid
    return { prompt: q.prompt, choices: q.choices, answer: q.answer, reason: q.reason }
  })
}

export async function lesson(payload: Lesson) {
  const result = await chrome.runtime.sendMessage({ type: 'LESSON', payload })
  if (!result || result.error) throw new Error(result?.error || '生成失败')
  return result as { questions: Question[]; story: string }
}
