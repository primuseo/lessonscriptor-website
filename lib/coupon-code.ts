export const COUPON_CODE_RE = /^[A-Z0-9_-]{3,32}$/

export const SUPPORTED_USER_LOCALES = ['en', 'fr', 'es', 'de', 'pt', 'it', 'zh'] as const

export function normalizeStoredLocale(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().toLowerCase()
  return (SUPPORTED_USER_LOCALES as readonly string[]).includes(normalized) ? normalized : null
}

export function normalizeCouponCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().toUpperCase()
  return COUPON_CODE_RE.test(normalized) ? normalized : null
}

export function encodeClientReferenceId(locale: string, couponCode?: string | null): string {
  const safeLocale = typeof locale === 'string' && locale.trim() ? locale.trim() : 'en'
  const normalized = normalizeCouponCode(couponCode)
  return normalized ? `${safeLocale}__${normalized}` : safeLocale
}

export function parseClientReferenceId(raw: unknown): { locale: string; couponCode: string | null } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { locale: 'en', couponCode: null }
  }
  const value = raw.trim()
  const idx = value.indexOf('__')
  if (idx === -1) {
    return { locale: value, couponCode: null }
  }
  const locale = value.slice(0, idx) || 'en'
  const couponCode = normalizeCouponCode(value.slice(idx + 2))
  return { locale, couponCode }
}

export function effectivePackPricing(
  basePrice: number,
  basePer: number,
  bonusHours: number
): { baseHours: number; totalHours: number; effectivePer: number } {
  const baseHours = basePer > 0 ? Math.round(basePrice / basePer) : 0
  const safeBonus = Number.isFinite(bonusHours) && bonusHours > 0 ? bonusHours : 0
  const totalHours = baseHours + safeBonus
  const effectivePer = totalHours > 0 ? basePrice / totalHours : basePer
  return { baseHours, totalHours, effectivePer }
}
