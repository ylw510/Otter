import { createRoot } from 'react-dom/client'
import { themeSurface } from './surfaceTheme'
import css from './surface.css?inline'

/** Keep Otter styles inside the shadow tree on third-party pages. */
export function mountSurface(host: HTMLElement, mode: ShadowRootMode = 'open') {
  themeSurface(host)
  const shadow = host.attachShadow({ mode })
  const style = document.createElement('style')
  style.textContent = css
  const mount = document.createElement('div')
  shadow.append(style, mount)
  return createRoot(mount)
}
