export function applyTheme() {
  const media = matchMedia('(prefers-color-scheme: dark)')
  function refresh() {
    const theme = localStorage.otterTheme || 'system'
    document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
  }
  refresh()
  media.addEventListener('change', refresh)
  window.addEventListener('storage', refresh)
  window.addEventListener('otter-theme', refresh)
}
