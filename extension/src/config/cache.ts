export type CacheSettings = { days: number; limit: number }

export const defaultCache: CacheSettings = { days: 7, limit: 200 }
export const maxCache: CacheSettings = { days: 365, limit: 2000 }

function valid(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max
}

export function readCacheSettings(value: unknown): CacheSettings {
  const saved = value as Partial<CacheSettings> | undefined
  return {
    days: valid(saved?.days, maxCache.days) ? saved.days : defaultCache.days,
    limit: valid(saved?.limit, maxCache.limit) ? saved.limit : defaultCache.limit,
  }
}

export function validateCacheSettings({ days, limit }: CacheSettings) {
  if (!valid(days, maxCache.days)) throw new Error(`缓存有效期请输入 1–${maxCache.days} 之间的整数（天）`)
  if (!valid(limit, maxCache.limit)) throw new Error(`缓存条数请输入 1–${maxCache.limit} 之间的整数`)
}
