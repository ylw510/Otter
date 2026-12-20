import { localDay } from '../learning'
import type { DirectConfig } from '../config/direct'

export const usageKey = 'otter_ai_usage'
export type Usage = {
  day: string
  model: string
  requests: number
  unknown: number
  input: number
  output: number
}
export function aggregate(rows: Usage[], model: string, day: string, input?: number, output?: number) {
  const row = rows.find((v) => v.model === model && v.day === day) ?? {
    model,
    day,
    requests: 0,
    unknown: 0,
    input: 0,
    output: 0,
  }
  const known = [input, output].every((v) => Number.isSafeInteger(v) && Number(v) >= 0)
  return [
    {
      ...row,
      requests: row.requests + 1,
      unknown: row.unknown + Number(!known),
      input: row.input + (known ? input! : 0),
      output: row.output + (known ? output! : 0),
    },
    ...rows.filter((v) => v !== row),
  ].slice(0, 1000)
}

let writes = Promise.resolve()
export function countRequest(cfg: DirectConfig, usage?: { prompt_tokens?: number; completion_tokens?: number }) {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return
  writes = writes
    .then(async () => {
      const rows = (await chrome.storage.local.get(usageKey))[usageKey] ?? []
      await chrome.storage.local.set({
        [usageKey]: aggregate(
          rows as Usage[],
          cfg.provider + ' / ' + cfg.model,
          localDay(),
          usage?.prompt_tokens,
          usage?.completion_tokens,
        ),
      })
    })
    .catch(() => {})
  return writes
}
