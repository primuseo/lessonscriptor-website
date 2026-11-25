// Daily Magic spending caps, from the token usage Groq bills. Request caps
// (daily-cap.ts, access.ts) count requests, but a request can cost from a
// tenth of a cent to several cents (12,000 characters, a long custom answer,
// the 5x pricier fallback model), so cost is capped too: per account, and for
// the whole service as a guard against bugs such as a client retry loop.
// In memory, like the other caps: a redeploy resets them.

// USD per 1M tokens (console.groq.com/docs/models, 2026-11-24). Billed
// completion tokens include reasoning tokens.
const PRICES: Record<string, { in: number; out: number }> = {
  'openai/gpt-oss-120b': { in: 0.15, out: 0.60 },
  'openai/gpt-oss-20b': { in: 0.075, out: 0.30 },
  'qwen/qwen3.8-27b': { in: 0.80, out: 4.00 },
}
// A model set through MAGIC_MODEL with no known price counts at the highest rate.
const FALLBACK_PRICE = { in: 0.80, out: 4.00 }

export type Usage = { prompt_tokens?: number; completion_tokens?: number } | null | undefined

export function costOf(model: string, usage: Usage): number {
  if (!usage) return 0
  const price = PRICES[model] ?? FALLBACK_PRICE
  return ((usage.prompt_tokens ?? 0) * price.in + (usage.completion_tokens ?? 0) * price.out) / 1e6
}

export function spendTracker({ accountUsd, totalUsd }: { accountUsd: number; totalUsd: number }) {
  let day = -1
  let total = 0
  let accounts = new Map<string, number>()
  const roll = (now: number) => {
    const today = Math.floor(now / 86_400_000)
    if (today !== day) { day = today; total = 0; accounts = new Map() }
  }
  return {
    // 'total' first: when the service is paused, everyone gets that message.
    check(email: string, now = Date.now()): 'ok' | 'account' | 'total' {
      roll(now)
      if (total >= totalUsd) return 'total'
      if ((accounts.get(email) ?? 0) >= accountUsd) return 'account'
      return 'ok'
    },
    // Returns true for the one record that takes the service over its budget,
    // so the route can log that moment once.
    record(email: string, usd: number, now = Date.now()): boolean {
      roll(now)
      const before = total
      total += usd
      if (accounts.size > 10_000) accounts.clear()
      accounts.set(email, (accounts.get(email) ?? 0) + usd)
      return before < totalUsd && total >= totalUsd
    },
  }
}

const envUsd = (name: string, fallback: number) => {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export const magicSpend = spendTracker({
  accountUsd: envUsd('MAGIC_ACCOUNT_DAILY_USD', 1),
  totalUsd: envUsd('MAGIC_DAILY_USD', 15),
})
