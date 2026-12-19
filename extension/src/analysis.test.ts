import { expect, it } from 'vitest'
import { formatSummary, splitSummary } from './analysis'

it('formats a structured result as searchable, editable text and separates its context', () => {
  const json = JSON.stringify({ pos: ' v. ', meaning: ' 奔跑 ', context: '此处指正在跑步。' })
  const result = formatSummary('```json\n' + json + '\n```')
  expect(result).toBe('v. 奔跑\n当前语境：此处指正在跑步。')
  expect(splitSummary(result)).toEqual({ meaning: 'v. 奔跑', context: '此处指正在跑步。' })
})

it('accepts sentence translations and preserves older plain text', () => {
  expect(formatSummary('{"meaning":"我会游泳。"}')).toBe('我会游泳。')
  const text = '手写释义\n补充说明'
  expect(splitSummary(formatSummary(text))).toEqual({ meaning: text, context: '' })
})

it('rejects incomplete or missing structured meanings', () => {
  expect(() => formatSummary('```json\n```')).toThrow('未返回释义')
  expect(() => formatSummary('{"meaning":')).toThrow('不完整')
  expect(() => formatSummary('{"meaning":42}')).toThrow('未返回释义')
})
