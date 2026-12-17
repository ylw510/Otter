import { createRoot } from 'react-dom/client'
import css from './surface.css?inline'

/** Keep Otter styles inside the shadow tree on third-party pages. */
export function mountSurface(host: HTMLElement) {
  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = css
  const mount = document.createElement('div')
  shadow.append(style, mount)
  return createRoot(mount)
}
