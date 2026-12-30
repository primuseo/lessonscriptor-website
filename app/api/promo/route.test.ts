import { describe, it, expect, vi, beforeEach } from 'vitest'

const { sqlMock, rateLimitMock, getActivePromoMock } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  rateLimitMock: vi.fn(),
  getActivePromoMock: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ getDb: () => sqlMock }))
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: rateLimitMock,
  getClientIp: () => '1.2.3.4',
}))
vi.mock('@/lib/coupons', () => ({
  getActiveExtensionPromo: getActivePromoMock,
}))

import { GET } from './route'

function req() {
  return new Request('https://lessonscriptor.com/api/promo') as unknown as Parameters<typeof GET>[0]
}

beforeEach(() => {
  rateLimitMock.mockReset().mockResolvedValue({ success: true, headers: {} })
  getActivePromoMock.mockReset()
})

describe('GET /api/promo', () => {
  it('returns active promo with public cache headers', async () => {
    getActivePromoMock.mockResolvedValueOnce({
      active: true,
      id: '2027NEWYEAR',
      code: '2027NEWYEAR',
      kind: 'bonus_on_purchase',
      bonusHours: 5,
      bonusSeconds: 18000,
      expiresAt: '2027-01-31T23:59:59.000Z',
    })

    const res = await GET(req())
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
    expect(await res.json()).toMatchObject({ active: true, code: '2027NEWYEAR', bonusHours: 5 })
  })

  it('returns 429 when rate limited', async () => {
    rateLimitMock.mockResolvedValueOnce({ success: false, headers: {} })
    const res = await GET(req())
    expect(res.status).toBe(429)
    expect(getActivePromoMock).not.toHaveBeenCalled()
  })

  it('fails safe with active: false and no-store when DB throws', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    getActivePromoMock.mockRejectedValueOnce(new Error('db down'))
    const res = await GET(req())
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ active: false })
    errSpy.mockRestore()
  })
})
