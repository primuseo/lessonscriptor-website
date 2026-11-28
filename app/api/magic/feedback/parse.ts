export type MagicFeedback = {
  rating: 'good' | 'bad'
  comment: string
  usage: string
  reply: boolean
  version: string
  lang: string
}

const TOOLS = new Set(['format', 'cleanup', 'organize', 'notes', 'custom', 'custom_rewrite'])

export function parseMagicFeedback(body: unknown): MagicFeedback | null {
  if (!body || typeof body !== 'object') return null
  const { rating, comment, usage, reply, version, lang } = body as Record<string, unknown>
  if (rating !== 'good' && rating !== 'bad') return null
  // Usage arrives as {tool: count}; keep known tools and whole counts only.
  const counts = usage && typeof usage === 'object'
    ? Object.entries(usage as Record<string, unknown>)
        .filter(([tool, n]) => TOOLS.has(tool) && Number.isInteger(n) && (n as number) > 0)
        .map(([tool, n]) => `${tool} ${Math.min(n as number, 9999)}`)
    : []
  return {
    rating,
    comment: typeof comment === 'string' ? comment.trim().slice(0, 2000) : '',
    usage: counts.join(', '),
    reply: reply === true,
    version: typeof version === 'string' ? version.slice(0, 20) : '',
    lang: typeof lang === 'string' ? lang.slice(0, 10) : '',
  }
}
