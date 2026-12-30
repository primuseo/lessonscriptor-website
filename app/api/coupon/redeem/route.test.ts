import { describe, it, expect, vi, beforeEach } from 'vitest'

const { sqlMock, rateLimitMock, validateCouponMock, redeemCouponMock, sendCouponGiftEmailMock } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  rateLimitMock: vi.fn(),
  validateCouponMock: vi.fn(),
  redeemCouponMock: vi.fn(),
  sendCouponGiftEmailMock: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ getDb: () => sqlMock }))
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: rateLimitMock,
  getClientIp: () => '1.2.3.4',
}))
vi.mock('@/lib/coupons', async () => {
  const actual = await vi.importActual<typeof import('@/lib/coupons')>('@/lib/coupons')
  return {
    ...actual,
    validateCoupon: validateCouponMock,
    redeemCouponAtomic: redeemCouponMock,
  }
})
vi.mock('@/lib/welcome-email', () => ({
  sendCouponGiftEmail: sendCouponGiftEmailMock,
}))

import { POST } from './route'

function req(body: unknown) {
  return new Request('https://lessonscriptor.com/api/coupon/redeem', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof POST>[0]
}

beforeEach(() => {
  rateLimitMock.mockReset().mockResolvedValue({ success: true, headers: {} })
  validateCouponMock.mockReset()
  redeemCouponMock.mockReset()
  sendCouponGiftEmailMock.mockReset().mockResolvedValue(undefined)
})

describe('POST /api/coupon/redeem', () => {
  it('redeems a free_hours coupon, emails the license key, and does NOT leak license_key in JSON', async () => {
    validateCouponMock.mockResolvedValueOnce({
      valid: true,
      coupon: { code: 'BLOG5', kind: 'free_hours', seconds: 18000, hours: 5, expiresAt: null, label: 'Blog' },
    })
    redeemCouponMock.mockResolvedValueOnce({
      applied: true,
      seconds: 18000,
      hours: 5,
      licenseKey: 'secret-uuid-key',
      isNewUser: true,
    })

    const res = await POST(req({ code: 'blog5', email: 'User@Example.com', locale: 'fr' }))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data).toEqual({ ok: true, hours: 5, delivery: 'email' })
    expect(data).not.toHaveProperty('license_key')
    expect(data).not.toHaveProperty('licenseKey')
    expect(sendCouponGiftEmailMock).toHaveBeenCalledWith({
      email: 'user@example.com',
      locale: 'fr',
      licenseKey: 'secret-uuid-key',
      hours: 5,
      code: 'BLOG5',
    })
  })

  it('returns purchase_coupon_only when user submits a bonus_on_purchase code like 2027NEWYEAR', async () => {
    validateCouponMock.mockResolvedValueOnce({
      valid: true,
      coupon: { code: '2027NEWYEAR', kind: 'bonus_on_purchase', seconds: 18000, hours: 5, expiresAt: null, label: 'NY' },
    })

    const res = await POST(req({ code: '2027NEWYEAR', email: 'user@example.com', locale: 'en' }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'purchase_coupon_only', code: '2027NEWYEAR', hours: 5 })
    expect(redeemCouponMock).not.toHaveBeenCalled()
    expect(sendCouponGiftEmailMock).not.toHaveBeenCalled()
  })

  it('returns 409 when already redeemed', async () => {
    validateCouponMock.mockResolvedValueOnce({
      valid: true,
      coupon: { code: 'BLOG5', kind: 'free_hours', seconds: 18000, hours: 5, expiresAt: null, label: 'Blog' },
    })
    redeemCouponMock.mockResolvedValueOnce({ applied: false, reason: 'already_redeemed' })

    const res = await POST(req({ code: 'BLOG5', email: 'user@example.com', locale: 'en' }))
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'already_redeemed' })
    expect(sendCouponGiftEmailMock).not.toHaveBeenCalled()
  })

  it('returns 404 for unknown coupon and 410 for expired/exhausted', async () => {
    validateCouponMock.mockResolvedValueOnce({ valid: false, reason: 'not_found' })
    expect((await POST(req({ code: 'NOPE', email: 'a@b.com' }))).status).toBe(404)

    validateCouponMock.mockResolvedValueOnce({ valid: false, reason: 'exhausted' })
    expect((await POST(req({ code: 'CAP50', email: 'a@b.com' }))).status).toBe(410)
  })

  it('validates email and code format', async () => {
    expect((await POST(req({ code: 'x', email: 'a@b.com' }))).status).toBe(400)
    expect((await POST(req({ code: 'BLOG5', email: 'not-an-email' }))).status).toBe(400)
  })

  it('returns 429 when rate limited', async () => {
    rateLimitMock.mockResolvedValueOnce({ success: false, headers: {} })
    const res = await POST(req({ code: 'BLOG5', email: 'a@b.com' }))
    expect(res.status).toBe(429)
    expect(validateCouponMock).not.toHaveBeenCalled()
  })
})
