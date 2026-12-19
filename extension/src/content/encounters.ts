// This set belongs to the document, not the current paint pass. A settings
// change, a DOM rewrite or a new inflection of the same word is not a new visit.
export function encounterTracker() {
  const seen = new Set<string>()
  async function record(ids: Set<string>) {
    const fresh = [...ids].filter(id => !seen.has(id))
    // Reserve every ID before awaiting the first batch, including later batches.
    fresh.forEach(id => seen.add(id))
    for (let i = 0; i < fresh.length; i += 200) {
      const batch = fresh.slice(i, i + 200)
      try {
        const result = await chrome.runtime.sendMessage({ type: 'RECORD_ENCOUNTERS', payload: batch })
        if (typeof result !== 'number') throw new Error('未能记录遇见次数')
      } catch {
        batch.forEach(id => seen.delete(id))
      }
    }
  }
  return { seen, record }
}
