import type { FocusAction, MistakeDay, Activity, ReviewRequest, PracticeRequest, SetMasteryRequest, SaveWordRequest, Word } from '../types'
import type { DbCommand } from '../db/protocol'

type WordCommand = Extract<DbCommand, { type: 'GET_WORDS' | 'SAVE_WORD' | 'UPDATE_WORD' | 'DELETE_WORD' | 'SET_MASTERY' | 'GET_ACTIVITY' | 'GET_MISTAKES' | 'FOCUS_ACTION' }>
  | { type: 'RATE_REVIEW'; payload: ReviewRequest }
  | { type: 'CHECK_PRACTICE'; payload: PracticeRequest }
const RELOAD = '扩展已重新加载，请刷新本页面后再试（Extension context invalidated）。'

async function request(command: WordCommand): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    if (!globalThis.chrome?.runtime?.id) throw new Error(RELOAD)
    const result: unknown = await Promise.race([
      chrome.runtime.sendMessage(command),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('词库请求超时，请重试')), 18_000)
      }),
    ])
    if (result && typeof result === 'object' && 'error' in result && typeof result.error === 'string') {
      throw new Error(result.error)
    }
    return result
  } catch (error) {
    if (error instanceof Error && /extension context invalidated/i.test(error.message)) {
      throw new Error(RELOAD, { cause: error })
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

async function writeWord(command: Extract<WordCommand, { type: 'RATE_REVIEW' | 'CHECK_PRACTICE' | 'SAVE_WORD' | 'UPDATE_WORD' | 'SET_MASTERY' }>): Promise<Word> {
  const result = await request(command)
  if (!result || typeof result !== 'object' ||
      !('id' in result) || typeof result.id !== 'string' || !result.id ||
      !('word' in result) || typeof result.word !== 'string') {
    throw new Error('保存词条失败')
  }
  return result as Word
}

export function saveWord(payload: SaveWordRequest): Promise<Pick<Word, 'id' | 'word'>> {
  return writeWord({ type: 'SAVE_WORD', payload })
}

export function updateExplanation(id: string, explanation: string) {
  return writeWord({ type: 'UPDATE_WORD', payload: { id, explanation } })
}

export function updateWord(id: string, translation: string) {
  return writeWord({ type: 'UPDATE_WORD', payload: { id, translation } })
}

export function rateReview(payload: ReviewRequest) {
  return writeWord({ type: 'RATE_REVIEW', payload })
}

export function checkPractice(payload: PracticeRequest) {
  return writeWord({ type: 'CHECK_PRACTICE', payload })
}

export async function getActivity(): Promise<Activity[]> {
  const activity = await request({ type: 'GET_ACTIVITY' })
  if (!Array.isArray(activity)) throw new Error('读取学习记录失败')
  return activity
}

export function setMastery(payload: SetMasteryRequest) {
  return writeWord({ type: 'SET_MASTERY', payload })
}

export async function deleteWord(id: string): Promise<void> {
  const deleted = await request({ type: 'DELETE_WORD', payload: { id } })
  if (deleted !== id) throw new Error('删除词条失败')
}

export async function getWords(): Promise<Word[]> {
  const words = await request({ type: 'GET_WORDS' })
  if (!Array.isArray(words)) throw new Error('读取词库失败')
  return words
}

export async function getMistakes(): Promise<MistakeDay[]> {
  const data = await request({ type: 'GET_MISTAKES' })
  if (!Array.isArray(data)) throw new Error('读取错题记录失败')
  return data
}

export async function focusAction(id: string, action: FocusAction['action']) {
  if (await request({ type: 'FOCUS_ACTION', payload: { id, action } }) !== true) throw new Error('保存专项记录失败')
}
