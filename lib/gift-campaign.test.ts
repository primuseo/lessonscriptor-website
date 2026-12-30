import { describe, it, expect, beforeEach } from 'vitest'
import {
  CAMPAIGN_ID,
  GIFT_SECONDS,
  FRIEND_COUPON_CODE,
  isInternalOrPlaceholderEmail,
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

  it('builds email with license key, friend code, Chrome Web Store P.S., and valid signed unsubscribe URL', () => {
    const { subject, html, text } = buildExistingCustomerGiftEmail({
      email: 'student@university.edu',
      licenseKey: 'abc-123-<tag>',
    })

    expect(subject).toContain('5 free AI hours')
    expect(text).toContain('2027NEWYEAR')
    expect(html).toContain('2027NEWYEAR')
    expect(text).toContain('https://lessonscriptor.com/en/?coupon=2027NEWYEAR#pricing')
    expect(text).toContain('https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp')
    expect(html).toContain('https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp')
    expect(html).not.toContain('<tag>')
    expect(html).toContain('&lt;tag&gt;')

    const match = text.match(/https:\/\/lessonscriptor\.com\/api\/unsubscribe\?[^\s]+/)
    expect(match).not.toBeNull()
    const params = new URL(match![0]).searchParams
    expect(params.get('email')).toBe('student@university.edu')
    expect(verifyUnsubscribeToken('student@university.edu', params.get('token') || '')).toBe(true)
  })
})
