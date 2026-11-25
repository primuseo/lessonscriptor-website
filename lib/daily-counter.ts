// Per-key daily counter, in memory. Production runs as a single container and
// Upstash is not configured there, so checkRateLimit() lets everything
// through; this is the limit that actually applies. A redeploy resets it,
// which is fine for abuse guards.
export function dailyCounter(limit: number) {
  const counts = new Map<string, { day: number; count: number }>()
  return {
    take(key: string, now = Date.now()): boolean {
      const day = Math.floor(now / 86_400_000)
      const entry = counts.get(key)
      if (!entry || entry.day !== day) {
        if (counts.size > 10_000) counts.clear()
        counts.set(key, { day, count: 1 })
        return true
      }
      if (entry.count >= limit) return false
      entry.count++
      return true
    },
  }
}
