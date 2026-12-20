const hosts = new Set<HTMLElement>()
let preference: 'light' | 'dark' | undefined
const scheme = globalThis.matchMedia?.('(prefers-color-scheme: dark)')

export function isDark() {
  return preference ? preference === 'dark' : !!scheme?.matches
}

export function themeSurface(host: HTMLElement) {
  hosts.add(host)
  host.toggleAttribute('data-otter-dark', isDark())
}

export function setSurfaceTheme(theme?: 'light' | 'dark') {
  preference = theme
  for (const host of hosts) {
    if (!host.isConnected) hosts.delete(host)
    else themeSurface(host)
  }
}

scheme?.addEventListener('change', () => setSurfaceTheme(preference))
