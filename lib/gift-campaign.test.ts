import { describe, it, expect, beforeEach } from 'vitest'
import {
  CAMPAIGN_ID,
  GIFT_SECONDS,
  FRIEND_COUPON_CODE,
  GIFT_LOCALES,
  isInternalOrPlaceholderEmail,
  inferLocaleFromCustomer,
  buildExistingCustomerGiftEmail,
} from '@/lib/gift-campaign'
import { verifyUnsubscribeToken } from '@/lib/unsubscribe-token'

beforeEach(() => {
  process.env.UNSUBSCRIBE_SECRET = 'test-secret'
})

describe('gift-campaign helpers', () => {
  it('uses the expected campaign constants', () => {
    expect(CAMPAIGN_ID).toBe('newyear-2027-gift')
    expect(GIFT_SECONDS).toBe(18000)
    expect(FRIEND_COUPON_CODE).toBe('2027NEWYEAR')
  })

  it('filters out internal and placeholder email domains', () => {
    expect(isInternalOrPlaceholderEmail('marketing@primuseo.com')).toBe(true)
    expect(isInternalOrPlaceholderEmail('pierre.girardot@canva.com')).toBe(true)
    expect(isInternalOrPlaceholderEmail('gift-123@gift.lessonscriptor.internal')).toBe(true)
    expect(isInternalOrPlaceholderEmail('trial-abc@trial.lessonscriptor.internal')).toBe(true)
    expect(isInternalOrPlaceholderEmail('student@university.edu')).toBe(false)
    expect(isInternalOrPlaceholderEmail('alice@gmail.com')).toBe(false)
  })

  it('infers locale from Stripe country, city, and email TLD fallback', () => {
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'FR' })).toBe('fr')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'CH', city: 'Blonay - Saint-Légier' })).toBe('fr')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'CH', city: 'Zurich' })).toBe('de')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'BR' })).toBe('pt')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'ES' })).toBe('es')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'CL' })).toBe('es')
    expect(inferLocaleFromCustomer({ email: 'a@hotmail.de', country: 'DE' })).toBe('de')
    expect(inferLocaleFromCustomer({ email: 'a@libero.it', country: 'MC' })).toBe('it')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'MC' })).toBe('fr')
    expect(inferLocaleFromCustomer({ email: 'a@example.de' })).toBe('de')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'US' })).toBe('en')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'CA' })).toBe('en')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'GB' })).toBe('en')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'AU' })).toBe('en')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'GR' })).toBe('en')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'PL' })).toBe('en')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'SE' })).toBe('en')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'TH' })).toBe('en')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com', country: 'SG' })).toBe('en')
    expect(inferLocaleFromCustomer({ email: 'a@gmail.com' })).toBe('en')
  })

  it('builds localized emails for all 7 locales with localized URLs, escaping, and signed unsubscribe links', () => {
    for (const locale of GIFT_LOCALES) {
      const { subject, html, text } = buildExistingCustomerGiftEmail({
        email: 'student@university.edu',
        licenseKey: 'abc-123-<tag>',
        locale,
      })

      expect(subject.length).toBeGreaterThan(10)
      expect(text).toContain('2027NEWYEAR')
      expect(html).toContain('2027NEWYEAR')
      expect(text).toContain(`https://lessonscriptor.com/${locale}?coupon=2027NEWYEAR#pricing`)
      expect(html).toContain(`https://lessonscriptor.com/${locale}?coupon=2027NEWYEAR#pricing`)
      expect(text).toContain('https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp')
      expect(html).toContain('https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp')
      expect(html).not.toContain('<tag>')
      expect(html).toContain('&lt;tag&gt;')

      const match = text.match(/https:\/\/lessonscriptor\.com\/api\/unsubscribe\?[^\s]+/)
      expect(match).not.toBeNull()
      const params = new URL(match![0]).searchParams
      expect(params.get('email')).toBe('student@university.edu')
      expect(params.get('locale')).toBe(locale)
      expect(verifyUnsubscribeToken('student@university.edu', params.get('token') || '')).toBe(true)
    }
  })

  it('uses formal Sie/Ihr in German', () => {
    const { subject, text } = buildExistingCustomerGiftEmail({
      email: 'kunde@example.de',
      licenseKey: 'key-1',
      locale: 'de',
    })
    expect(subject).toContain('Ihr')
    expect(text).toContain('Sie')
    expect(text).toContain('Ihrem Konto')
  })

  it('defaults to English when locale is omitted', () => {
    const { subject, text } = buildExistingCustomerGiftEmail({
      email: 'student@university.edu',
      licenseKey: 'abc-123',
    })
    expect(subject).toBe('A thank-you gift: 5 free AI hours added to your LessonScriptor account')
    expect(text).toContain('https://lessonscriptor.com/en?coupon=2027NEWYEAR#pricing')
  })
})
