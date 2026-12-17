import { getActiveAdapter } from '../adapters'
import { APP_NAME, prefixedDomId } from '../brand'
import { getInputText } from '../utils/dom'
import { openRewritePanel } from './rewritePanel'

const SELECTORS = 'textarea, [contenteditable="true"], input[type="text"]'

function collectInputs(): HTMLElement[] {
  const adapter = getActiveAdapter()
  const fromAdapter = adapter?.getInputBoxes() ?? []
  const generic = Array.from(
    document.querySelectorAll<HTMLElement>(SELECTORS),
  )
  const seen = new Set<HTMLElement>()
  const out: HTMLElement[] = []
  for (const el of [...fromAdapter, ...generic]) {
    if (!seen.has(el)) {
      seen.add(el)
      out.push(el)
    }
  }
  return out
}

export function initWritingButtons() {
  let lastUrl = location.href
  const observer = new MutationObserver(() => {
    scanInputs()
    if (location.href !== lastUrl) {
      lastUrl = location.href
      window.setTimeout(scanInputs, 500)
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })
  window.addEventListener('popstate', () => {
    lastUrl = location.href
    window.setTimeout(scanInputs, 500)
  })
  scanInputs()
}

function scanInputs() {
  collectInputs().forEach(attachButton)
}

function attachButton(input: HTMLElement) {
  if (input.dataset.copilotWritingAttached) return
  input.dataset.copilotWritingAttached = 'true'

  const host = document.createElement('div')
  host.id = `${prefixedDomId('writing')}-${crypto.randomUUID()}`
  const shadow = host.attachShadow({ mode: 'open' })
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.textContent = '✦'
  btn.title = `AI 改写 (${APP_NAME})`
  btn.style.width = '32px'
  btn.style.height = '28px'
  btn.style.background = '#5045c8'
  btn.style.border = 'none'
  btn.style.borderRadius = '9px'
  btn.style.color = 'white'
  btn.style.fontSize = '18px'
  btn.style.cursor = 'pointer'
  btn.style.opacity = '0'
  btn.style.visibility = 'hidden'
  btn.style.transition = 'opacity 0.2s'
  btn.style.boxShadow = '0 2px 8px rgba(47,40,144,0.22)'
  shadow.appendChild(btn)
  document.body.appendChild(host)

  const reposition = () => {
    const r = input.getBoundingClientRect()
    const pad = 8
    host.style.cssText = [
      'position:fixed',
      'z-index:2147483640',
      `top:${r.bottom - 36 - pad}px`,
      `left:${r.right - 44 - pad}px`,
    ].join(';')
  }

  input.addEventListener('focus', () => {
    reposition()
    btn.style.visibility = 'visible'
    btn.style.opacity = '1'
  })
  const hideAfterBlur = () => {
    window.setTimeout(() => {
      if (document.activeElement !== input && shadow.activeElement !== btn) {
        btn.style.opacity = '0'
        btn.style.visibility = 'hidden'
      }
    }, 180)
  }
  input.addEventListener('blur', hideAfterBlur)
  btn.addEventListener('blur', hideAfterBlur)
  window.addEventListener('scroll', reposition, true)
  window.addEventListener('resize', reposition)

  btn.addEventListener('mousedown', (e) => {
    e.preventDefault()
  })

  btn.addEventListener('click', () => {
    const t = getInputText(input).trim()
    if (!t) return
    openRewritePanel(t, input)
  })
}
