import { describe, it, expect, beforeEach } from 'vitest'
import { resolveLocale, buildWelcomeEmail, buildRepeatPurchaseEmail, buildCouponGiftEmail, buildUnsubscribeUrl } from '@/lib/welcome-email'

beforeEach(() => {
  process.env.UNSUBSCRIBE_SECRET = 'test-secret'
})

describe('resolveLocale', () => {
  it('keeps a supported locale', () => expect(resolveLocale('fr')).toBe('fr'))
  it('falls back to en for an unsupported string', () => expect(resolveLocale('xx')).toBe('en'))
  it('falls back to en for undefined', () => expect(resolveLocale(undefined)).toBe('en'))
})

describe('buildWelcomeEmail', () => {
  it('uses the customer name when provided', () => {
    const { text } = buildWelcomeEmail('en', 'Stephen', 'stephen@example.com')
    expect(text).toContain('Hi Stephen,')
  })
  it('uses the anonymous greeting when name is missing', () => {
    const { text } = buildWelcomeEmail('en', null, 'buyer@example.com')
    expect(text).toContain('Hi there,')
  })
  it('returns a localized subject for fr', () => {
    const { subject } = buildWelcomeEmail('fr', 'Marie', 'marie@example.com')
    expect(subject).toContain('Bienvenue')
  })
  it('falls back to the English template for an unknown locale', () => {
    const { subject } = buildWelcomeEmail('xx', 'x', 'x@example.com')
    expect(subject).toContain('Welcome to LessonScriptor')
  })
  it('escapes HTML-significant characters in the name', () => {
    const { html } = buildWelcomeEmail('en', '<b>x</b>', 'buyer@example.com')
    expect(html).not.toContain('<b>x</b>')
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;')
  })
  it('includes a working unsubscribe link in both html and text', () => {
    const { html, text } = buildWelcomeEmail('en', 'Stephen', 'buyer@example.com')
    const url = buildUnsubscribeUrl('buyer@example.com', 'en')
    expect(text).toContain(url)
    expect(html).toContain(`href="${url.replace(/&/g, '&amp;')}"`)
  })
})

describe('buildUnsubscribeUrl', () => {
  it('produces a stable, verifiable link for the same email', () => {
    const url = buildUnsubscribeUrl('buyer@example.com', 'fr')
    expect(url).toMatch(/^https:\/\/lessonscriptor\.com\/api\/unsubscribe\?/)
    expect(url).toContain('email=buyer%40example.com')
    expect(url).toContain('locale=fr')
  })
})

describe('buildWelcomeEmail with a license key', () => {
  it('includes the license key in both text and html when provided', () => {
    const { text, html } = buildWelcomeEmail('en', 'Stephen', 'buyer@example.com', 'abc-123-key')
    expect(text).toContain('abc-123-key')
    expect(html).toContain('abc-123-key')
  })

  it('omits any key content when licenseKey is null', () => {
    const { text } = buildWelcomeEmail('en', 'Stephen', 'buyer@example.com', null)
    expect(text).not.toMatch(/license key/i)
  })

  it('omits any key content when licenseKey is not passed at all', () => {
    const { text } = buildWelcomeEmail('en', 'Stephen', 'buyer@example.com')
    expect(text).not.toMatch(/license key/i)
  })

  it('localizes the key line for fr', () => {
    const { text } = buildWelcomeEmail('fr', 'Marie', 'marie@example.com', 'xyz-789')
    expect(text).toContain('Votre clé de licence')
    expect(text).toContain('xyz-789')
  })
})

