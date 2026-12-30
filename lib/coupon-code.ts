export const COUPON_CODE_RE = /^[A-Z0-9_-]{3,32}$/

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
