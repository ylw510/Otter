import { DOM_ID_PREFIX } from '../brand'

export const exclude = `script,style,noscript,template,pre,code,kbd,textarea,input,select,button,svg,canvas,form,nav,aside,footer,
  [hidden],[aria-hidden="true"],[role="textbox"],[role="navigation"],[role="dialog"],[role="menu"],
  [contenteditable]:not([contenteditable="false"]),[id^="${DOM_ID_PREFIX}-"]`

export function articleRoot() {
  const visible = (el: Element) => !el.closest(exclude) && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  const articles = [...document.querySelectorAll('article')].filter(visible)
  if (articles.length === 1) return articles[0]
  return [...document.querySelectorAll('main,[role="main"]')].find(visible) ?? document.body
}