describe('buildRepeatPurchaseEmail', () => {
  it('includes the license key and a Chrome Web Store review link', () => {
    const { text, html } = buildRepeatPurchaseEmail('en', 'Stephen', 'buyer@example.com', 'abc-123-key')
    expect(text).toContain('abc-123-key')
    expect(html).toContain('abc-123-key')
    expect(text).toContain('https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp')
    expect(html).toContain('https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp')
  })

  it('uses a distinct subject from the first-purchase welcome email', () => {
    const welcome = buildWelcomeEmail('en', 'Stephen', 'buyer@example.com', 'abc-123-key')
    const repeat = buildRepeatPurchaseEmail('en', 'Stephen', 'buyer@example.com', 'abc-123-key')
    expect(repeat.subject).not.toBe(welcome.subject)
  })

  it('uses the anonymous greeting when name is missing', () => {
    const { text } = buildRepeatPurchaseEmail('en', null, 'buyer@example.com', 'abc-123-key')
    expect(text).toContain('Hi there,')
  })

  it('escapes HTML-significant characters in the name', () => {
    const { html } = buildRepeatPurchaseEmail('en', '<b>x</b>', 'buyer@example.com', 'abc-123-key')
    expect(html).not.toContain('<b>x</b>')
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;')
  })

  it('includes a working unsubscribe link', () => {
    const { html, text } = buildRepeatPurchaseEmail('en', 'Stephen', 'buyer@example.com', 'abc-123-key')
    const url = buildUnsubscribeUrl('buyer@example.com', 'en')
    expect(text).toContain(url)
    expect(html).toContain(`href="${url.replace(/&/g, '&amp;')}"`)
  })

  it('localizes the subject and review ask for fr', () => {
    const { subject, text } = buildRepeatPurchaseEmail('fr', 'Marie', 'marie@example.com', 'xyz-789')
    expect(subject).toContain('LessonScriptor')
    expect(text).toContain('xyz-789')
    expect(text).toContain('Chrome Web Store')
  })

  it('falls back to the English template for an unknown locale', () => {
    const { subject } = buildRepeatPurchaseEmail('xx', 'x', 'x@example.com', 'key-1')
    expect(subject).toContain('LessonScriptor')
  })

  it('includes a localized bonus line only when bonusHours > 0', () => {
    const without = buildRepeatPurchaseEmail('fr', 'Marie', 'marie@example.com', 'xyz-789')
    expect(without.text).not.toContain('Bonus appliqué')

    const withBonus = buildRepeatPurchaseEmail('fr', 'Marie', 'marie@example.com', 'xyz-789', 5)
    expect(withBonus.text).toContain('+5 heures')
    expect(withBonus.html).toContain('+5 heures')
  })
})

describe('buildWelcomeEmail with bonusHours', () => {
  it('omits bonus text when bonusHours is omitted or 0', () => {
    expect(buildWelcomeEmail('en', 'Sam', 'sam@example.com', 'k1').text).not.toContain('Bonus applied')
    expect(buildWelcomeEmail('en', 'Sam', 'sam@example.com', 'k1', 0).text).not.toContain('Bonus applied')
  })

  it('includes localized bonus text when bonusHours > 0', () => {
    const en = buildWelcomeEmail('en', 'Sam', 'sam@example.com', 'k1', 5)
    expect(en.text).toContain('+5 free AI hours')
    expect(en.html).toContain('+5 free AI hours')

    const zh = buildWelcomeEmail('zh', null, 'sam@example.com', 'k1', 5)
    expect(zh.text).toContain('+5 小时')
  })
})

describe('buildCouponGiftEmail', () => {
  it('includes code, hours, license key, Chrome Web Store link, and unsubscribe URL', () => {
    const { subject, html, text } = buildCouponGiftEmail('fr', 'marie@example.com', 'uuid-key-1', 3, 'BLOG3H')
    expect(subject).toContain('3')
    expect(text).toContain('BLOG3H')
    expect(text).toContain('uuid-key-1')
    expect(text).toContain('https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp')
    const url = buildUnsubscribeUrl('marie@example.com', 'fr')
    expect(text).toContain(url)
    expect(html).toContain(`href="${url.replace(/&/g, '&amp;')}"`)
  })
})
