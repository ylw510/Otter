import { phraseAt } from '../phrases'

// Resolve an offset within the original sentence, including text split by
// highlighted words. This disambiguates repeated words in different phrases.
export function tappedTerm(line: HTMLElement, x: number, y: number) {
  const caret = document.caretRangeFromPoint(x, y)
  if (!caret || !line.contains(caret.startContainer)) return
  const prefix = document.createRange()
  prefix.selectNodeContents(line)
  prefix.setEnd(caret.startContainer, caret.startOffset)
  const offset = prefix.toString().length
  const sentence = line.textContent ?? ''
  for (const item of sentence.matchAll(/[a-z]+(?:['’-][a-z]+)*/gi)) {
    if (item.index > offset) break
    if (item.index + item[0].length < offset) continue
    return { text: item[0], phrase: phraseAt(sentence, item.index, item[0].length) }
  }
}
