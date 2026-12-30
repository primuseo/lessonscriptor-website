import { describe, it, expect, vi, beforeEach } from 'vitest'

const { sqlMock, rateLimitMock, validateCouponMock } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  rateLimitMock: vi.fn(),
  validateCouponMock: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ getDb: () => sqlMock }))
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: rateLimitMock,
  getClientIp: () => '1.2.3.4',
}))
vi.mock('@/lib/coupons', async () => {
  const actual = await vi.importActual<typeof import('@/lib/coupons')>('@/lib/coupons')
  return { ...actual, validateCoupon: validateCouponMock }
})

import { GET } from './route'

function req(code?: string) {
  const url = code
    ? `https://lessonscriptor.com/api/coupon/validate?code=${encodeURIComponent(code)}`
    : 'https://lessonscriptor.com/api/coupon/validate'
  return new Request(url) as unknown as Parameters<typeof GET>[0]
}

beforeEach(() => {
  rateLimitMock.mockReset().mockResolvedValue({ success: true, headers: {} })
  validateCouponMock.mockReset()
})

describe('GET /api/coupon/validate', () => {
  it('returns public coupon details when valid', async () => {
    validateCouponMock.mockResolvedValueOnce({
      valid: true,
      coupon: {
        code: '2027NEWYEAR',
        kind: 'bonus_on_purchase',
        seconds: 18000,
        hours: 5,
        expiresAt: '2027-01-31T23:59:59.000Z',
        label: 'New Year 2027',
      },
    })

    const res = await GET(req('2027newyear'))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data).toEqual({
      valid: true,
      code: '2027NEWYEAR',
      kind: 'bonus_on_purchase',
      hours: 5,
      seconds: 18000,
      expiresAt: '2027-01-31T23:59:59.000Z',
      label: 'New Year 2027',
    })
    expect(data).not.toHaveProperty('redemptions_count')
  })

  it('returns not_found for missing or malformed code without hitting DB', async () => {
    const res = await GET(req('x!'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ valid: false, reason: 'not_found' })
    expect(validateCouponMock).not.toHaveBeenCalled()
  })

  it('returns invalid reason when coupon is expired or exhausted', async () => {
    validateCouponMock.mockResolvedValueOnce({ valid: false, reason: 'expired' })
    const res = await GET(req('OLD2026'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ valid: false, reason: 'expired' })
  })

  it('returns 429 when rate limited', async () => {
    rateLimitMock.mockResolvedValueOnce({ success: false, headers: {} })
    const res = await GET(req('2027NEWYEAR'))
    expect(res.status).toBe(429)
    expect(validateCouponMock).not.toHaveBeenCalled()
  })
})
