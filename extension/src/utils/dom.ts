/** 用选区的位置取原句，避免同一段里重复出现的单词共用第一个句子。 */
export function getContextSentence(selectedText: string, source?: Range): string {
  return selectionContext(selectedText, source)?.sentence ?? ''
}

export function selectionContext(selectedText: string, source?: Range) {
  const selection = window.getSelection()
  const range = source ?? (selection?.rangeCount ? selection.getRangeAt(0) : undefined)
  if (!range) return
  const container = range.commonAncestorContainer
  let parent = container instanceof Element ? container : container.parentElement
  if (!parent) return
  // A word inside emphasis or a link still belongs to the surrounding sentence.
  while (parent.matches('a,b,em,i,mark,small,span,strong,u') && parent.parentElement &&
    !parent.parentElement.matches('body,html') && !parent.hasAttribute('contenteditable')) {
    parent = parent.parentElement
  }

  const text = parent.textContent ?? ''
  const before = range.cloneRange()
  before.selectNodeContents(parent)
  before.setEnd(range.startContainer, range.startOffset)
  const offset = before.toString().length
  const start = text.indexOf(selectedText, offset)
  if (start < 0) return { sentence: selectedText, offset: 0 }
  const end = start + selectedText.length
  const stops = '.!?。！？'
  let left = start
  let right = end
  while (left > 0 && !stops.includes(text[left - 1])) left--
  while (right < text.length && !stops.includes(text[right])) right++
  if (right < text.length) right++
  // Avoid sending whole paragraphs from pages without sentence punctuation.
  if (right - left > 5000) {
    left = Math.max(left, start - 150)
    right = Math.min(right, end + 150)
  }
  const raw = text.slice(left, right)
  return { sentence: raw.trim(), offset: start - left - (raw.length - raw.trimStart().length) }
}

/** 用于展示的站点标签（X / GitHub / hostname） */
export function siteLabel(): string {
  const h = location.hostname.replace(/^www\./, '')
  if (h === 'x.com' || h === 'twitter.com') return 'X'
  if (h.includes('github')) return 'GitHub'
  return h
}

export function getInputText(el: HTMLElement): string {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    return el.value
  }
  return el.innerText || el.textContent || ''
}

/**
 * 仅改 contenteditable 的 textContent 不会更新 X / React(Lexical 等) 的内部草稿，
 * 界面上可能短暂看到英文，「发送」仍提交内存里的旧文本。
 * 用 execCommand insertText 模拟用户输入，使框架同步状态。
 */
function setContentEditableText(root: HTMLElement, text: string): void {
  const target =
    root.isContentEditable && root.getAttribute('contenteditable') !== 'false'
      ? root
      : (root.querySelector('[contenteditable="true"]') as HTMLElement | null) ??
        root

  target.focus()

  const sel = window.getSelection()
  if (!sel) {
    target.textContent = text
    target.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: text,
      }),
    )
    return
  }

  const range = document.createRange()
  range.selectNodeContents(target)
  sel.removeAllRanges()
  sel.addRange(range)

  const ok =
    typeof document.execCommand === 'function' &&
    document.execCommand('insertText', false, text)

  if (!ok) {
    target.textContent = text
    target.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: text,
      }),
    )
  }
}

/** 尽量兼容 React 受控输入（如 X / GitHub 文本框） */
export function setInputText(el: HTMLElement, text: string): void {
  if (el instanceof HTMLTextAreaElement) {
    const set = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )?.set
    set?.call(el, text)
  } else if (el instanceof HTMLInputElement) {
    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set
    set?.call(el, text)
  } else {
    setContentEditableText(el, text)
    return
  }
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}
