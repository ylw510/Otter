/** Tell content scripts to refresh without broadcasting the vocabulary itself. */
export async function notifyHighlightsChanged() {
  for (const tab of await chrome.tabs.query({})) {
    if (tab.id == null || tab.incognito) continue
    void chrome.tabs.sendMessage(tab.id, { type: 'HIGHLIGHTS_CHANGED' })
      .catch(() => { /* restricted page or no content script */ })
  }
}

export function notifyWordsChanged(refreshHighlights = true): void {
  void chrome.runtime.sendMessage({ type: 'WORDS_CHANGED' }).catch(() => { /* popup closed */ })
  if (refreshHighlights) void notifyHighlightsChanged().catch(() => { /* extension reloaded */ })
}
