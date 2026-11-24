// USD per 1M tokens. Billed output tokens include reasoning tokens.
// gpt-oss and qwen3.8: console.groq.com/docs/models, 2026-11-24.
// qwen3.6 is served but no longer on that page: price from third-party
// trackers (getmaxim.ai, usagepricing.com, dated 2026-08).
export const PRICES = {
  'openai/gpt-oss-120b': { in: 0.15, out: 0.60 },
  'openai/gpt-oss-20b': { in: 0.075, out: 0.30 },
  'qwen/qwen3.8-27b': { in: 0.80, out: 4.00 },
  'qwen/qwen3.6-27b': { in: 0.60, out: 3.00 },
}

export function costOf(model, usage) {
  const p = PRICES[model]
  if (!p || !usage) return 0
  return ((usage.prompt || 0) * p.in + (usage.completion || 0) * p.out) / 1e6
}
