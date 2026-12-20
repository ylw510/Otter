import { expect, it, vi } from 'vitest'
import { ParagraphTranslator } from './paragraphTranslator'

it('reuses paragraphs within one reading session and waits for retry after a failure', async () => {
  const request = vi.fn().mockResolvedValueOnce('译文').mockRejectedValueOnce(new Error('429')).mockResolvedValue('恢复')
  const translator = new ParagraphTranslator(request)
  expect(await translator.translate('one')).toBe('译文')
  await expect(translator.translate('two')).rejects.toThrow('429')
  await expect(translator.translate('three')).rejects.toThrow('429')
  expect(await translator.translate('one')).toBe('译文')
  expect(request).toHaveBeenCalledTimes(2)
  translator.resume()
  expect(await translator.translate('three')).toBe('恢复')
  expect(await new ParagraphTranslator(request).translate('one')).toBe('恢复')
})

it('limits individual paragraphs and total requests without charging duplicates', async () => {
  const request = vi.fn(async () => '译文')
  const translator = new ParagraphTranslator(request)
  await expect(translator.translate('a'.repeat(5001))).rejects.toThrow('过长')
  for (let i = 0; i < 20; i++) await translator.translate(String(i).padStart(5000, 'x'))
  expect(await translator.translate('0'.padStart(5000, 'x'))).toBe('译文')
  await expect(translator.translate('a')).rejects.toThrow('上限')
  expect(request).toHaveBeenCalledTimes(20)
})
