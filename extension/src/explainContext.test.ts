import { afterEach, expect, it, vi } from 'vitest'
import { evidence, modelInput, requestContext, strengthOf } from './explainContext'
import { defaults } from './popup/readingPreferences'

const page = {
  title: 'Rewrite AWS SDK',
  site: 'GitHub',
  before: '',
  after: ' Initially, it was implemented in C++. Then it changed.',
  previousParagraph: 'Intro. The AWS SDK library works.',
  nextParagraph: 'A new architecture.',
}
const term = { text: 'bloated', sentence: 'The library feels bloated.' }
afterEach(() => vi.unstubAllGlobals())

it('uses just the nearest two sentences across paragraph breaks in smart mode', () => {
  expect(strengthOf(undefined)).toBe('smart')
  expect(strengthOf('unexpected')).toBe('smart')
  expect(modelInput({ ...term, context: evidence('smart', page) })).toEqual({
    ...term,
    pageTitle: page.title,
    site: page.site,
    previousSentence: 'The AWS SDK library works.',
    nextSentence: 'Initially, it was implemented in C++.',
    domainHint: '软件开发',
  })
  expect(evidence('smart', { ...page, before: 'We agree. This is the closest.' }).previous).toBe(
    'This is the closest.',
  )
  expect(evidence('smart', { ...page, after: '' }).next).toBe(page.nextParagraph)
})

it('keeps bounded excerpts closest to the selection and sends no unrelated fields', () => {
  const long = 'X'.repeat(2500)
  const context = evidence('deep', {
    ...page,
    title: long,
    before: long + 'a',
    after: 'b' + long,
    previousParagraph: long + 'c',
    nextParagraph: 'd' + long,
  })
  const data = modelInput({ ...term, context, domain: '金融', refresh: true, more: true })
  expect(data.pageTitle).toHaveLength(180)
  expect(data.paragraphBefore).toBe('X'.repeat(799) + 'a')
  expect(data.paragraphAfter).toBe('b' + 'X'.repeat(799))
  expect(data.previousParagraph).toBe('X'.repeat(479) + 'c')
  expect(data.nextParagraph).toBe('d' + 'X'.repeat(479))
  expect(data.domain).toBe('金融')
  expect(data).not.toHaveProperty('refresh')
  expect(data).not.toHaveProperty('more')
  expect(data).not.toHaveProperty('domainHint')
  expect(modelInput({ ...term, context: { ...context, mode: 'lean' } })).toEqual(term)
})

it('uses the current sentence before titles and allows explicit domain overrides', () => {
  const input = { ...term, sentence: 'The patient has a bloated stomach.', context: evidence('smart', page) }
  expect(modelInput(input).domainHint).toBe('医学')
  expect(modelInput({ ...input, domain: '商业' }).domain).toBe('商业')
  expect(modelInput({ ...input, domain: 'unexpected' })).not.toHaveProperty('domain')
  expect(
    modelInput({ ...term, sentence: 'She lost her library card.', context: evidence('smart', page) }).domainHint,
  ).toBe('日常生活')
  expect(modelInput({ ...term, context: evidence('smart', { site: 'GitHub' }) })).not.toHaveProperty('domainHint')
})

it('asks on manual expansion, keeps hover limited and cancels a deep retry without a request', () => {
  const confirm = vi.fn(() => false)
  vi.stubGlobal('chrome', {})
  vi.stubGlobal('window', { confirm })
  expect(requestContext(defaults, page, 'hover')).toEqual({ mode: 'lean' })
  expect(confirm).not.toHaveBeenCalled()
  expect(requestContext(defaults, page, 'click')).toEqual({ mode: 'lean' })
  expect(requestContext(defaults, page, 'more')).toBeUndefined()
  confirm.mockReturnValue(true)
  expect(requestContext(defaults, page, 'click')?.mode).toBe('smart')
  expect(requestContext({ ...defaults, contextMode: 'lean' }, page, 'more')?.mode).toBe('deep')
  expect(requestContext({ ...defaults, contextAccepted: true }, page, 'hover')?.mode).toBe('smart')
  vi.stubGlobal('chrome', { extension: { inIncognitoContext: true } })
  expect(requestContext({ ...defaults, contextAccepted: true }, page, 'click')?.mode).toBe('lean')
})
